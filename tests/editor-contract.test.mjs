import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const source = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'editor/index.html'), 'utf8');

test('editor entry point loads the standalone editor assets', () => {
  assert.match(html, /<div id="app"><\/div>/);
  assert.match(html, /src="\.\.\/src\/main\.js/);
  assert.match(html, /href="\.\.\/src\/style\.css/);
  assert.match(html, /name="robots" content="noindex,nofollow"/);
});

test('core article workflows remain present', () => {
  for (const name of ['connect', 'dashboard', 'listPosts', 'openFile', 'edit', 'renderEditor', 'readForm', 'preview', 'save', 'remove', 'loadTaxonomies', 'manageTaxonomy', 'logout']) {
    assert.match(source, new RegExp('function\\s+' + name + '\\s*\\('), name + '() should remain available');
  }
  for (const selector of ['list-search', 'list-status', 'publish-now', 'unpublish', 'date', 'slug-side', 'delete', 'preview', 'save']) {
    assert.ok(source.includes('id="' + selector + '"'), 'missing editor control: ' + selector);
  }
});

test('editor keeps media, table, map and HTML embed workflows', () => {
  for (const name of ['openMediaPicker', 'uploadImage', 'insertHtmlEmbed', 'insertGoogleMapAtCursor', 'makeGoogleMapBlock', 'applyGoogleMap', 'resizeTable', 'setTableHeader', 'refreshEditorToc', 'showBlockInspector']) {
    assert.ok(source.includes(name), name + ' should remain referenced');
  }
  assert.match(source, /article-html-embed/);
  assert.match(source, /article-map/);
  assert.match(source, /data-widget="table"/);
  assert.match(source, /data-widget="toc"/);
});

test('embedded article HTML is sanitized and iframe hosts are restricted to HTTPS', () => {
  assert.match(source, /DOMPurify\.sanitize/);
  assert.match(source, /u\.protocol!=='https:'/);
  for (const host of ['google.com', 'google.co.jp', 'youtube.com', 'youtube-nocookie.com', 'youtu.be', 'vimeo.com']) {
    assert.ok(source.includes("'" + host + "'"), 'expected iframe host allowlist entry: ' + host);
  }
});

test('article persistence retains frontmatter and GitHub create/update/delete operations', () => {
  for (const field of ['title', 'slug', 'description', 'area', 'genres', 'keywords', 'publishedAt', 'author', 'thumbnail', 'draft']) {
    assert.ok(source.includes('\\n' + field + ':'), 'frontmatter field ' + field + ' should be retained');
  }
  assert.match(source, /method:'PUT'/);
  assert.match(source, /method:'DELETE'/);
  assert.match(source, /予約投稿として保存しました/);
  assert.match(source, /今すぐ公開する設定で保存しました/);
  assert.match(source, /async function unpublishArticle\(/);
  assert.match(source, /公開サイトから取り下げ、下書きとして保存します/);
  assert.match(source, /a\.draft=true;[\s\S]{0,100}await save\(a\)/);
});
test('articles with a publication date are not misclassified as drafts', () => {
  assert.match(source, /const normalizedDraft=a\.draft===true&&!a\.publishedAt/);
  assert.match(source, /const isDraft=a\.draft===true&&!a\.publishedAt/);
  assert.ok(source.includes('const isPublished=!!a.slug&&!isDraft&&!isFuture&&!!a.publishedAt;'));
  assert.ok(source.includes('通常の保存では公開状態を維持します。'));
  assert.ok(source.includes("dateInput?dateInput.value:(a.publishedAt||'')"));
});

test('new posts start unsaved and editor settings drawer starts hidden', () => {
  assert.match(source, /S\.sidebar='hidden';S\.leftSidebar=false/);
  assert.match(source, /S\.dirty=!S\.article\?\.slug\|\|\(S\.baseline!==null&&currentSnapshot\(\)!==S\.baseline\)/);
});

test('editor side drawers have bounded vertical scrolling', () => {
  assert.match(fs.readFileSync(path.join(root, 'src/style.css'), 'utf8'), /overflow-y:auto!important; overscroll-behavior-y:contain/);
});

test('article editing is protected by shared expiring locks', () => {
  for (const token of [
    'LOCK_REGISTRY_PATH',
    'mutateEditorLockRegistry',
    'EDITOR_LOCK_TTL',
    'acquireEditorLock(slug)',
    'loadEditorLockStatuses',
    'releaseEditorLock',
    '編集中：',
    'ロック確認不可'
  ]) assert.ok(source.includes(token), 'missing shared editor lock behavior: ' + token);
  assert.match(source, /disabled title=/);
  assert.match(source, /EDITOR_LOCK_HEARTBEAT/);
  assert.match(source, /current\.sha/);
});

test('same editor code routes production and develop to isolated content branches', () => {
  assert.ok(source.includes('IS_DEVELOP_EDITOR=') && source.includes('develop') && source.includes('editor'), 'develop editor route should be detected');
  assert.match(source, /CONTENT_BRANCH=IS_DEVELOP_EDITOR\?'develop':'main'/);
  assert.ok(source.includes('src/content/test-posts'), 'develop test content folder should be isolated');
  assert.match(source, /body\.branch=CONTENT_BRANCH/);
  assert.match(source, /SITE_DATA_BASE\+'editor-posts\.json/);
});


test('published articles show an unpublish action instead of draft publication controls', () => {
  const settings = source.slice(source.indexOf('function postSettings(a){'), source.indexOf('function updatePublishSummary'));
  assert.match(settings, /isPublished\s*\?/);
  assert.match(settings, /id="unpublish"/);
  assert.ok(!settings.slice(settings.indexOf("const publishPanel=isPublished"), settings.indexOf(": '<div class=\"panel\"><h3>公開設定")).includes('id="date"'));
  assert.ok(!settings.slice(settings.indexOf("const publishPanel=isPublished"), settings.indexOf(": '<div class=\"panel\"><h3>公開設定")).includes('id="publish-now"'));
  assert.ok(settings.includes('id="date"') && settings.includes('id="publish-now"'), 'draft and scheduled articles retain publication controls');
});
