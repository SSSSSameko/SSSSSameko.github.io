import { knownDrawCount } from './repostResponse.js';
export { MAX_MANUAL_CANDIDATES, MAX_MANUAL_FILE_BYTES, parseManualInput } from './manualCandidates.js';

const SOURCE_LABELS = { mobile: '微博公开转发', manual: '手动名单', official: '官方接口' };

export const DRAW_RANDOM_ALGORITHM = 'SHA-256 · Fisher–Yates';
const MAX_MENTION_MIN = 10;

export function normalizeMentionMin(value, fallback = 0) {
  const fallbackNumber = Number(fallback);
  const safeFallback = Number.isFinite(fallbackNumber)
    ? Math.min(MAX_MENTION_MIN, Math.max(0, Math.floor(fallbackNumber)))
    : 0;
  if (typeof value === 'string' && !value.trim()) return safeFallback;
  if (typeof value !== 'string' && typeof value !== 'number') return safeFallback;
  const number = Number(value);
  if (!Number.isFinite(number)) return safeFallback;
  return Math.min(MAX_MENTION_MIN, Math.max(0, Math.floor(number)));
}

export function cleanApiBase(value) {
  return String(value || '').trim().replace(/\/+$/, '');
}

export function safeWeiboUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    const host = url.hostname.toLowerCase();
    const isWeiboHost = host === 'weibo.com'
      || host.endsWith('.weibo.com')
      || host === 'weibo.cn'
      || host.endsWith('.weibo.cn');
    if (!isWeiboHost || !['http:', 'https:'].includes(url.protocol)) return '';
    url.protocol = 'https:';
    url.username = '';
    url.password = '';
    return url.toString();
  } catch {
    return '';
  }
}

export function getLocalStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function readStoredValue(key) {
  try {
    return window.localStorage?.getItem(key) || '';
  } catch {
    return '';
  }
}

export function writeStoredValue(key, value) {
  try {
    if (value) window.localStorage?.setItem(key, value);
    else window.localStorage?.removeItem(key);
  } catch {
  }
}

export function safeMentionName(value) {
  return String(value || '').replace(/^@+/, '').trim();
}

export function friendlyProviderText(value) {
  const parts = Array.isArray(value) ? value : String(value || '').split(/[/,]/);
  const labels = parts
    .map((item) => String(item || '').trim())
    .filter(Boolean)
    .map((item) => SOURCE_LABELS[item] || '微博转发');
  return [...new Set(labels)].join(' / ');
}

export function buildFilterSummary({ keyword, mentionMin, uniqueByUser, excludePrevious, blocklistCount }) {
  const parts = [];
  const normalizedMentionMin = normalizeMentionMin(mentionMin);
  if (keyword) parts.push(`关键词：${keyword}`);
  if (normalizedMentionMin > 0) parts.push(`至少 @${normalizedMentionMin}`);
  if (Number(blocklistCount || 0) > 0) parts.push(`排除名单 ${Number(blocklistCount)} 人`);
  if (uniqueByUser) parts.push('同一用户只保留一次');
  if (excludePrevious) parts.push('排除当前任务已中奖用户');
  return parts.length ? parts.join(' / ') : '未启用额外筛选';
}

export function candidateLoadWarning(meta) {
  if (!meta || meta.complete !== false) return '';
  const total = knownDrawCount(meta.totalNumber);
  const visible = knownDrawCount(meta.visibleNumber);
  const range = total === null
    ? `${visible === null ? '' : `已取得 ${visible} 条。`}上游总数未知，无法确认名单完整性，请核对后开奖。`
    : visible !== null && visible < total
      ? `已取得 ${visible} / ${total} 条，仍差 ${total - visible} 条。` : '';
  if (Number(meta.identityUncertainCount) > 0) {
    return `${range}部分转发缺少可核对的标识，无法确认跨渠道去重，请核对名单后开奖。`;
  }
  if (meta.stopReason === 'stable-small-gap') {
    return `${range}两次核对未发现新增，已停止自动补抓；可重新载入重试。`;
  }
  if (['within-tolerance', 'large-list-tolerance'].includes(meta.stopReason)) {
    return `${range}已达到补抓停止阈值，当前为部分名单，请核对后开奖。`;
  }
  const warnings = Array.isArray(meta.warnings)
    ? [...new Set(meta.warnings.map((item) => String(item || '').trim()).filter(Boolean))]
    : [];
  const important = warnings.filter((message) => {
    return /失败|停止|上限|最多|风控|取消/.test(message);
  });
  return [range, important.slice(-2).join('；')].filter(Boolean).join(' ')
    || '当前无法确认名单完整性，请核对候选范围后开奖。';
}

export function candidateCutoffInfo(value, now = Date.now()) {
  const loadedAt = new Date(value || '');
  if (Number.isNaN(loadedAt.getTime())) return { label: '时间未记录', ageMs: 0 };

  const current = new Date(now);
  const sameDay = loadedAt.getFullYear() === current.getFullYear()
    && loadedAt.getMonth() === current.getMonth()
    && loadedAt.getDate() === current.getDate();
  const time = loadedAt.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const date = `${loadedAt.getMonth() + 1}月${loadedAt.getDate()}日`;
  return {
    label: `${sameDay ? time : `${date} ${time}`} 截止`,
    ageMs: Math.max(0, current.getTime() - loadedAt.getTime()),
  };
}

export async function seededShuffle(items, seedMaterial) {
  const result = [...items];
  let counter = 0;
  let words = [];
  let wordIndex = 0;
  async function refillWords() {
    const input = `${seedMaterial}:${counter++}`;
    const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
    const view = new DataView(buffer);
    words = [];
    for (let offset = 0; offset < view.byteLength; offset += 4) {
      words.push(view.getUint32(offset, false));
    }
    wordIndex = 0;
  }
  async function nextUint32() {
    if (wordIndex >= words.length) await refillWords();
    return words[wordIndex++];
  }
  for (let i = result.length - 1; i > 0; i -= 1) {
    const range = i + 1;
    const limit = Math.floor(0x100000000 / range) * range;
    let value = await nextUint32();
    while (value >= limit) value = await nextUint32();
    const j = value % range;
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export async function digestCandidates(candidates) {
  const payload = JSON.stringify(candidates.map((item) => ({
    uid: item.uid,
    screenName: item.screenName,
    repostId: item.repostId,
    text: item.text,
    createdAt: item.createdAt,
  })));
  const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(buffer)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function randomSeedHex() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function toCsv(rows, headers) {
  const escape = (value) => {
    const raw = String(value ?? '');
    const safe = /^[=+\-@\t\r\n]/.test(raw.trimStart()) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return [headers.map(escape).join(','), ...rows.map((row) => headers.map((key) => escape(row[key])).join(','))].join('\n');
}
