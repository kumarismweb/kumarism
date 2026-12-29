import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(process.argv[2] || '.');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8'
};
const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
    let relative;
    if (pathname === '/develop/editor/' || pathname === '/develop/editor') relative = 'editor/index.html';
    else if (pathname.startsWith('/develop/')) relative = pathname.slice('/develop/'.length);
    else { res.writeHead(404); res.end('Not found'); return; }
    const file = resolve(root, relative);
    if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403); res.end(); return; }
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});
await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
const address = server.address();
const browser = await chromium.launch({ headless: true });
const failures = [];
try {
  for (const viewport of [{ width: 1366, height: 900 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport });
    page.on('pageerror', error => failures.push(`page error at ${viewport.width}px: ${error.message}`));
    page.on('dialog', dialog => dialog.type() === 'prompt'
      ? dialog.accept('食べる\\n観光\\n宿泊\\n体験\\nイベント\\n文化・歴史\\n自然\\n買い物\\nテスト')
      : dialog.accept());
    await page.addInitScript(() => sessionStorage.setItem('km_github_token', 'playwright-test-token'));
    await page.route('https://api.github.com/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/user') {
        await route.fulfill({ status: 200, json: { login: 'playwright-editor' } });
        return;
      }
      if (url.pathname.endsWith('/src/content/.editor-locks.json')) {
        await route.fulfill({
          status: 200,
          json: { sha: 'lock-registry-sha', content: Buffer.from(JSON.stringify({ locks: {} })).toString('base64') }
        });
        return;
      }
      if (url.pathname.endsWith('/src/content/taxonomies.json') && route.request().method() === 'PUT') {
        await route.fulfill({ status: 200, json: { content: { sha: 'updated-taxonomy-sha' } } });
        return;
      }
      await route.fulfill({ status: 404, json: { message: 'Not Found' } });
    });
    await page.route('**/kumarism/develop/editor-posts.json*', route =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );
    await page.route('**/kumarism/develop/article-views.json*', route =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"articles":{}}' })
    );

    await page.goto(`http://127.0.0.1:${address.port}/develop/editor/`, { waitUntil: 'domcontentloaded' });
    await page.locator('#new').waitFor({ state: 'visible', timeout: 30000 });
    await page.locator('#new').click();
    await page.locator('#visual-editor').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#deploy-status').count(), 0, 'deployment status banner must not be rendered');
    const commandBar = await page.locator('.editor-topbar').boundingBox();
    assert.ok(commandBar && Math.abs(commandBar.y) <= 1,
      `editor command bar must start at the top of the viewport at ${viewport.width}px; got ${JSON.stringify(commandBar)}`);
    await page.locator('#title').fill('Playwright sidebar persistence test');
    await page.locator('#visual-editor').fill('設定を開閉しても保持される本文テキスト。');

    await page.locator('#settings-toggle').click();
    const drawer = page.locator('.settings-sidebar');
    await drawer.waitFor({ state: 'visible' });
    const drawerBox = await drawer.boundingBox();
    assert.ok(drawerBox && Math.abs(drawerBox.y - 54) <= 1,
      `settings drawer must begin directly below the 54px top toolbar at ${viewport.width}px; got ${JSON.stringify(drawerBox)}`);
    assert.ok(drawerBox && drawerBox.height > viewport.height * 0.6,
      `settings drawer must occupy the viewport at ${viewport.width}px; got ${JSON.stringify(drawerBox)}`);

    for (const tab of ['post', 'publish', 'block']) {
      await page.locator(`.sidebar-tabs [data-tab="${tab}"]`).click();
      assert.equal(await page.locator(`.sidebar-tabs [data-tab="${tab}"]`).getAttribute('class'), 'selected');
    }

    await page.locator('#settings-toggle').click();
    assert.equal(await drawer.isVisible(), false);
    assert.ok((await page.locator('#visual-editor').innerText()).includes('設定を開閉しても保持される本文テキスト。'),
      `body text was lost after closing settings at ${viewport.width}px`);

    await page.locator('#settings-toggle').click();
    assert.ok((await page.locator('#visual-editor').innerText()).includes('設定を開閉しても保持される本文テキスト。'),
      `body text was lost after reopening settings at ${viewport.width}px`);

    await page.locator('[data-tab="post"]').click();
    await page.locator('#manage-genres').click();
    await page.locator('#visual-editor').waitFor({ state: 'visible' });
    assert.ok((await page.locator('#visual-editor').innerText()).includes('設定を開閉しても保持される本文テキスト。'),
      `body text was lost after the taxonomy management rerender at ${viewport.width}px`);

    await page.locator('#preview').click();
    await page.locator('#return').click();
    assert.ok((await page.locator('#visual-editor').innerText()).includes('設定を開閉しても保持される本文テキスト。'),
      `body text was lost after preview return at ${viewport.width}px`);

    if (viewport.width === 390) {
      for (const id of ['#settings-toggle', '#left-toggle']) {
        const box = await page.locator(id).boundingBox();
        assert.ok(box && box.x >= 0 && box.x + box.width <= viewport.width,
          `${id} must remain within the 390px viewport: ${JSON.stringify(box)}`);
      }
    }
    await page.close();
  }
  assert.deepEqual(failures, []);
  process.stdout.write('Playwright editor sidebar checks passed at 1366px and 390px.\n');
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
