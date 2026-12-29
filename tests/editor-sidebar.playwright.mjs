import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(process.argv[2] || '.');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8' };
const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
    let relative;
    if (pathname === '/editor/' || pathname === '/editor') relative = 'editor/index.html';
    else if (pathname.startsWith('/src/')) relative = pathname.slice(1);
    else if (pathname === '/develop/editor/' || pathname === '/develop/editor') relative = 'editor/index.html';
    else if (pathname.startsWith('/develop/')) relative = pathname.slice('/develop/'.length);
    else { res.writeHead(404); res.end('Not found'); return; }
    const file = resolve(root, relative);
    if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403); res.end(); return; }
    res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { res.writeHead(404); res.end('Not found'); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const address = server.address();
const browser = await chromium.launch({ headless: true });
const failures = [];
try {
  for (const viewport of [{ width: 1366, height: 900 }, { width: 390, height: 844 }]) {
    for (const environment of [{ path: '/editor/', branch: 'main' }, { path: '/develop/editor/', branch: 'develop' }]) {
      const page = await browser.newPage({ viewport });
      const observedContentReads = [];
      let articleRead = null;
      let taxonomyWriteBranch = null;
      page.on('pageerror', error => failures.push(environment.branch + '/' + viewport.width + 'px: ' + error.message));
      page.on('request', request => {
        if (request.url().includes('/repos/kumarismweb/kumarism-claud/contents/')) {
          const url = new URL(request.url());
          observedContentReads.push(url.searchParams.get('ref'));
          if (url.pathname.includes('branch-fixture.md')) articleRead = { path: url.pathname, ref: url.searchParams.get('ref') };
        }
      });
      page.on('dialog', dialog => dialog.type() === 'prompt'
        ? dialog.accept(['食べる','観光','宿泊','体験','イベント','文化・歴史','自然','買い物','テスト'].join('\n'))
        : dialog.accept());
      await page.addInitScript(() => sessionStorage.setItem('km_github_token', 'playwright-test-token'));
      await page.route('https://api.github.com/**', async route => {
        const url = new URL(route.request().url());
        const method = route.request().method();
        if (url.pathname === '/user') return route.fulfill({ status: 200, json: { login: 'playwright-editor' } });
        if (url.pathname.endsWith('/src/content/taxonomies.json') && method === 'GET') {
          return route.fulfill({ status: 200, json: { sha: 'taxonomy-sha', content: Buffer.from(JSON.stringify({ categories: ['熊本県内全域'], genres: ['食べる', '観光'] })).toString('base64') } });
        }
        if (url.pathname.endsWith('/src/content/.editor-locks.json') && method === 'GET') {
          return route.fulfill({ status: 200, json: { sha: 'lock-registry-sha', content: Buffer.from(JSON.stringify({ locks: {} })).toString('base64') } });
        }
        if (url.pathname.endsWith('/src/content/.editor-locks.json') && method === 'PUT') {
          return route.fulfill({ status: 200, json: { content: { sha: 'lock-registry-updated' } } });
        }
        if (url.pathname.endsWith('/branch-fixture.md') && method === 'GET') {
          const markdown = '---\\ntitle: Branch fixture\\nslug: branch-fixture\\ndescription: \\"\\narea: 熊本県内全域\\ngenres: []\\nkeywords: []\\npublishedAt: \\"\\nauthor: Kumarism編集部\\nthumbnail: \\"\\ndraft: true\\n---\\n\\n参照先分離テスト本文\\n';
          return route.fulfill({ status: 200, json: { sha: 'article-fixture-sha', content: Buffer.from(markdown).toString('base64') } });
        }
        if (url.pathname.endsWith('/src/content/taxonomies.json') && method === 'PUT') {
          taxonomyWriteBranch = JSON.parse(route.request().postData() || '{}').branch || null;
          return route.fulfill({ status: 200, json: { content: { sha: 'updated-taxonomy-sha' } } });
        }
        if (url.pathname.endsWith('/actions/runs')) return route.fulfill({ status: 200, json: { workflow_runs: [] } });
        return route.fulfill({ status: 404, json: { message: 'Not Found' } });
      });
      const articleIndex = JSON.stringify([{ slug: 'branch-fixture', title: 'Branch fixture', area: '熊本県内全域', draft: true, publishedAt: '' }]);
      await page.route('**/kumarism/**/editor-posts.json*', route => route.fulfill({ status: 200, contentType: 'application/json', body: articleIndex }));
      await page.route('**/kumarism/editor-posts.json*', route => route.fulfill({ status: 200, contentType: 'application/json', body: articleIndex }));
      await page.route('**/kumarism/**/article-views.json*', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"articles":{}}' }));
      await page.route('**/kumarism/article-views.json*', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"articles":{}}' }));
      await page.goto('http://127.0.0.1:' + address.port + environment.path, { waitUntil: 'domcontentloaded' });
      await page.locator('[data-slug="branch-fixture"]').waitFor({ state: 'visible', timeout: 30000 });
      await page.locator('[data-slug="branch-fixture"]').click();
      await page.locator('#visual-editor').waitFor({ state: 'visible' });
      assert.equal(articleRead?.ref, environment.branch, 'article GET ref must be ' + environment.branch + ': ' + JSON.stringify(articleRead));
      const expectedFolder = environment.branch === 'main' ? '/src/content/posts/branch-fixture.md' : '/src/content/test-posts/branch-fixture.md';
      assert.equal(articleRead?.path, '/repos/kumarismweb/kumarism-claud/contents' + expectedFolder, 'article GET used wrong content folder: ' + JSON.stringify(articleRead));
      await page.locator('#posts').click();
      await page.locator('#new').waitFor({ state: 'visible' });
      await page.locator('#new').click();
      await page.locator('#visual-editor').waitFor({ state: 'visible' });
      await page.locator('#title').fill('Playwright sidebar persistence test');
      await page.locator('#visual-editor').fill('設定を開閉しても保持される本文テキスト。');
      await page.locator('#settings-toggle').click();
      const drawer = page.locator('.settings-sidebar');
      await drawer.waitFor({ state: 'visible' });
      const drawerBox = await drawer.boundingBox();
      assert.ok(drawerBox && drawerBox.height > viewport.height * 0.6, 'drawer height is insufficient for ' + environment.branch + '/' + viewport.width + ': ' + JSON.stringify(drawerBox));
      for (const tab of ['post', 'publish', 'block']) {
        await page.locator('.sidebar-tabs [data-tab="' + tab + '"]').click();
        assert.equal(await page.locator('.sidebar-tabs [data-tab="' + tab + '"]').getAttribute('class'), 'selected');
      }
      await page.locator('#settings-toggle').click();
      assert.equal(await drawer.isVisible(), false);
      assert.ok((await page.locator('#visual-editor').innerText()).includes('設定を開閉しても保持される本文テキスト。'), 'body lost on close: ' + environment.branch);
      await page.locator('#settings-toggle').click();
      assert.ok((await page.locator('#visual-editor').innerText()).includes('設定を開閉しても保持される本文テキスト。'), 'body lost on reopen: ' + environment.branch);
      await page.locator('[data-tab="post"]').click();
      await page.locator('#manage-genres').click();
      await page.locator('#visual-editor').waitFor({ state: 'visible' });
      assert.equal(taxonomyWriteBranch, environment.branch, 'taxonomy PUT used wrong branch: ' + taxonomyWriteBranch);
      assert.ok(observedContentReads.includes(environment.branch), 'GET ref did not include ' + environment.branch + ': ' + JSON.stringify(observedContentReads));
      assert.ok((await page.locator('#visual-editor').innerText()).includes('設定を開閉しても保持される本文テキスト。'), 'body lost after taxonomy edit: ' + environment.branch);
      await page.locator('#preview').click();
      await page.locator('#return').click();
      assert.ok((await page.locator('#visual-editor').innerText()).includes('設定を開閉しても保持される本文テキスト。'), 'body lost after preview: ' + environment.branch);
      if (viewport.width === 390) {
        for (const id of ['#settings-toggle', '#left-toggle']) {
          const box = await page.locator(id).boundingBox();
          assert.ok(box && box.x >= 0 && box.x + box.width <= viewport.width, id + ' overflowed viewport: ' + JSON.stringify(box));
        }
      }
      await page.close();
    }
  }
  assert.deepEqual(failures, []);
  process.stdout.write('Playwright branch isolation and editor sidebar checks passed for main/develop at 1366px and 390px.\n');
} finally {
  await browser.close();
  await new Promise(done => server.close(done));
}
