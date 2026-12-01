import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildAnnouncementText,
  DRAW_ANNOUNCEMENT_TEMPLATES,
} from './drawAnnouncements.js';

const receipt = {
  source: 'mobile',
  statusUrl: 'https://weibo.com/1/example',
  drawNumber: 3,
  drawnAt: '2026-08-28T10:20:00.000Z',
  candidateCount: 20,
  eligibleCount: 18,
  rules: {
    filters: {
      keyword: '',
      mentionMin: 0,
      uniqueByUser: true,
      excludePrevious: true,
    },
  },
  results: [{
    prize: { name: '一等奖' },
    winners: [
      { uid: '1001', screenName: '小花' },
      { uid: '1002', screenName: 'Alice' },
    ],
  }],
};

test('announcement templates expose concise, grouped and record variants', () => {
  assert.deepEqual(DRAW_ANNOUNCEMENT_TEMPLATES.map((item) => item.value), [
    'concise',
    'grouped',
    'record',
  ]);
});

test('concise announcement keeps the post easy to publish', () => {
  assert.equal(buildAnnouncementText(receipt, 'concise'), [
    '微博转发抽奖｜开奖公示',
    '',
    '一等奖：@小花  @Alice',
    '',
    '请中奖用户留意后续私信。',
    '',
    '原微博：https://weibo.com/1/example',
  ].join('\n'));
});

test('grouped announcement includes the draw number and winner order', () => {
  const text = buildAnnouncementText(receipt, 'grouped');
  assert.match(text, /本链接第 3 次开奖/);
  assert.match(text, /【一等奖】\n01 @小花\n02 @Alice/);
});

test('record announcement includes the recorded random method', () => {
  const text = buildAnnouncementText(receipt, 'record');
  assert.match(text, /开奖次数：本链接第 3 次开奖/);
  assert.match(text, /开奖时间：/);
  assert.match(text, /候选范围：载入 20 条候选 · 可抽 18 条/);
  assert.match(text, /随机规则：SHA-256 · Fisher–Yates/);
});

test('practice announcement is explicit about not counting the draw', () => {
  const practiceReceipt = {
    ...receipt,
    recordState: 'practice',
    drawNumber: null,
  };
  for (const { value } of DRAW_ANNOUNCEMENT_TEMPLATES) {
    const text = buildAnnouncementText(practiceReceipt, value);
    assert.match(text, /^微博转发抽奖｜演练结果\n/);
    assert.match(text, /本地演练 · 不计入开奖次数/);
    assert.doesNotMatch(text, /留意后续私信/);
  }
});

test('numbered and record announcements include a separate reserve list', () => {
  const result = { ...receipt, backups: [{ uid: '1003', screenName: '候补小绿' }, { uid: '1004', screenName: '小红' }] };
  assert.doesNotMatch(buildAnnouncementText(result, 'concise'), /候补/);
  for (const template of ['grouped', 'record']) {
    assert.match(buildAnnouncementText(result, template), /【候补名单】\n01 @候补小绿\n02 @小红/);
  }
});

test('record announcement does not invent a total for legacy receipts', () => {
  const text = buildAnnouncementText({
    ...receipt,
    candidateCount: 0,
    sourceMeta: { legacyCountsIncomplete: true },
  }, 'record');
  assert.match(text, /可抽 18 条 · 旧版记录未保存候选总数/);
  assert.doesNotMatch(text, /载入 0/);
});
