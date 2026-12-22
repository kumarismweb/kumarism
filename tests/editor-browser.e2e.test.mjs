import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
let server;
let origin;
let browser;

const taxonomy = Buffer.from(JSON.stringify({
  categories: ['熊本市エリア', '山鹿市'],
  genres: ['食べる', '観光']
})).toString('base64');

async function startServer() {
  server = createServer(async (req, res) => {
    const requestPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const pathname = requestPath.startsWith('/kumarism/') ? requestPath.slice('/kumarism'.length) : requestPath;
    const file = pathname.endsWith('/') ? resolve(root, '.' + pathname, 'index.html') : resolve(root, '.' + pathname);
    if (file !== root && !file.startsWith(root + sep)) {
      res.writeHead(403).end();
      return;
    }
    try {
      const body = await readFile(file);
      const type = extname(file) === '.html' ? 'text/html; charset=utf-8'
        : extname(file) === '.js' ? 'text/javascript; charset=utf-8'
        : extname(file) === '.css' ? 'text/css; charset=utf-8'
        : 'application/octet-stream';
      res.writeHead(200, { 'content-type': type }).end(body);
    } catch {
      res.writeHead(404).end('Not found');
    }
  });
  await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
  origin = `http://127.0.0.1:${server.address().port}`;
}

test('editor login, authenticated dashboard, editing and preview work in a browser', async t => {
  await startServer();
  browser = await chromium.launch({ headless: true });
  t.after(async () => {
    await browser?.close();
    await new Promise(resolveClose => server?.close(resolveClose));
  });

  const page = await browser.newPage();
  await page.route('https://esm.sh/marked@15.0.12', route => route.fulfill({
    status: 200, contentType: 'application/javascript',
    body: 'export const marked = { parse: value => String(value ?? "") };'
  }));
  await page.route('https://esm.sh/dompurify@3.2.6', route => route.fulfill({
    status: 200, contentType: 'application/javascript',
    body: 'export default { sanitize: value => String(value ?? "") };'
  }));

  let authenticated = false;
  await page.route('https://api.github.com/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/user') {
      if (!authenticated) return route.fulfill({ status: 401, json: { message: 'Bad credentials' } });
      return route.fulfill({ status: 200, json: { login: 'browser-test' } });
    }
    if (url.pathname === '/repos/kumarismweb/kumarism-claud/contents/src/content/taxonomies.json') {
      return route.fulfill({ status: 200, json: { sha: 'taxonomy-sha', content: taxonomy } });
    }
    if (url.pathname === '/repos/kumarismweb/kumarism-claud/contents/src/content/posts') {
      return route.fulfill({ status: 200, json: { sha: 'posts-sha', name: 'posts' } });
    }
    return route.fulfill({ status: 404, json: { message: 'Not Found' } });
  });
  await page.route('**/editor-posts.json**', route => route.fulfill({
    status: 200, json: [
      { title: 'テスト記事', slug: 'test-article', area: '熊本市エリア', publishedAt: '2026-01-01T10:00:00+09:00', draft: false }
    ]
  }));

  await page.goto(origin + '/kumarism/editor/');
  await page.getByRole('heading', { name: /^記事を書く。/ }).waitFor();
  assert.equal(await page.locator('#token').count(), 1);
  await page.locator('#token').fill('invalid-test-token');
  await page.getByRole('button', { name: /GitHubに接続/ }).click();
  await page.getByText(/接続できません：Bad credentials/).waitFor();
  assert.equal(await page.evaluate(() => sessionStorage.getItem('km_github_token')), null);

  authenticated = true;
  await page.locator('#token').fill('mock-valid-token');
  await page.getByRole('button', { name: /GitHubに接続/ }).click();
  await page.getByRole('heading', { name: '投稿一覧' }).waitFor();
  await page.getByText('テスト記事').waitFor();
  assert.equal(await page.locator('#who').textContent(), '@browser-test');

  await page.locator('#new').click();
  await page.locator('#title').fill('ブラウザテスト記事');
  await page.locator('#visual-editor').fill('本文のテストです。');
  // The editor intentionally starts with the block library collapsed.
  assert.equal(await page.locator('.editor-workspace').evaluate(el => el.classList.contains('left-library-hidden')), true);
  await page.locator('#left-toggle').click();
  assert.equal(await page.locator('.editor-workspace').evaluate(el => el.classList.contains('left-library-hidden')), false);
  await page.locator('[data-widget="h2"]').click();
  assert.match(await page.locator('#visual-editor').innerHTML(), /<h2\b/);
  await page.locator('#left-toggle').click();
  assert.equal(await page.locator('.editor-workspace').evaluate(el => el.classList.contains('left-library-hidden')), true);

  await page.locator('#preview').click();
  await page.locator('#preview-frame').waitFor();
  assert.equal(await page.locator('#preview-frame').getAttribute('title'), '公開サイトのプレビュー');
  await page.locator('#return').click();
  await page.locator('#visual-editor').waitFor();
  assert.equal(await page.locator('#title').inputValue(), 'ブラウザテスト記事');
});
