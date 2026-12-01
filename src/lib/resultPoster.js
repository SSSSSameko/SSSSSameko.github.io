import { DRAW_RANDOM_ALGORITHM, friendlyProviderText } from './appCore.js';
import { avatarProxyUrl, safeAvatarUrl } from './avatar.js';
import { formatDateTime } from './dateTime.js';

const POSTER_WIDTH = 680;
const POSTER_MIN_HEIGHT = 1480;
const POSTER_PADDING = 40;
const POSTER_INNER_WIDTH = POSTER_WIDTH - POSTER_PADDING * 2;
const FONT_STACK = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
const WINNER_ROW_HEIGHT = 82;
const GROUP_HEADER_HEIGHT = 76;
const GROUP_BOTTOM_PADDING = 18;
const GROUP_GAP = 16;
const POSTER_WINNER_LIMIT = 60;
const POSTER_GROUP_LIMIT = 20;
const POSTER_RESERVE_LIMIT = 12;
const OMISSION_NOTICE_SPACE = 72;
const FAIRNESS_SPACE = 336;
const IMAGE_CACHE_LIMIT = 80;
const imageCache = new Map();
const graphemeSegmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('zh-CN', { granularity: 'grapheme' })
  : null;
const TONES = [
  { fill: '#faf7f9', strong: '#85455c', soft: '#ecd6de' },
  { fill: '#fffcfd', strong: '#92516b', soft: '#eee6e9' },
  { fill: '#f9edf2', strong: '#756a72', soft: '#ecd6de' },
  { fill: '#faf7f9', strong: '#85455c', soft: '#eee6e9' },
  { fill: '#fffcfd', strong: '#92516b', soft: '#ecd6de' },
];

function safeText(value, fallback = '') {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text || fallback;
}

function firstGrapheme(value) {
  return graphemeSegmenter?.segment(value).containing(0)?.segment || Array.from(value)[0] || '?';
}

function safeColor(value, fallback) {
  return /^#[0-9a-f]{6}$/i.test(String(value || '')) ? value : fallback;
}

function compactCode(value, empty = '未记录') {
  const text = safeText(value);
  if (!text) return empty;
  if (text.length <= 18) return text;
  return `${text.slice(0, 8)}…${text.slice(-6)}`;
}

function posterParticipant(participant, index, tone, label) {
  const name = safeText(participant?.screenName || participant?.uid, `${label} ${index + 1}`);
  return {
    name,
    uid: safeText(participant?.uid, 'UID 未记录'),
    avatar: safeText(participant?.avatar),
    initial: firstGrapheme(name),
    rank: index + 1,
    tone,
  };
}

export function buildResultPosterModel(payload = {}) {
  const allGroups = (Array.isArray(payload.results) ? payload.results : [])
    .filter((group) => Array.isArray(group?.winners) && group.winners.length);
  const sourceGroups = allGroups.slice(0, Math.min(POSTER_GROUP_LIMIT, POSTER_WINNER_LIMIT));
  let remaining = POSTER_WINNER_LIMIT;
  const groups = sourceGroups
    .map((group, groupIndex) => {
      const tone = TONES[groupIndex % TONES.length];
      const groupsLeft = Math.max(1, sourceGroups.length - groupIndex);
      const visibleCount = Math.min(group.winners.length, Math.max(1, Math.floor(remaining / groupsLeft)));
      remaining = Math.max(0, remaining - visibleCount);
      const winners = group.winners.slice(0, visibleCount).map((winner, winnerIndex) => (
        posterParticipant(winner, winnerIndex, TONES[(groupIndex + winnerIndex) % TONES.length], '获奖用户')
      ));
      return {
        name: safeText(group?.prize?.name, `奖项 ${groupIndex + 1}`),
        color: safeColor(group?.prize?.color, tone.strong),
        tone,
        winners,
        totalWinnerCount: group.winners.length,
      };
    })
    .filter((group) => group.winners.length);

  const winnerCount = allGroups.reduce((total, group) => total + group.winners.length, 0);
  const displayedWinnerCount = groups.reduce((total, group) => total + group.winners.length, 0);
  const allReserves = Array.isArray(payload.backups) ? payload.backups : [];
  const reserveTone = { fill: '#eff6ff', strong: '#315b84' };
  const reserveGroup = allReserves.length ? {
    name: '候补名单',
    color: reserveTone.strong,
    tone: reserveTone,
    winners: allReserves.slice(0, POSTER_RESERVE_LIMIT).map((participant, index) => (
      posterParticipant(participant, index, reserveTone, '候补用户')
    )),
    totalWinnerCount: allReserves.length,
  } : null;
  const provider = friendlyProviderText(payload.providerText) || '未记录';

  return {
    title: '微博转发抽奖',
    practice: payload.practice === true,
    drawLabel: safeText(payload.drawCount, '未计入'),
    drawnAt: formatDateTime(payload.drawnAt, { fallback: '时间未记录' }),
    source: safeText(payload.statusUrl || payload.statusId, '手动导入名单'),
    prizeCount: allGroups.length,
    winnerCount,
    displayedWinnerCount,
    omittedWinnerCount: Math.max(0, winnerCount - displayedWinnerCount),
    groups,
    reserveGroup,
    omittedReserveCount: Math.max(0, allReserves.length - POSTER_RESERVE_LIMIT),
    fairness: {
      candidateCount: Number(payload.candidateCount || 0),
      candidateCountKnown: payload.candidateCountKnown !== false,
      eligibleCount: Number(payload.eligibleCount || 0),
      provider: payload.sourceComplete === false ? `${provider} · 名单未载完整` : provider,
      algorithm: DRAW_RANDOM_ALGORITHM,
      filterSummary: safeText(payload.filterSummary, '按当前筛选规则'),
      seed: compactCode(payload.seed),
      digest: compactCode(payload.candidateDigest),
      auditHash: compactCode(payload.auditHash),
    },
  };
}

function groupHeight(group) {
  return GROUP_HEADER_HEIGHT + group.winners.length * WINNER_ROW_HEIGHT + GROUP_BOTTOM_PADDING;
}

export function measureResultPoster(model) {
  const groupsHeight = model.groups.reduce((total, group) => total + groupHeight(group) + GROUP_GAP, 0);
  const reserveHeight = model.reserveGroup ? groupHeight(model.reserveGroup) + GROUP_GAP : 0;
  const omittedSections = Number(model.omittedWinnerCount > 0) + Number(model.omittedReserveCount > 0);
  const fixedHeight = 48 + 140 + 228 + 112 + 142 + 54 + FAIRNESS_SPACE + 80;
  return {
    width: POSTER_WIDTH,
    height: Math.max(POSTER_MIN_HEIGHT, fixedHeight + groupsHeight + reserveHeight + omittedSections * OMISSION_NOTICE_SPACE),
  };
}

function roundedPath(ctx, x, y, width, height, radius) {
  const safeRadius = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + safeRadius, y);
  ctx.arcTo(x + width, y, x + width, y + height, safeRadius);
  ctx.arcTo(x + width, y + height, x, y + height, safeRadius);
  ctx.arcTo(x, y + height, x, y, safeRadius);
  ctx.arcTo(x, y, x + width, y, safeRadius);
  ctx.closePath();
}

function roundedRect(ctx, x, y, width, height, radius, fill, stroke = '') {
  roundedPath(ctx, x, y, width, height, radius);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function glassPanel(ctx, x, y, width, height, radius = 34, fill = 'rgba(255,255,255,0.84)') {
  ctx.save();
  ctx.shadowColor = 'rgba(74, 43, 60, 0.04)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  roundedRect(ctx, x, y, width, height, radius, fill, 'rgba(31, 38, 52, 0.08)');
  ctx.restore();
  roundedRect(ctx, x + 1, y + 1, width - 2, 1, radius, 'rgba(255,255,255,0.78)');
}

function fillText(ctx, text, x, y, {
  color = '#3c363b',
  font = `500 24px ${FONT_STACK}`,
  align = 'left',
} = {}) {
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillText(text, x, y);
}

function fitText(ctx, value, maxWidth) {
  const text = safeText(value);
  if (!text || ctx.measureText(text).width <= maxWidth) return text;
  let fitted = '';
  for (const unit of textUnits(text)) {
    if (ctx.measureText(`${fitted}${unit}…`).width > maxWidth) break;
    fitted += unit;
  }
  return `${fitted}…`;
}

function* textUnits(text) {
  if (!graphemeSegmenter) {
    yield* text;
    return;
  }
  for (const { segment } of graphemeSegmenter.segment(text)) yield segment;
}

function wrapLines(ctx, value, maxWidth, maxLines = Infinity) {
  const text = safeText(value);
  if (!text) return [];
  const lines = [];
  let line = '';
  for (const character of textUnits(text)) {
    const next = `${line}${character}`;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = character;
      if (lines.length === maxLines) break;
    } else {
      line = next;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines && text !== lines.join('')) {
    const last = lines.length - 1;
    const line = lines[last].trimEnd();
    lines[last] = ctx.measureText(`${line}…`).width > maxWidth
      ? fitText(ctx, `${line}…`, maxWidth)
      : `${line}…`;
  }
  return lines;
}

function drawInitialAvatar(ctx, winner, x, y, size, borderWidth = 4) {
  const tone = winner.tone || TONES[0];
  ctx.save();
  ctx.shadowColor = 'rgba(74, 43, 60, 0.06)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  roundedRect(ctx, x, y, size, size, size * 0.34, tone.fill, '#ffffff');
  ctx.restore();
  roundedRect(ctx, x + borderWidth / 2, y + borderWidth / 2, size - borderWidth, size - borderWidth, size * 0.3, '', 'rgba(255,255,255,0.82)');
  fillText(ctx, winner.initial, x + size / 2, y + size * 0.23, {
    color: tone.strong,
    font: `700 ${Math.round(size * 0.38)}px ${FONT_STACK}`,
    align: 'center',
  });
}

function rememberImage(key, image) {
  if (!key || !image) return;
  imageCache.delete(key);
  imageCache.set(key, image);
  while (imageCache.size > IMAGE_CACHE_LIMIT) imageCache.delete(imageCache.keys().next().value);
}

function loadImage(src, { crossOrigin = false, signal, timeoutMs = 3000 } = {}) {
  return new Promise((resolve) => {
    if (!src || typeof window === 'undefined') {
      resolve(null);
      return;
    }
    const cacheKey = `${crossOrigin ? 'cors' : 'plain'}:${src}`;
    if (imageCache.has(cacheKey)) {
      const cached = imageCache.get(cacheKey);
      imageCache.delete(cacheKey);
      imageCache.set(cacheKey, cached);
      resolve(cached);
      return;
    }
    const image = new window.Image();
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      if (value) rememberImage(cacheKey, value);
      resolve(value);
    };
    const abort = () => {
      image.src = '';
      finish(null);
    };
    const timer = window.setTimeout(abort, timeoutMs);
    if (crossOrigin) image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => finish(image);
    image.onerror = () => finish(null);
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) {
      abort();
      return;
    }
    image.src = src;
  });
}

function drawCoverImage(ctx, image, x, y, width, height, radius) {
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const cropWidth = width / scale;
  const cropHeight = height / scale;
  ctx.save();
  roundedPath(ctx, x, y, width, height, radius);
  ctx.clip();
  ctx.drawImage(
    image,
    (sourceWidth - cropWidth) / 2,
    (sourceHeight - cropHeight) / 2,
    cropWidth,
    cropHeight,
    x,
    y,
    width,
    height,
  );
  ctx.restore();
}

function drawAvatar(ctx, winner, imageMap, x, y, size, borderWidth = 4) {
  const avatar = safeAvatarUrl(winner.avatar);
  const image = avatar ? imageMap.get(avatar) : null;
  if (!image) {
    drawInitialAvatar(ctx, winner, x, y, size, borderWidth);
    return;
  }
  ctx.save();
  ctx.shadowColor = 'rgba(74, 43, 60, 0.07)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  drawCoverImage(ctx, image, x, y, size, size, size * 0.34);
  ctx.restore();
  roundedRect(ctx, x + borderWidth / 2, y + borderWidth / 2, size - borderWidth, size - borderWidth, size * 0.3, '', 'rgba(255,255,255,0.9)');
}

async function loadWinnerAvatars(model, apiBase) {
  const groups = model.reserveGroup ? [...model.groups, model.reserveGroup] : model.groups;
  const urls = [...new Set(groups
    .flatMap((group) => group.winners)
    .map((winner) => safeAvatarUrl(winner.avatar))
    .filter(Boolean))];
  const imageMap = new Map();
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 9000);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(6, urls.length) }, async () => {
    while (cursor < urls.length && !controller.signal.aborted) {
      const avatar = urls[cursor];
      cursor += 1;
      const proxy = avatarProxyUrl(avatar, apiBase);
      let image = await loadImage(proxy, {
        crossOrigin: true,
        signal: controller.signal,
        timeoutMs: 2500,
      });
      if (!image && !controller.signal.aborted && proxy !== avatar) {
        image = await loadImage(avatar, {
          crossOrigin: true,
          signal: controller.signal,
          timeoutMs: 2000,
        });
      }
      if (image) imageMap.set(avatar, image);
    }
  });
  try {
    await Promise.all(workers);
  } finally {
    window.clearTimeout(timeout);
  }
  return imageMap;
}

function drawBackground(ctx, width, height) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
}

function drawBrandHeader(ctx, model, y, brandImage) {
  glassPanel(ctx, POSTER_PADDING, y, POSTER_INNER_WIDTH, 116, 30, 'rgba(255,255,255,0.96)');
  const iconX = POSTER_PADDING + 20;
  const iconY = y + 20;
  const iconSize = 76;
  if (brandImage) {
    drawCoverImage(ctx, brandImage, iconX, iconY, iconSize, iconSize, 24);
    roundedRect(ctx, iconX, iconY, iconSize, iconSize, 24, '', 'rgba(255,255,255,0.92)');
  } else {
    roundedRect(ctx, iconX, iconY, iconSize, iconSize, 24, '#faf7f9', 'rgba(60, 60, 67, 0.1)');
    fillText(ctx, 'S', iconX + iconSize / 2, iconY + 20, {
      color: '#92516b',
      font: `700 34px ${FONT_STACK}`,
      align: 'center',
    });
  }

  fillText(ctx, model.title, iconX + 96, y + 27, {
    font: `700 27px ${FONT_STACK}`,
  });
  fillText(ctx, 'by.sameko', iconX + 96, y + 68, {
    color: '#756a72',
    font: `500 16px ${FONT_STACK}`,
  });

  const pillWidth = 190;
  const pillX = POSTER_WIDTH - POSTER_PADDING - pillWidth - 18;
  roundedRect(ctx, pillX, y + 33, pillWidth, 50, 16, '#faf7f9', '#eee6e9');
  ctx.font = `650 17px ${FONT_STACK}`;
  fillText(ctx, fitText(ctx, model.drawLabel, pillWidth - 22), pillX + pillWidth / 2, y + 46, {
    color: '#85455c',
    font: `650 17px ${FONT_STACK}`,
    align: 'center',
  });
}

function drawHero(ctx, model, y, avatarImages) {
  ctx.save();
  ctx.shadowColor = 'rgba(35, 40, 52, 0.08)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 10;
  roundedRect(ctx, POSTER_PADDING, y, POSTER_INNER_WIDTH, 208, 34, '#ffffff', 'rgba(60, 60, 67, 0.1)');
  ctx.restore();
  const badgeWidth = model.practice ? 180 : 112;
  roundedRect(ctx, POSTER_PADDING + 24, y + 24, badgeWidth, 36, 18, model.practice ? '#eff6ff' : '#edf7f2');
  fillText(ctx, model.practice ? '演练 · 不计入开奖次数' : '开奖完成', POSTER_PADDING + 24 + badgeWidth / 2, y + 32, {
    color: model.practice ? '#315b84' : '#357563',
    font: `650 15px ${FONT_STACK}`,
    align: 'center',
  });

  const visibleWinners = model.groups.flatMap((group) => group.winners).slice(0, 3);
  const remaining = model.winnerCount - visibleWinners.length;
  const avatarSize = 60;
  const overlap = 14;
  const stackItems = visibleWinners.length + (remaining > 0 ? 1 : 0);
  const stackWidth = stackItems
    ? avatarSize + (stackItems - 1) * (avatarSize - overlap)
    : 0;
  const stackX = POSTER_WIDTH - POSTER_PADDING - 24 - stackWidth;
  const titleX = POSTER_PADDING + 24;
  const winnerLabel = `${model.winnerCount.toLocaleString('zh-CN')} 位中奖用户`;
  const titleWidth = stackX - titleX - 16;
  ctx.font = `760 46px ${FONT_STACK}`;
  const titleSize = Math.max(28, Math.min(46, Math.floor((titleWidth / ctx.measureText(winnerLabel).width) * 46)));
  fillText(ctx, winnerLabel, titleX, y + 94 - titleSize / 2, {
    color: '#3c363b',
    font: `760 ${titleSize}px ${FONT_STACK}`,
  });
  const reserveLabel = model.reserveGroup ? ` · ${model.reserveGroup.totalWinnerCount} 名候补` : '';
  fillText(ctx, `${model.prizeCount} 个奖项${reserveLabel} · ${model.drawnAt}`, POSTER_PADDING + 26, y + 145, {
    color: '#756a72',
    font: `500 17px ${FONT_STACK}`,
  });
  visibleWinners.forEach((winner, index) => {
    drawAvatar(ctx, winner, avatarImages, stackX + index * (avatarSize - overlap), y + 78, avatarSize);
  });
  if (remaining > 0) {
    const moreX = stackX + visibleWinners.length * (avatarSize - overlap);
    roundedRect(ctx, moreX, y + 78, avatarSize, avatarSize, 21, '#faf7f9', '#ffffff');
    fillText(ctx, `+${remaining}`, moreX + avatarSize / 2, y + 97, {
      color: '#756a72',
      font: `700 20px ${FONT_STACK}`,
      align: 'center',
    });
  }
}

function drawSource(ctx, model, y) {
  glassPanel(ctx, POSTER_PADDING, y, POSTER_INNER_WIDTH, 92, 26, 'rgba(255,255,255,0.94)');
  fillText(ctx, '名单来源', POSTER_PADDING + 24, y + 15, {
    color: '#756a72',
    font: `500 14px ${FONT_STACK}`,
  });
  ctx.font = `560 17px ${FONT_STACK}`;
  const lines = wrapLines(ctx, model.source, POSTER_INNER_WIDTH - 48, 2);
  lines.forEach((line, index) => {
    fillText(ctx, line, POSTER_PADDING + 24, y + 39 + index * 23, {
      color: '#3c363b',
      font: `560 17px ${FONT_STACK}`,
    });
  });
}

function drawStats(ctx, model, y) {
  const values = [
    ['载入条目', model.fairness.candidateCountKnown ? model.fairness.candidateCount.toLocaleString('zh-CN') : '未记录', TONES[1]],
    ['可抽条目', model.fairness.eligibleCount.toLocaleString('zh-CN'), TONES[3]],
    ['中奖人数', model.winnerCount.toLocaleString('zh-CN'), TONES[0]],
  ];
  glassPanel(ctx, POSTER_PADDING, y, POSTER_INNER_WIDTH, 116, 28, 'rgba(255,255,255,0.94)');
  const cellWidth = POSTER_INNER_WIDTH / values.length;
  values.forEach(([label, value, tone], index) => {
    const x = POSTER_PADDING + index * cellWidth;
    if (index) {
      ctx.fillStyle = 'rgba(31,31,38,0.08)';
      ctx.fillRect(x, y + 24, 1.5, 68);
    }
    fillText(ctx, label, x + cellWidth / 2, y + 22, {
      color: '#756a72',
      font: `500 14px ${FONT_STACK}`,
      align: 'center',
    });
    fillText(ctx, value, x + cellWidth / 2, y + 49, {
      color: tone.strong,
      font: `730 32px ${FONT_STACK}`,
      align: 'center',
    });
  });
}

function drawSectionTitle(ctx, model, y) {
  fillText(ctx, '中奖名单', POSTER_PADDING + 2, y, {
    font: `730 30px ${FONT_STACK}`,
  });
  fillText(ctx, `共 ${model.winnerCount} 人`, POSTER_WIDTH - POSTER_PADDING - 2, y + 7, {
    color: '#756a72',
    font: `520 17px ${FONT_STACK}`,
    align: 'right',
  });
}

function drawWinnerGroup(ctx, group, groupIndex, y, avatarImages) {
  const height = groupHeight(group);
  glassPanel(ctx, POSTER_PADDING, y, POSTER_INNER_WIDTH, height, 26, 'rgba(255,255,255,0.96)');
  roundedRect(ctx, POSTER_PADDING + 20, y + 18, 48, 48, 16, group.tone.fill, '#ffffff');
  fillText(ctx, groupIndex === null ? '候' : String(groupIndex + 1), POSTER_PADDING + 44, y + 28, {
    color: group.color,
    font: `720 20px ${FONT_STACK}`,
    align: 'center',
  });
  ctx.font = `680 24px ${FONT_STACK}`;
  for (const [index, line] of wrapLines(ctx, group.name, POSTER_INNER_WIDTH - 190, 2).entries()) {
    fillText(ctx, line, POSTER_PADDING + 84, y + 18 + index * 27, {
      font: `680 24px ${FONT_STACK}`,
    });
  }
  fillText(ctx, `${group.totalWinnerCount} 名`, POSTER_WIDTH - POSTER_PADDING - 22, y + 28, {
    color: '#756a72',
    font: `520 17px ${FONT_STACK}`,
    align: 'right',
  });

  group.winners.forEach((winner, winnerIndex) => {
    const rowY = y + GROUP_HEADER_HEIGHT + winnerIndex * WINNER_ROW_HEIGHT;
    if (winnerIndex) {
      ctx.fillStyle = 'rgba(31,31,38,0.075)';
      ctx.fillRect(POSTER_PADDING + 88, rowY, POSTER_INNER_WIDTH - 112, 1.5);
    }
    drawAvatar(ctx, winner, avatarImages, POSTER_PADDING + 20, rowY + 11, 58);
    ctx.font = `650 21px ${FONT_STACK}`;
    const nameLines = wrapLines(ctx, winner.name, POSTER_INNER_WIDTH - 184, 2);
    for (const [lineIndex, line] of nameLines.entries()) {
      fillText(ctx, line, POSTER_PADDING + 92, rowY + 11 + lineIndex * 23, {
        font: `650 21px ${FONT_STACK}`,
      });
    }
    ctx.font = `500 15px ${FONT_STACK}`;
    const uid = winner.uid === 'UID 未记录' ? winner.uid : `UID ${winner.uid}`;
    fillText(ctx, fitText(ctx, uid, POSTER_INNER_WIDTH - 184), POSTER_PADDING + 92, rowY + (nameLines.length > 1 ? 58 : 44), {
      color: '#756a72',
      font: `500 15px ${FONT_STACK}`,
    });
    fillText(ctx, String(winner.rank).padStart(2, '0'), POSTER_WIDTH - POSTER_PADDING - 22, rowY + 25, {
      color: group.color,
      font: `700 17px ${FONT_STACK}`,
      align: 'right',
    });
  });
  return height;
}

function drawOmittedParticipants(ctx, displayedCount, omittedCount, label, y) {
  glassPanel(ctx, POSTER_PADDING, y, POSTER_INNER_WIDTH, 56, 20, 'rgba(255,255,255,0.78)');
  fillText(ctx, `图中显示 ${displayedCount} 名${label}，其余 ${omittedCount} 名见完整名单`, POSTER_WIDTH / 2, y + 17, {
    color: '#756a72',
    font: `520 16px ${FONT_STACK}`,
    align: 'center',
  });
}

function drawFairness(ctx, model, y) {
  ctx.save();
  ctx.shadowColor = 'rgba(35, 40, 52, 0.07)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 9;
  roundedRect(ctx, POSTER_PADDING, y, POSTER_INNER_WIDTH, 310, 30, '#ffffff', 'rgba(60, 60, 67, 0.1)');
  ctx.restore();
  roundedRect(ctx, POSTER_PADDING + 20, y + 20, 56, 56, 18, '#faf7f9', 'rgba(60, 60, 67, 0.1)');
  fillText(ctx, 'SHA', POSTER_PADDING + 48, y + 39, {
    color: '#756a72',
    font: `700 14px ${FONT_STACK}`,
    align: 'center',
  });
  fillText(ctx, '随机过程记录', POSTER_PADDING + 94, y + 29, {
    color: '#3c363b',
    font: `700 27px ${FONT_STACK}`,
  });

  const cells = [
    ['数据来源', model.fairness.provider],
    ['筛选规则', model.fairness.filterSummary],
    ['随机算法', model.fairness.algorithm],
    ['开奖时间', model.drawnAt],
  ];
  const gridX = POSTER_PADDING + 20;
  const gridY = y + 98;
  const cellWidth = (POSTER_INNER_WIDTH - 40) / 2;
  const cellHeight = 68;
  cells.forEach(([label, value], index) => {
    const x = gridX + (index % 2) * cellWidth;
    const cellY = gridY + Math.floor(index / 2) * cellHeight;
    fillText(ctx, label, x, cellY, {
      color: '#756a72',
      font: `500 14px ${FONT_STACK}`,
    });
    ctx.font = `600 17px ${FONT_STACK}`;
    const lines = wrapLines(ctx, value, cellWidth - 22, 2);
    lines.forEach((line, lineIndex) => {
      fillText(ctx, line, x, cellY + 23 + lineIndex * 20, {
        color: '#3c363b',
        font: `600 17px ${FONT_STACK}`,
      });
    });
  });

  ctx.fillStyle = 'rgba(60,60,67,0.1)';
  ctx.fillRect(POSTER_PADDING + 20, y + 244, POSTER_INNER_WIDTH - 40, 1.5);
  fillText(ctx, `随机种子 ${model.fairness.seed}`, POSTER_PADDING + 20, y + 258, {
    color: '#756a72',
    font: `500 13px ${FONT_STACK}`,
  });
  fillText(ctx, `名单指纹 ${model.fairness.digest}`, POSTER_WIDTH - POSTER_PADDING - 20, y + 258, {
    color: '#756a72',
    font: `500 13px ${FONT_STACK}`,
    align: 'right',
  });
  fillText(ctx, `过程哈希 ${model.fairness.auditHash}`, POSTER_PADDING + 20, y + 282, {
    color: '#756a72',
    font: `540 13px ${FONT_STACK}`,
  });
}

function drawFooter(ctx, model, y) {
  ctx.fillStyle = 'rgba(31,31,38,0.09)';
  ctx.fillRect(POSTER_PADDING, y, POSTER_INNER_WIDTH, 1.5);
  fillText(ctx, '微博转发抽奖助手 · by.sameko', POSTER_PADDING, y + 28, {
    color: '#756a72',
    font: `560 16px ${FONT_STACK}`,
  });
  fillText(ctx, model.drawnAt, POSTER_WIDTH - POSTER_PADDING, y + 28, {
    color: '#756a72',
    font: `500 16px ${FONT_STACK}`,
    align: 'right',
  });
}

export async function createResultPoster(payload, {
  brandAssetUrl = '',
  avatarProxyBase = '',
} = {}) {
  if (typeof document === 'undefined') throw new Error('结果图只能在浏览器中生成');
  const model = buildResultPosterModel(payload);
  const layout = measureResultPoster(model);
  const canvas = document.createElement('canvas');
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前浏览器无法生成结果图');

  drawBackground(ctx, layout.width, layout.height);
  const [brandImage, avatarImages] = await Promise.all([
    loadImage(brandAssetUrl),
    loadWinnerAvatars(model, avatarProxyBase),
  ]);
  let y = 48;
  drawBrandHeader(ctx, model, y, brandImage);
  y += 140;
  drawHero(ctx, model, y, avatarImages);
  y += 228;
  drawSource(ctx, model, y);
  y += 112;
  drawStats(ctx, model, y);
  y += 142;
  drawSectionTitle(ctx, model, y);
  y += 54;
  model.groups.forEach((group, index) => {
    y += drawWinnerGroup(ctx, group, index, y, avatarImages) + GROUP_GAP;
  });
  if (model.omittedWinnerCount) {
    drawOmittedParticipants(ctx, model.displayedWinnerCount, model.omittedWinnerCount, '中奖用户', y);
    y += OMISSION_NOTICE_SPACE;
  }
  if (model.reserveGroup) {
    y += drawWinnerGroup(ctx, model.reserveGroup, null, y, avatarImages) + GROUP_GAP;
    if (model.omittedReserveCount) {
      drawOmittedParticipants(ctx, model.reserveGroup.winners.length, model.omittedReserveCount, '候补', y);
      y += OMISSION_NOTICE_SPACE;
    }
  }
  drawFairness(ctx, model, y);
  y += FAIRNESS_SPACE;
  drawFooter(ctx, model, y);
  return canvas;
}
