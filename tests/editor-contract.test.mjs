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
  assert.match(source, /公開サイトから取り下げ、下書きに戻します/);
  assert.match(source, /a\.draft=true;[\s\S]{0,100}await save\(a\)/);
});
test("editor publication status matches the public site draft/date rules", () => {
  assert.match(source, /function publicationStatus\(post,now=Date\.now\(\)\)/);
  assert.match(source, /Date\.parse\(post\.publishedAt\|\|''\)/);
  assert.match(source, /status==='invalid'\?'公開日時未設定':'公開'/);
  assert.match(source, /<option value="invalid">公開日時未設定<\/option>/);
  assert.doesNotMatch(source, /new Date\(storedDateTime\(f\.publishedAt\)\)\.getTime\(\)>Date\.now\(\)/);
});

test('articles with a publication date are not misclassified as drafts', () => {
  assert.match(source, /const normalizedDraft=a\.draft===true;/);
  assert.match(source, /const isDraft=a\.draft===true;/);
  assert.ok(source.includes('const isPublished=!!a.slug&&!isDraft&&!isFuture;'));
  assert.ok(source.includes('else if(a._originalDraft===false){'));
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


test('transient lock-status polling failures preserve the last verified snapshot and rely on atomic acquisition', () => {
  const start = source.indexOf('S.lockListTimer=setInterval');
  const marker = 'EDITOR_LOCK_POLL);';
  const end = source.indexOf(marker, start);
  assert.ok(start >= 0 && end > start, 'lock polling interval should exist');
  const poll = source.slice(start, end + marker.length);
  assert.match(poll, /catch\(e\)\{console\.warn/);
  assert.doesNotMatch(poll, /S\.lockStatusReady=false/);
  assert.match(source, /const acquired=await acquireEditorLock\(slug\)/);
  assert.match(source, /async function acquireEditorLock\(slug\)/);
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
    '状態を再確認して編集'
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


test('settings drawer opens on article settings tab and all sidebar tabs are selectable', () => {
  assert.match(source, /const opening=S\.sidebar==='hidden'/);
  assert.match(source, /S\.sidebar=opening\?'post':'hidden';/);
  assert.match(source, /setAttribute\('aria-expanded',String\(opening\)\)/);
  assert.ok(source.includes('data-tab="publish"'));
  assert.ok(source.includes('data-tab="post"'));
  assert.ok(source.includes('data-tab="block"'));
  assert.ok(source.includes("querySelectorAll('[data-tab]')"));
  assert.ok(fs.readFileSync(path.join(root, 'src/style.css'), 'utf8').includes('.sidebar-hidden{display:none}'));
});

test('publication controls live in the dedicated selectable sidebar tab', () => {
  assert.ok(source.includes("S.sidebar==='publish'?publishSettings(a)"));
  const settings = source.slice(source.indexOf('function publishSettings(a){'), source.indexOf('function postSettings(a){'));
  assert.ok(settings.includes('isPublished'));
  assert.ok(settings.includes('id="unpublish"'));
  assert.ok(settings.includes('id="date"'));
  assert.ok(settings.includes('id="publish-now"'));
  assert.ok(settings.includes('id="slug-side"'), 'URL slug is visible in the default publication settings tab');
  assert.ok(settings.includes('URLスラッグ'));
  assert.ok(settings.includes('記事URL'));
  const post = source.slice(source.indexOf('function postSettings(a){'), source.indexOf('function updatePublishSummary'));
  assert.ok(!post.includes('id="date"') && !post.includes('id="publish-now"'), 'publication controls are not duplicated in the post tab');
});

test('develop editor can resolve and open its isolated test article', () => {
  assert.ok(source.includes("const CONTENT_BRANCH=IS_DEVELOP_EDITOR?'develop':'main'"));
  assert.ok(source.includes("FOLDER=IS_DEVELOP_EDITOR?'src/content/test-posts':'src/content/posts'"));
  assert.ok(source.includes("const pathFor=slug=>'/repos/'+REPO+'/contents/'+FOLDER+'/'+encodeURIComponent(slug)+'.md'"));
  assert.ok(source.includes('stage=\'記事ファイルの取得\';const d=await api(pathFor(slug));'));
  assert.ok(source.includes('const article=parse(decode(d.content));edit({...article,slug,sha:d.sha});'));
  assert.ok(source.includes("requestPath+=(requestPath.includes('?')?'&':'?')+'ref='+CONTENT_BRANCH"));
});

test('develop test article fixture exists and its slug maps to the file opened by the editor', t => {
  const fixture = path.join(root, 'site-content-develop', 'src', 'content', 'test-posts', 'editor-test-post.md');
  const lockFile = path.join(root, '..', 'site-content-develop', 'src', 'content', '.editor-locks.json');
  if (!fs.existsSync(fixture) || !fs.existsSync(lockFile)) {
    t.skip('develop content checkout is supplied by the regression-test workflow');
    return;
  }
  const article = fs.readFileSync(fixture, 'utf8');
  assert.ok(article.includes('slug: "editor-test-post"'), 'test article slug must match its filename');
  const registry = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
  assert.ok(registry && registry.locks && typeof registry.locks === 'object', 'editor lock registry must be valid JSON');
});


test('lock registry cache busting is applied before branch ref and writes valid JSON whitespace', () => {
  const apiStart = source.indexOf('const api=async(path,opt={})=>{');
  const apiEnd = source.indexOf('const pathFor=', apiStart);
  const api = source.slice(apiStart, apiEnd);
  assert.ok(api.indexOf("if(path===LOCK_REGISTRY_PATH&&method==='GET')") < api.indexOf("if(requestPath.startsWith('/repos/'+REPO+'/contents/')"), 'lock cache-buster must run before ref is appended');
  assert.match(api, /cache:method==='GET'\?'no-store'/);
  assert.ok(source.includes("JSON.stringify({locks:result.locks},null,2)+'\\n'"), 'registry must end with a real newline escape, not literal backslash-n');
});

test('editor lock writes bypass cached registry reads and retry stale SHA conflicts with backoff', () => {
  assert.match(source, /_lock_read='\+Date\.now\(\)/);
  assert.match(source, /const maxAttempts=8/);
  assert.match(source, /await new Promise\(resolve=>setTimeout\(resolve,150\*Math\.pow\(2,/);
  assert.match(source, /const conflict=\/sha\|conflict\|does not match/);
});

test('successful saves immediately update the editor list without waiting for the generated index rebuild', () => {
  assert.match(source, /async function listPosts\(savedArticle=null\)/);
  assert.match(source, /if\(savedArticle\?\.slug\)/);
  assert.match(source, /const savedRecord=\{\.\.\.savedArticle,category:savedArticle\.area/);
  assert.match(source, /await listPosts\(a\)/);
});

test('same GitHub account can re-enter and manage its editor lock across page sessions', () => {
  assert.match(source, /function sameEditorLogin\(a,b\)/);
  assert.match(source, /!sameEditorLogin\(existing\.login,S\.login\)/);
  assert.match(source, /!sameEditorLogin\(existing\.login,current\.login\)/);
  assert.match(source, /!sameEditorLogin\(existing\.login,lock\.login\)/);
  assert.match(source, /const locked=!!lock&&Number\(lock\.expiresAt\)>Date\.now\(\)&&!sameEditorLogin\(lock\.login,S\.login\)/);
  assert.match(source, /\(locked\?'disabled title=/);
  assert.doesNotMatch(source, /locked\|\|unavailable\?'disabled/);
});

test('unknown lock-list status does not block the authoritative edit attempt', () => {
  assert.match(source, /状態を再確認して編集/);
  assert.match(source, /const acquired=await acquireEditorLock\(slug\)/);
});

test('drafts never receive an implicit publication date and only explicit scheduling can publish them', () => {
  assert.ok(source.includes("JSON.stringify(a.draft?'':normalizePublishedAt(a.publishedAt))"), 'draft frontmatter must always have an empty publication date and published times must be normalized to JST');
  assert.ok(source.includes("return v+':00+09:00'"), 'local publication date-time must be serialized with the JST offset');
  assert.match(source, /publishedAt:normalizedPublishedAt,draft:normalizedDraft/);
  assert.match(source, /draft:dateInput\?!publishedAt:\(a\.draft===true\)/);
  assert.match(source, /else if\(a\.draft===true\)\{a\.publishedAt='';a\.draft=true;\}/);
  assert.match(source, /else if\(a\.publishedAt\)\{/);
  assert.ok(source.includes("a._publishImmediately"), 'immediate publication must remain an explicit action');
  assert.ok(source.includes('>公開する</button>'), 'immediate publication action is clearly labeled');
  assert.ok(source.includes('a._originalDraft===false'), 'ordinary saves preserve previously published state even when publishedAt is empty');
  assert.ok(source.includes("指定日時に自動で公開されます。"), 'explicit future dates retain scheduled publication behavior');
});


test('editor keeps a branch-isolated local recovery copy and restores only against the same base revision', () => {
  assert.match(source, /function editorBackupKey\(article\)/);
  assert.match(source, /km_editor_backup:/);
  assert.match(source, /function scheduleLocalBackup\(/);
  assert.match(source, /localStorage\.setItem\(S\.backupKey\|\|editorBackupKey/);
  assert.match(source, /backup\.baseSha===\(a\.sha\|\|null\)/);
  assert.match(source, /復元しますか/);
  assert.match(source, /localStorage\.removeItem\(S\.backupKey\)/);
  assert.match(source, /e\.key\.toLowerCase\(\)!=='s'/);
  assert.match(source, /id="backup-state"/);
  assert.match(source, /S\.baseline=recovered\?/);
  assert.match(source, /beforeunload',e=>\{if\(S\.dirty\)\{writeLocalBackup\(\)/);
  assert.match(source, /if\(S\.backupKey\)localStorage\.removeItem\(S\.backupKey\);S\.dirty=false/);
});


test('dashboard reports the latest deployment state for the editor branch without changing content repository routing', () => {
  assert.match(source, /const SITE_REPO='kumarismweb\/kumarism'/);
  assert.match(source, /async function refreshDeployStatus\(/);
  assert.match(source, /actions\/runs\?branch='\+CONTENT_BRANCH/);
  assert.match(source, /Build and deploy Kumarism Pages/);
  assert.match(source, /id="deploy-status"/);
  assert.match(source, /const REPO='kumarismweb\/kumarism-claud'/);
});


test('stale local backups are opened only as copy-only recovery and cannot overwrite newer remote edits', () => {
  assert.match(source, /S\.conflictRecovery=true/);
  assert.match(source, /旧版をコピー用（GitHubへの保存不可）/);
  assert.match(source, /if\(S\.conflictRecovery\)\{alert/);
  assert.match(source, /S\.editorLockLost\|\|S\.conflictRecovery/);
});


test('public site builds exclude draft files only after the editor index has been generated', () => {
  const workflow = fs.readFileSync(path.join(root, '.github/workflows/pages.yml'), 'utf8');
  assert.match(workflow, /Generate editor post index[\s\S]*?Build and verify Astro site/);
  assert.match(workflow, /Excluded draft from public build/);
  assert.match(workflow, /Excluded draft from develop build/);
  assert.match(workflow, /draft:\\s\*\(\?:true/);
});


test('block inspector keeps the selected semantic block separate from its movable editor container', () => {
  const targetStart = source.indexOf('function blockTarget(');
  const moveStart = source.indexOf('function blockMoveTarget(', targetStart);
  const moveEnd = source.indexOf('\nfunction ', moveStart);
  assert.ok(targetStart >= 0 && moveStart > targetStart, 'separate selection and movement resolvers must exist');
  const selectionResolver = source.slice(targetStart, moveStart);
  const movementResolver = source.slice(moveStart, moveEnd > moveStart ? moveEnd : source.length);
  assert.ok(!selectionResolver.includes('while(target.parentElement'), 'inspector selection must not be lifted to an outer wrapper');
  assert.ok(selectionResolver.includes("el.matches('p,h1,h2,h3,hr,ul,ol,li,pre')"), 'paragraphs and text blocks must remain individually selectable inside composite blocks');
  assert.ok(source.includes("if(el.matches('p'))return '<div class=\"panel\"><h3>段落</h3>"), 'paragraph inspector must expose explicit move and delete controls');
  assert.ok(movementResolver.includes("target.parentElement.matches('p')"), 'inline images must move with their containing paragraph');
  assert.ok(source.includes("const root=blockMoveTarget(el),parent=root?.parentElement,editor=$('#visual-editor')"));
  assert.ok(source.includes('parent.insertBefore(root,sibling)'));
  assert.ok(source.includes('parent.insertBefore(sibling,root)'));
  assert.ok(source.includes('sibling.parentElement!==parent'), 'movement must stay within the selected block parent');
  assert.ok(source.includes('refreshEditorToc(editor);showBlockInspector(el);updateMoveAvailability();markChanged()'), 'moving a block refreshes TOC while preserving its selected settings');
  assert.ok(source.includes('up.disabled=!root?.previousElementSibling') && source.includes('down.disabled=!root?.nextElementSibling'), 'movement buttons reflect available directions');
  assert.ok(source.includes('id="block-up"') && source.includes('id="block-down"'));
  const inspectorStart = source.indexOf('function showBlockInspector(');
  const inspectorEnd = source.indexOf('\nfunction ', inspectorStart);
  const inspector = source.slice(inspectorStart, inspectorEnd > inspectorStart ? inspectorEnd : source.length);
  assert.ok(inspector.includes("$('.settings-sidebar')?.classList.remove('sidebar-hidden')"), 'selecting a block must unhide the sidebar itself');
  assert.ok(inspector.includes("$('#settings-toggle')?.setAttribute('aria-expanded','true')"), 'the settings toggle must reflect the open sidebar');
});

test('block inspector exposes and binds settings for every supported block family', () => {
  const start = source.indexOf('function blockSettings(');
  const end = source.indexOf('function blockMoveButtons(', start);
  const settings = source.slice(start, end);
  for (const selector of ['.article-info-box', '.article-html-embed', '.article-map', 'img', 'table', '.article-callout', 'hr', '.article-button-wrap,.article-linkcard']) {
    assert.ok(settings.includes(selector), 'missing block settings for ' + selector);
  }
  const bindStart = source.indexOf('function bindBlockInspector(');
  const bindEnd = source.indexOf('function blockTarget(', bindStart);
  const bindings = source.slice(bindStart, bindEnd);
  for (const control of ['#block-remove', '#block-up', '#block-down', '#info-add-row', '[data-info-label]', '[data-info-value]', '[data-info-remove]', '#map-apply', '#callout-style', '#block-link-url', '#table-apply', '#table-header']) {
    assert.ok(bindings.includes(control), 'missing inspector event binding: ' + control);
  }
  assert.ok(source.includes('function bindLayoutControls(el)'), 'size and alignment settings must remain wired');
  assert.ok(source.includes('function resizeTable(') && source.includes('function setTableHeader('), 'table operations must remain implemented');
});

test('article settings sidebar keeps category, genre, thumbnail, excerpt, slug and delete controls available', () => {
  const start = source.indexOf('function postSettings(a){');
  const end = source.indexOf('function updatePublishSummary', start);
  const settings = source.slice(start, end);
  for (const token of ['data-settings-section="taxonomy"', 'data-settings-section="genres"', 'data-settings-section="thumbnail"', 'data-settings-section="excerpt"', 'data-settings-section="slug"', 'id="area"', 'id="genre-options"', 'id="thumbnail"', 'id="description"', 'id="slug-side"']) {
    assert.ok(settings.includes(token), 'article settings must retain ' + token);
  }
  assert.ok(settings.includes('id="delete"'), 'existing posts retain the delete action');
});

test('right sidebar content has a bounded viewport and independent vertical scrolling', () => {
  const css = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8');
  assert.match(css, /\.editor-workspace\{[^}]*height:calc\(100vh - 150px\)/);
  assert.match(css, /\.settings-sidebar #sidebar-content\{[^}]*max-height:calc\(100vh - 210px\)/);
  assert.match(css, /\.settings-sidebar #sidebar-content\{[^}]*overflow-y:auto/);
});

test('right sidebar tabs remain sticky and visible while the settings sidebar is open', () => {
  const css = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8');
  assert.match(css, /\.sidebar-tabs\{[^}]*position:sticky/);
  assert.match(css, /\.sidebar-tabs\{[^}]*top:0/);
  assert.match(css, /\.settings-sidebar\{[^}]*display:flex/);
});

test('right sidebar always exposes all three tabs and scrolls only the selected panel', () => {
  const css = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8');
  assert.match(css, /\.editing-post \.settings-sidebar\s*\{[\s\S]*?display:flex!important/);
  assert.match(css, /\.editing-post \.settings-sidebar > \.sidebar-tabs\s*\{[\s\S]*?grid-template-columns:repeat\(3,minmax\(0,1fr\)\)!important/);
  assert.match(css, /\.editing-post \.settings-sidebar > #sidebar-content\s*\{[\s\S]*?overflow-y:auto!important/);
  for (const tab of ['data-tab="publish"', 'data-tab="post"', 'data-tab="block"']) {
    assert.ok(source.includes(tab), 'missing right-sidebar destination ' + tab);
  }
});

test('right sidebar visibly labels category and publication settings as separate tabs', () => {
  const tabStart = source.indexOf('<div class="sidebar-tabs">');
  const tabEnd = source.indexOf('</div><div id="sidebar-content">', tabStart);
  assert.ok(tabStart >= 0 && tabEnd > tabStart, 'right sidebar tab bar must exist');
  const tabs = source.slice(tabStart, tabEnd);
  assert.match(tabs, /data-tab="post"[^>]*>カテゴリー</);
  assert.match(tabs, /data-tab="publish"[^>]*>公開設定</);
  assert.match(tabs, /data-tab="block"[^>]*>ブロック</);
  assert.match(source, /const opening=S\.sidebar==='hidden'[\s\S]*?S\.sidebar=opening\?'post':'hidden'/, 'opening the settings drawer must show category settings first');
});

test('editor loads fresh sidebar assets and preserves the tabbed drawer on mobile', () => {
  const html = fs.readFileSync(path.join(root, 'editor/index.html'), 'utf8');
  assert.ok(/href="\.\.\/src\/style\.css\?v=20261229-[^"]+"/.test(html), 'stylesheet must use the fixed-drawer cache key');
  assert.ok(/src="\.\.\/src\/main\.js\?v=20261229-[^"]+"/.test(html), 'JavaScript must refresh so sidebar panels render');
  const css = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8');
  const mobile = css.slice(css.lastIndexOf('@media (max-width: 760px)'));
  assert.ok(mobile.includes('.editing-post .editor-workspace:not(.right-settings-hidden) > .settings-sidebar { display: flex !important; flex-direction: column !important;'));
  assert.ok(mobile.includes('grid-template-columns: repeat(3, minmax(0, 1fr))'));
});


test('right settings drawer is fixed beside the full-width editor and exposes both tabs', () => {
  const html = fs.readFileSync(path.join(root, 'editor/index.html'), 'utf8');
  assert.ok(/20261229-[^"']+/.test(html), 'editor must load the new drawer stylesheet');
  const css = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8');
  const marker = '/* Definitive editor settings drawer:';
  const finalRules = css.slice(css.lastIndexOf(marker));
  assert.match(finalRules, /\.editor-workspace:not\(\.right-settings-hidden\) > \.settings-sidebar\s*\{[\s\S]*?position:fixed!important/);
  assert.match(finalRules, /right:0!important/);
  assert.match(finalRules, /display:flex!important/);
  assert.match(finalRules, /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)!important/);
  assert.match(finalRules, /#sidebar-content\s*\{[\s\S]*?overflow-y:auto!important/);
});


test('right settings drawer gives its selected panel a definite visible area below the tabs', () => {
  const css = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8');
  assert.match(css, /\.editing-post \.settings-sidebar > #sidebar-content\s*\{[\s\S]*?position:absolute!important;[\s\S]*?top:48px!important;[\s\S]*?bottom:0!important;[\s\S]*?overflow-y:auto!important;/);
  assert.ok(source.includes("S.sidebar==='publish'?publishSettings(a):S.sidebar==='post'?postSettings(a):blockSettings()"), 'each selected tab must render its own panel content');
  assert.match(source, /function postSettings\(a\)\{[\s\S]*?data-settings-section="taxonomy"[\s\S]*?data-settings-section="genres"[\s\S]*?data-settings-section="thumbnail"[\s\S]*?data-settings-section="excerpt"[\s\S]*?data-settings-section="slug"/);
  assert.match(source, /function publishSettings\(a\)\{[\s\S]*?id="slug-side"[\s\S]*?id="publish-now"/);
  assert.match(source, /function blockSettings\(el=null\)\{[\s\S]*?ブロック設定[\s\S]*?本文内のブロックをクリック/);
});


test('settings button is rendered and its click state is reflected when selecting a block', () => {
  assert.match(source, /id="settings-toggle"[^>]*>⚙ 設定<\/button>/);
  assert.match(source, /function bindSettingsToggle\(\)/);
  assert.match(source, /bindSettingsToggle\(\);/);
  assert.match(source, /\$\('#settings-toggle'\)\?\.setAttribute\('aria-expanded','true'\)/);
  assert.doesNotMatch(source, /settings-toggle-floating/);
});

test('settings control stays in the original toolbar and the drawer does not cover its click area', () => {
  assert.match(source, /id="settings-toggle"[^>]*>⚙ 設定<\/button>/);
  assert.match(source, /function bindSettingsToggle\(\)[\s\S]*?button\.onclick=e=>\{[\s\S]*?S\.sidebar=opening\?'post':'hidden';[\s\S]*?renderEditor\(\);/);
  assert.match(source, /bindSettingsToggle\(\);/);
  const css = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8');
  assert.match(css, /\.editing-post \.editor-topbar\s*\{[\s\S]*?top:58px!important;[\s\S]*?z-index:1000!important;/);
  assert.match(css, /\.editing-post \.editor-workspace:not\(\.right-settings-hidden\) > \.settings-sidebar\s*\{[\s\S]*?top:112px!important;/);
  assert.doesNotMatch(source, /settings-toggle-floating/);
});


test('settings drawer has one bounded flex layout and stretches on desktop and mobile', () => {
  const css = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8');
  const canonical = css.slice(css.lastIndexOf('/* Single source of truth for the editor settings drawer.'));
  assert.match(canonical, /align-self:stretch/);
  assert.match(canonical, /top:112px/);
  assert.match(canonical, /bottom:0/);
  assert.match(canonical, /display:flex/);
  assert.match(canonical, /flex:1 1 auto/);
  assert.match(canonical, /overflow-y:auto/);
  assert.doesNotMatch(canonical, /position:absolute/);
});

test('settings toggle and tab changes update only the sidebar and synchronize the live form first', () => {
  assert.match(source, /function syncArticleFromEditor\(\)[\\s\\S]*?S\.article=\{\.\.\.S\.article,\.\.\.readForm\(\)\}/);
  assert.match(source, /function bindSettingsToggle\(\)[\\s\\S]*?syncArticleFromEditor\(\)[\\s\\S]*?classList\.toggle\('right-settings-hidden'/);
  assert.match(source, /function setSidebarTab\(tab\)[\\s\\S]*?renderSidebarPanel\(\)/);
  assert.match(source, /b\.onclick=\(\)=>setSidebarTab\(b\.dataset\.tab\)/);
  assert.doesNotMatch(source.slice(source.indexOf('function bindSettingsToggle'), source.indexOf('function renderEditor')), /renderEditor\(\)/);
});

test('deleted article slugs are isolated between production and develop editors', () => {
  assert.match(source, /DELETED_SLUGS_KEY='km_deleted_slugs:'\+CONTENT_BRANCH/);
  assert.match(source, /localStorage\.getItem\(DELETED_SLUGS_KEY\)/);
  assert.match(source, /localStorage\.setItem\(DELETED_SLUGS_KEY/);
  assert.doesNotMatch(source, /localStorage\.(?:getItem|setItem)\('km_deleted_slugs'/);
});
