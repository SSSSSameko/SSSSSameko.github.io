export const MAX_MANUAL_CANDIDATES = 20_000;
export const MAX_MANUAL_FILE_BYTES = 5 * 1024 * 1024;

function normalizeManualItem(raw, index) {
  if (typeof raw === 'string' || typeof raw === 'number') {
    if (typeof raw === 'number' && Math.abs(raw) > Number.MAX_SAFE_INTEGER) {
      throw new Error(`名单第 ${index + 1} 项超出数字精度，请用双引号包成字符串`);
    }
    const screenName = String(raw).trim();
    return { id: `${screenName}#${index}`, uid: '', screenName, avatar: '', verified: false, followers: 0, text: '', createdAt: '', repostId: '', source: 'manual' };
  }
  const record = raw && typeof raw === 'object' ? raw : {};
  const values = Array.isArray(record) ? record : [];
  const singleCell = values.length === 1;
  const rawUid = record.uid || record.UID || record.userId || record.user_id || (singleCell ? '' : values[0]);
  if (typeof rawUid === 'number' && !Number.isSafeInteger(rawUid)) {
    throw new Error(`名单第 ${index + 1} 项的 UID 需要用双引号包成字符串，才能保留完整数字`);
  }
  const uid = String(rawUid ?? '').trim();
  const screenName = String(record.screenName || record.name || record.nickname || record['昵称'] || (singleCell ? values[0] : values[1]) || '').trim();
  if (!uid && !screenName) {
    throw new Error(`名单第 ${index + 1} 项缺少 uid 或昵称`);
  }
  const text = String(record.text || record.content || record['转发内容'] || values[2] || '').trim();
  const createdAt = String(record.createdAt || record.time || record['时间'] || values[3] || '').trim();
  const stable = [uid, screenName, text, createdAt].filter(Boolean).join('|') || String(index);
  return { id: `${stable}#${index}`, uid, screenName: screenName || `候选人 ${index + 1}`, avatar: '', verified: false, followers: 0, text, createdAt, repostId: '', source: 'manual' };
}

function manualListDelimiter(text) {
  let quoted = false;
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    if (quoted) continue;
    if (char === '\r' || char === '\n') break;
    if (char === ',' || char === '\t' || char === ';') return char;
  }
  return ',';
}

function parseDelimitedText(text, delimiter) {
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;

  function finishRow() {
    row.push(value.trim());
    if (row.some(Boolean)) rows.push(row);
    if (rows.length > MAX_MANUAL_CANDIDATES + 1) throw new Error('手动名单最多支持 20,000 人');
    row = [];
    value = '';
  }

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];
    if (char === '"' && quoted && next === '"') {
      value += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === delimiter && !quoted) {
      row.push(value.trim());
      value = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && next === '\n') index += 1;
      finishRow();
    } else {
      value += char;
    }
  }

  if (quoted) throw new Error('名单 CSV 存在未闭合的引号');
  finishRow();
  return rows;
}

const MANUAL_HEADER_ALIASES = new Map([
  ['uid', 'uid'],
  ['user_id', 'uid'],
  ['userid', 'uid'],
  ['用户id', 'uid'],
  ['screenname', 'screenName'],
  ['screen_name', 'screenName'],
  ['name', 'screenName'],
  ['nickname', 'screenName'],
  ['昵称', 'screenName'],
  ['用户名', 'screenName'],
  ['text', 'text'],
  ['content', 'text'],
  ['转发内容', 'text'],
  ['createdat', 'createdAt'],
  ['created_at', 'createdAt'],
  ['time', 'createdAt'],
  ['时间', 'createdAt'],
]);

function normalizeManualHeader(value) {
  const key = String(value || '').replace(/^\uFEFF/, '').trim().toLowerCase();
  return MANUAL_HEADER_ALIASES.get(key) || '';
}

export function parseManualInput(text) {
  const raw = String(text || '');
  if (new TextEncoder().encode(raw).byteLength > MAX_MANUAL_FILE_BYTES) {
    throw new Error('手动名单内容不能超过 5 MB');
  }
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error('名单 JSON 格式不正确，请检查文件内容');
    }
    if (!Array.isArray(parsed)) throw new Error('JSON 顶层需要是数组');
    const items = parsed.filter((item) => item != null && (typeof item !== 'string' || item.trim()));
    if (items.length > MAX_MANUAL_CANDIDATES) throw new Error('手动名单最多支持 20,000 人');
    return items.map(normalizeManualItem);
  }
  const table = raw.replace(/^\uFEFF/, '').replace(/^(?:[ \t]*\r?\n)+/, '');
  const rows = parseDelimitedText(table, manualListDelimiter(table));
  if (!rows.length) return [];
  const first = rows[0];
  const normalizedHeaders = first.map(normalizeManualHeader);
  const hasHeader = !/^\d+$/.test(first[0])
    && normalizedHeaders.some((key) => key === 'uid' || key === 'screenName');
  const headers = hasHeader ? normalizedHeaders : [];
  const dataRows = hasHeader ? rows.slice(1) : rows;
  if (dataRows.length > MAX_MANUAL_CANDIDATES) throw new Error('手动名单最多支持 20,000 人');
  return dataRows.map((cells, index) => {
    if (!headers.length) return normalizeManualItem(cells, index);
    const row = {};
    headers.forEach((key, cellIndex) => {
      if (key) row[key] = cells[cellIndex] || '';
    });
    return normalizeManualItem(row, index);
  });
}
