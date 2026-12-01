import assert from 'node:assert/strict';
import test from 'node:test';

import { MAX_MANUAL_CANDIDATES, MAX_MANUAL_FILE_BYTES, parseManualInput } from './manualCandidates.js';

test('parseManualInput accepts one screen name per line', () => {
  const rows = parseManualInput('sameko\nalice');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].screenName, 'sameko');
  assert.equal(rows[0].uid, '');
  assert.equal(rows[1].source, 'manual');
});

test('parseManualInput reads csv headers and quoted values', () => {
  const rows = parseManualInput('uid,screenName,text\n1001,"sameko,chan","转发内容"');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].uid, '1001');
  assert.equal(rows[0].screenName, 'sameko,chan');
  assert.equal(rows[0].text, '转发内容');
});

test('parseManualInput normalizes csv header spacing, bom and common aliases', () => {
  const rows = parseManualInput('\uFEFF User_ID , nickname , Created_At\n1001, sameko, 2026-08-31');
  assert.equal(rows[0].uid, '1001');
  assert.equal(rows[0].screenName, 'sameko');
  assert.equal(rows[0].createdAt, '2026-08-31');
});

test('parseManualInput rejects an unclosed csv quote', () => {
  assert.throws(
    () => parseManualInput('uid,screenName\n1001,"sameko'),
    /未闭合的引号/,
  );
});

test('parseManualInput keeps line breaks inside quoted csv values', () => {
  const rows = parseManualInput('uid,screenName,text\n1001,sameko,"第一行\n第二行"');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].text, '第一行\n第二行');
});

test('parseManualInput ignores null JSON entries', () => {
  const rows = parseManualInput('[null, "", "  ", "sameko"]');
  assert.deepEqual(rows.map((row) => row.screenName), ['sameko']);
});

test('parseManualInput detects delimiters outside quoted names and multiline fields', () => {
  const csv = parseManualInput('1001,"同名;一号","第一行\n第二行"\n1002,乙,转发');
  assert.deepEqual(csv.map(({ uid, screenName }) => [uid, screenName]), [['1001', '同名;一号'], ['1002', '乙']]);
  assert.equal(csv[0].text, '第一行\n第二行');
  const semicolon = parseManualInput('"1001";"名\t字";文本');
  assert.equal(semicolon[0].screenName, '名\t字');
  const tsv = parseManualInput('1001\t"甲;乙"\t内容');
  assert.equal(tsv[0].screenName, '甲;乙');
});

test('parseManualInput treats two columns without a header as uid then nickname', () => {
  const rows = parseManualInput('1001,sameko');
  assert.equal(rows[0].uid, '1001');
  assert.equal(rows[0].screenName, 'sameko');
});

test('punctuation in a comment and header-like nicknames do not change the CSV columns', () => {
  const rows = parseManualInput('1001,time,ok;yes\n1002,name,thank you');
  assert.deepEqual(rows.map(({ uid, screenName, text }) => [uid, screenName, text]), [
    ['1001', 'time', 'ok;yes'],
    ['1002', 'name', 'thank you'],
  ]);
  assert.deepEqual(parseManualInput('time\nAmy').map((row) => row.screenName), ['time', 'Amy']);
});

test('an empty first UID column is preserved in pasted spreadsheets', () => {
  const rows = parseManualInput('\uFEFF\n\tAmy\tHello\r\n1002\tBob\tBye');
  assert.deepEqual(rows.map(({ uid, screenName, text }) => [uid, screenName, text]), [
    ['', 'Amy', 'Hello'],
    ['1002', 'Bob', 'Bye'],
  ]);
});

test('numeric JSON UIDs that lose precision must be supplied as strings', () => {
  assert.throws(() => parseManualInput('[{"uid":3},{"uid":9007199254740993}]'), /第 2 项的 UID.*字符串/);
  assert.throws(() => parseManualInput('[9007199254740993]'), /第 1 项.*字符串/);
  const rows = parseManualInput('[{"uid":"9007199254740993"},{"uid":"9007199254740992"}]');
  assert.deepEqual(rows.map((row) => row.uid), ['9007199254740993', '9007199254740992']);
});

test('parseManualInput keeps JSON string names intact', () => {
  const rows = parseManualInput('["sameko", "alice"]');
  assert.deepEqual(rows.map((row) => row.screenName), ['sameko', 'alice']);
  assert.deepEqual(rows.map((row) => row.uid), ['', '']);
});

test('parseManualInput does not infer JSON fields from object order', () => {
  assert.throws(
    () => parseManualInput('[{"first":"1001","second":"sameko"}]'),
    /第 1 项缺少 uid 或昵称/,
  );
});

test('parseManualInput reports malformed JSON without exposing parser details', () => {
  assert.throws(
    () => parseManualInput('[{"uid":"1001"}'),
    { message: '名单 JSON 格式不正确，请检查文件内容' },
  );
});

test('parseManualInput applies the paste limit to UTF-8 bytes', () => {
  const oversized = '名'.repeat(Math.floor(MAX_MANUAL_FILE_BYTES / 3) + 1);
  assert.throws(() => parseManualInput(oversized), /不能超过 5 MB/);
});

test('parseManualInput rejects oversized manual lists before normalizing them', () => {
  const items = Array.from({ length: MAX_MANUAL_CANDIDATES + 1 }, (_, index) => `候选人${index}`);
  assert.throws(() => parseManualInput(JSON.stringify(items)), /最多支持 20,000 人/);
  assert.throws(() => parseManualInput('uid\n' + items.join('\n') + '\n"'), /最多支持 20,000 人/);
});
