import assert from 'node:assert/strict';
import { preview } from 'vite';
import { launchUiBrowser } from './playwright-browser.mjs';
import { readReleaseInfo } from './release-info.mjs';

const release = readReleaseInfo(process.cwd()).updates[0];
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const url = `http://127.0.0.1:${server.httpServer.address().port}/`;
let browser;
try {
  browser = await launchUiBrowser();
  for (const width of [375, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 850 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [];
    const requests = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/api/**', async route => {
      const path = new URL(route.request().url()).pathname;
      requests.push(path);
      if (path === '/api/health') return route.fulfill({ json: { ok: true } });
      if (path === '/api/draw-count') return route.fulfill({ json: { ok: true, count: 0 } });
      return route.fulfill({ status: 404, json: { ok: false } });
    });

    await page.goto(url);
    await page.getByRole('tab', { name: '名单', exact: true }).click();
    await page.getByRole('button', { name: '手动名单', exact: true }).click();
    await page.getByRole('textbox', { name: '手动候选名单' }).fill('uid,screenName\n1001,小雨\n1002,山茶\n1003,1003');
    await page.getByRole('button', { name: '替换名单', exact: true }).click();
    await page.getByText('山茶', { exact: true }).first().waitFor();
    await page.getByRole('button', { name: /候选用户 3.*UID 1003/ }).click();
    const candidate = page.getByRole('dialog', { name: '候选详情' });
    assert.equal(await candidate.getByRole('button', { name: '复制昵称' }).count(), 0);
    assert.equal(await candidate.getByRole('button', { name: '复制 UID' }).isVisible(), true);
    await candidate.getByRole('button', { name: '关闭候选详情' }).click();

    await page.getByRole('tab', { name: '更多', exact: true }).click();
    await page.locator('.app-summary').click();
    await page.getByRole('dialog', { name: '关于此应用' }).getByRole('button', { name: /更新日志/ }).click();
    const updates = page.getByRole('dialog', { name: '更新日志' });
    const article = updates.locator('article').first();
    const date = article.locator('time');
    assert.equal(await date.innerText(), release.date);
    assert.equal(await date.getAttribute('datetime'), release.rawDate);
    assert.equal(await updates.getByText(release.date).count(), 1);
    assert.equal(await article.locator('h3').innerText(), release.title);
    assert.deepEqual(await article.locator('li').allTextContents(), release.items);
    await article.locator('li').last().scrollIntoViewIfNeeded();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.ok(requests.every(path => ['/api/health', '/api/draw-count'].includes(path)), requests.join(', '));
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`${width}px: manual import and release notes passed`);
  }
} finally {
  await browser?.close();
  await server.close();
}
