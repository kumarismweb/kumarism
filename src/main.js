import { marked } from 'https://esm.sh/marked@15.0.12';
import DOMPurify from 'https://esm.sh/dompurify@3.2.6';

const $=s=>document.querySelector(s), app=$('#app');
const REPO='kumarismweb/kumarism-claud', FOLDER='src/content/posts';
const S={token:sessionStorage.getItem('km_github_token')||'',login:'',files:[],article:null,sidebar:'post',preview:false,dirty:false,baseline:null};
const AREA_OPTIONS=['熊本県内全域','熊本地域','荒尾・玉名地域','山鹿・鹿本地域','菊池地域','阿蘇地域','宇城地域','上益城地域','八代地域','水俣・芦北地域','人吉・球磨地域','天草地域','熊本市中央区','熊本市東区','熊本市西区','熊本市南区','熊本市北区','荒尾市','玉名市','玉東町','南関町','長洲町','和水町','山鹿市','菊池市','合志市','大津町','菊陽町','阿蘇市','南阿蘇村','高森町','西原村','小国町','南小国町','産山村','宇土市','宇城市','美里町','益城町','御船町','嘉島町','甲佐町','山都町','八代市','氷川町','水俣市','芦北町','津奈木町','人吉市','錦町','多良木町','湯前町','水上村','相良村','五木村','山江村','球磨村','あさぎり町','天草市','上天草市','苓北町'];
const GENRES=['食べる','観光','宿泊','体験','イベント','文化・歴史','自然','買い物'];
const localDateTimeNow=()=>{const d=new Date();d.setMinutes(0,0,0);d.setHours(d.getHours()+1);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16);};
const dateTimeInput=value=>{if(!value)return localDateTimeNow();if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value+'T00:00';const d=new Date(value);if(!Number.isFinite(d.getTime()))return String(value).slice(0,13)+':00';if(d.getMinutes()||d.getSeconds()||d.getMilliseconds())d.setHours(d.getHours()+1);d.setMinutes(0,0,0);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16);};
const storedDateTime=value=>{if(!value)return '';if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value+'T00:00:00+09:00';if(/[zZ]|[+-]\d{2}:\d{2}$/.test(value))return value;return value+':00+09:00';};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api=async(path,opt={})=>{const r=await fetch('https://api.github.com'+path,{...opt,headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',Authorization:'Bearer '+S.token,...(opt.headers||{})}});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.message||'GitHub API '+r.status);return d;};
const pathFor=slug=>'/repos/'+REPO+'/contents/'+FOLDER+'/'+encodeURIComponent(slug)+'.md';
const decode=b64=>new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g,'')),c=>c.charCodeAt(0)));
const encode=s=>btoa(String.fromCharCode(...new TextEncoder().encode(s)));
function parse(md){const m=md.match(/^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/),f=m?m[1]:'',content=m?m[2]:md;const get=k=>{const x=f.match(new RegExp('^'+k+':\\s*(.*)$','m'));if(!x)return '';try{return JSON.parse(x[1]);}catch{return x[1].replace(/^['"]|['"]$/g,'');}};return{title:get('title'),slug:get('slug'),description:get('description'),area:get('area')||get('category')||'熊本県内全域',genres:get('genres')||[],keywords:get('keywords')||[],publishedAt:get('publishedAt'),thumbnail:get('thumbnail'),draft:get('draft')===true||get('draft')==='true',content};}
function frontmatter(a){return '---\ntitle: '+JSON.stringify(a.title)+'\nslug: '+JSON.stringify(a.slug)+'\ndescription: '+JSON.stringify(a.description||'')+'\narea: '+JSON.stringify(a.area||a.category||'熊本県内全域')+'\ngenres: '+JSON.stringify(a.genres||[])+'\nkeywords: '+JSON.stringify(a.keywords||[])+'\npublishedAt: '+JSON.stringify(storedDateTime(a.publishedAt||localDateTimeNow()))+'\nauthor: Kumarism編集部\nthumbnail: '+JSON.stringify(a.thumbnail||'')+'\ndraft: '+(a.draft?'true':'false')+'\n---\n\n'+(a.content||'')+'\n';}
function shell(body){app.innerHTML='<header><a class="brand" href="./"><i>K</i> Kumarism <b>編集室</b></a><span id="who"></span><button id="logout" class="btn" hidden>ログアウト</button></header><main>'+body+'</main><footer>GitHubで記事を管理する編集室</footer>';$('#logout').onclick=logout;}
function login(error=''){shell('<section class="login"><div><small>GITHUB CONTENT STUDIO</small><h1>記事を書く。<br><em>GitHubで公開する。</em></h1><p>GitHubのアクセストークンで接続し、記事を直接リポジトリに保存します。</p></div><div class="card"><h2>GitHubに接続</h2><label>Fine-grained Personal Access Token<input id="token" type="password" autocomplete="off" placeholder="github_pat_..." /></label><button id="connect" class="btn primary">GitHubに接続 →</button><p class="muted">トークンはこのタブの sessionStorage にのみ保存されます。GitHub以外には送信しません。</p><p class="muted">必要な権限：対象リポジトリ <b>kumarismweb/kumarism-claud</b> の Contents: Read and write（Metadata: Read-only は自動付与）。</p><p class="muted">GitHubの Settings → Developer settings → Personal access tokens → Fine-grained tokens から作成してください。</p><p class="muted">トークン作成ページ：<a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHubで作成</a></p>'+(error?'<div class="error">'+esc(error)+'</div>':'')+'</div></section>');$('#connect').onclick=connect;$('#token').addEventListener('keydown',e=>{if(e.key==='Enter')connect();});}
async function connect(){const t=$('#token').value.trim();if(!t)return alert('GitHubトークンを入力してください');S.token=t;$('#connect').disabled=true;$('#connect').textContent='接続確認中…';try{const u=await api('/user');await api('/repos/'+REPO+'/contents/'+FOLDER);S.login=u.login;sessionStorage.setItem('km_github_token',t);await dashboard();}catch(e){S.token='';sessionStorage.removeItem('km_github_token');login('接続できません：'+e.message+'。トークンの対象リポジトリと Contents: Read and write 権限を確認してください。');}}
async function dashboard(){try{const u=await api('/user');S.login=u.login;shell('<div class="layout"><aside class="workspace"><p>ワークスペース</p><button id="posts" class="nav active">▤ 投稿一覧</button><button id="settings" class="nav">⚙ 接続設定</button><hr><small>リポジトリ</small><p class="repo">'+REPO+'</p></aside><section class="area"><div class="head"><h1 id="heading">投稿一覧</h1><button id="new" class="btn primary">＋ 新規投稿</button></div><div id="body" class="card">読み込み中…</div></section></div>');$('#who').textContent='@'+u.login;$('#logout').hidden=false;$('#posts').onclick=()=>{if(confirmIfDirty())listPosts();};$('#new').onclick=()=>{if(confirmIfDirty())edit({title:'',content:'',slug:'',area:'熊本県内全域',genres:[],keywords:[],publishedAt:localDateTimeNow(),draft:true});};$('#settings').onclick=()=>{if(confirmIfDirty())settings();};await listPosts();}catch(e){S.token='';sessionStorage.removeItem('km_github_token');login('接続が切れました。再度GitHubトークンを入力してください。');}}
async function listPosts(){
 $('#heading').textContent='投稿一覧';$('#new').hidden=false;$('#body').textContent='GitHubから読み込み中…';
 try{
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),15000);
  let r;
  try{r=await fetch('/kumarism/editor-posts.json?build=20261204-1',{cache:'no-store',signal:controller.signal});}
  catch(e){if(e.name==='AbortError')throw Error('投稿一覧の取得が15秒でタイムアウトしました。ページを再読み込みしてください。');throw e;}
  finally{clearTimeout(timeout);}
  if(!r.ok)throw Error('投稿一覧データを取得できません（HTTP '+r.status+'）');
  const files=await r.json();
  if(!Array.isArray(files))throw Error('投稿一覧データの形式が正しくありません');
  const deletedSlugs=JSON.parse(localStorage.getItem('km_deleted_slugs')||'[]');
  S.files=files.filter(f=>!deletedSlugs.includes(f.slug)).map(f=>({...f,sha:null}));
  S.files.sort((a,b)=>(b.publishedAt||'').localeCompare(a.publishedAt||''));
  $('#body').innerHTML='<div class="post-list-tools"><input id="list-search" type="search" placeholder="タイトル・スラッグ・エリアで検索"><select id="list-status"><option value="">すべての状態</option><option value="draft">下書き</option><option value="published">公開</option><option value="scheduled">予約公開</option></select></div><div id="post-table-wrap"></div>';
  const draw=()=>{const q=$('#list-search').value.trim().toLowerCase(),state=$('#list-status').value;const visible=S.files.filter(f=>{const status=f.draft?'draft':(new Date(storedDateTime(f.publishedAt)).getTime()>Date.now()?'scheduled':'published');return (!state||state===status)&&(!q||[f.title,f.slug,f.area,f.category].join(' ').toLowerCase().includes(q));});$('#post-table-wrap').innerHTML=visible.length?'<table><thead><tr><th>記事</th><th>エリア</th><th>状態</th><th>公開日時</th><th></th></tr></thead><tbody>'+visible.map(f=>{const status=f.draft?'draft':(new Date(storedDateTime(f.publishedAt)).getTime()>Date.now()?'scheduled':'published');const label=status==='draft'?'下書き':status==='scheduled'?'予約公開':'公開';return '<tr><td>'+esc(f.title||f.slug)+'<small>'+esc(f.slug)+'</small></td><td>'+esc(f.area||f.category||'熊本県内全域')+'</td><td><span class="status '+(status==='draft'?'is-draft':status==='scheduled'?'is-scheduled':'is-published')+'">'+label+'</span></td><td>'+esc(f.publishedAt||'—')+'</td><td><button class="btn small" data-slug="'+esc(f.slug)+'">編集</button></td></tr>';}).join('')+'</tbody></table>':'<p class="empty-state">条件に一致する記事がありません。</p>';$('#post-table-wrap').querySelectorAll('[data-slug]').forEach(b=>b.onclick=()=>openFile(b.dataset.slug));};
  $('#list-search').oninput=draw;$('#list-status').onchange=draw;draw();
 }catch(e){$('#body').innerHTML='<div class="error">記事一覧の取得に失敗しました：'+esc(e.message)+'</div>';}
}
async function openFile(slug){if(!confirmIfDirty())return;try{const d=await api(pathFor(slug));edit({...parse(decode(d.content)),slug,sha:d.sha});}catch(e){alert('記事を開けません：'+e.message);}}
function edit(a){S.article={area:'熊本県内全域',genres:[],keywords:[],...a,area:a.area||a.category||'熊本県内全域'};S.sidebar='post';S.preview=false;S.baseline=null;S.dirty=false;$('#heading').textContent=a.slug?'投稿を編集':'新規投稿';$('#new').hidden=true;$('#body').className='editor-shell';renderEditor();}
function renderEditor(){
 const a=S.article;
 $('#body').innerHTML='<div class="editor-topbar"><button id="back" class="icon-btn" title="投稿一覧へ戻る">←</button><span class="editor-docname">'+(a.slug?'投稿を編集':'新規投稿')+'</span><span id="save-state" class="save-state">未保存の変更</span><div class="top-actions"><button id="preview" class="btn">プレビュー</button><button id="save" class="btn">下書き保存</button><button id="publish" class="btn primary">'+(a.draft?'公開':'更新')+'</button><button id="settings-toggle" class="icon-btn" title="設定">⚙</button></div></div>'+
 '<div class="editor-workspace"><aside class="block-library"><div class="library-heading"><strong>ブロック</strong><span>クリックすると本文のカーソル位置に挿入</span></div><div class="library-group"><h4>テキスト</h4><button data-widget="h2">H2 見出し</button><button data-widget="h3">H3 小見出し</button><button data-widget="paragraph">¶ 段落</button><button data-widget="ul">☷ 箇条書き</button><button data-widget="quote">❝ 引用</button><button data-widget="hr">― 区切り線</button></div><div class="library-group"><h4>構造・メディア</h4><button data-widget="table">▦ 表</button><button data-widget="toc">☷ 目次</button><button data-widget="image">▧ 画像</button><button data-widget="media">▧ メディアライブラリ</button><button data-widget="map">⌖ Googleマップ</button><button data-widget="columns">▥ 2カラム</button></div><div class="library-group"><h4>SANGO風パーツ</h4><button data-widget="callout">▤ ボックス</button><button data-widget="infobox">▣ 情報ボックス</button><button data-widget="tip">✓ ポイント</button><button data-widget="warning">⚠ 注意書き</button><button data-widget="button">▣ ボタン</button><button data-widget="balloon">● 吹き出し</button><button data-widget="faq">？ FAQ</button><button data-widget="linkcard">↗ リンクカード</button></div><div class="library-footnote">挿入したパーツは本文上で直接編集できます。選択すると右側に設定が表示されます。</div></aside><section class="writing-area"><div class="writing-inner"><input id="title" class="post-title" value="'+esc(a.title)+'" placeholder="タイトルを追加" aria-label="タイトル"><div class="block-toolbar" aria-label="ブロックツールバー"><button data-insert="h2" title="見出し2">H2</button><button data-insert="h3" title="見出し3">H3</button><i></i><button data-insert="bold" title="太字"><b>B</b></button><button data-insert="italic" title="斜体"><i>I</i></button><button data-insert="quote" title="引用">❝</button><button data-insert="ul" title="リスト">☷</button><button data-insert="link" title="リンク">🔗</button><button data-insert="image" title="PCから画像を選んで本文に挿入">画像を追加</button><button data-insert="hr" title="区切り">—</button></div><div class="content-label">本文 <span>ブロックを直接編集できます</span></div><div id="visual-editor" class="content-editor visual-editor" contenteditable="true" role="textbox" aria-multiline="true" data-placeholder="ここに文章を入力してください">'+DOMPurify.sanitize(marked.parse(a.content||''))+'</div><div class="editor-hint">文章をクリックしてそのまま編集できます。画像は「画像」ボタンからPC内のファイルを選ぶだけで挿入できます。</div><input id="body-image-file" type="file" accept="image/jpeg,image/png,image/gif,image/webp" hidden></div></section>'+
 '<aside class="settings-sidebar '+(S.sidebar==='hidden'?'sidebar-hidden':'')+'"><div class="sidebar-tabs"><button data-tab="post" class="'+(S.sidebar==='post'?'selected':'')+'">投稿</button><button data-tab="block" class="'+(S.sidebar==='block'?'selected':'')+'">ブロック</button></div><div id="sidebar-content">'+(S.sidebar==='post'?postSettings(a):blockSettings())+'</div></aside></div>'+
 '<div class="editor-bottom"><span>単語数：<b id="word-count">0</b></span><span>文字数：<b id="char-count">0</b></span><span>GitHub保存先：'+FOLDER+'</span></div>';
 $('#back').onclick=()=>{if(confirmIfDirty())listPosts();};
 $('#preview').onclick=preview;
 $('#save').onclick=()=>save(readForm());
 $('#publish').onclick=()=>{const a=readForm();a.draft=false;save(a);};
 $('#settings-toggle').onclick=()=>{S.sidebar=S.sidebar==='hidden'?'post':'hidden';renderEditor();};
 $('#body').querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{S.sidebar=b.dataset.tab;renderEditor();});
 $('#body').querySelectorAll('[data-insert]').forEach(b=>{b.addEventListener('mousedown',e=>e.preventDefault());b.onclick=()=>insertBlock(b.dataset.insert);});
 $('#body').querySelectorAll('[data-widget]').forEach(b=>{b.addEventListener('mousedown',e=>e.preventDefault());b.onclick=()=>insertWidget(b.dataset.widget);});
 $('#body-image-file').onchange=async e=>{const file=e.target.files?.[0];if(!file){cancelPendingImage();return;}try{setUploadStatus('画像をアップロードしています…');const url=await uploadImage(file);completePendingImage(url);setUploadStatus('画像を本文に挿入しました');}catch(err){cancelPendingImage();alert('画像のアップロードに失敗しました：'+err.message);setUploadStatus('');}finally{e.target.value='';}};
 $('#body-image-file').addEventListener('cancel',cancelPendingImage);
 $('#thumbnail-file')?.addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;try{setUploadStatus('アイキャッチ画像をアップロードしています…');const url=await uploadImage(f);$('#thumbnail').value=url.replace(/^\/+/, '');$('#thumbnail').dispatchEvent(new Event('input',{bubbles:true}));renderSidebarThumbnail(url);setUploadStatus('アイキャッチ画像を設定しました');}catch(err){alert('画像のアップロードに失敗しました：'+err.message);setUploadStatus('');}finally{e.target.value='';}});
 ['title','slug-side'].forEach(id=>$('#'+id)?.addEventListener('input',markChanged));
 const editor=$('#visual-editor');editor.addEventListener('keyup',captureEditorRange);editor.addEventListener('mouseup',captureEditorRange);editor.addEventListener('input',()=>{captureEditorRange();refreshEditorToc(editor);markChanged();updateCounts();});editor.addEventListener('click',e=>{const block=e.target.closest('table,.article-toc,.article-callout,.article-info-box,.article-map,.article-button-wrap,.article-balloon,.article-linkcard,.article-faq,.article-columns,blockquote,figure,img,hr');if(block&&editor.contains(block))showBlockInspector(block);});editor.addEventListener('keyup',e=>{if(e.key==='Escape')showBlockInspector(null);});refreshEditorToc(editor);updateCounts();if(S.baseline===null)S.baseline=currentSnapshot();markChanged();
 if($('#draft-toggle'))$('#draft-toggle').onchange=e=>{S.article.draft=e.target.checked;markChanged();};
 if($('#date'))$('#date').onchange=e=>{S.article.publishedAt=e.target.value;markChanged();};
 if($('#area'))$('#area').onchange=e=>{S.article.area=e.target.value;markChanged();};
  $('#genre-options')?.querySelectorAll('input[name=genre]').forEach(el=>el.onchange=()=>{S.article.genres=[...$('#genre-options').querySelectorAll('input[name=genre]:checked')].map(x=>x.value);markChanged();});
 if($('#description'))$('#description').oninput=e=>{S.article.description=e.target.value;markChanged();};
 if($('#thumbnail'))$('#thumbnail').oninput=e=>{S.article.thumbnail=e.target.value;markChanged();};
  if($('#open-media'))$('#open-media').onclick=()=>openMediaPicker('thumbnail');
 if($('#choose-thumbnail'))$('#choose-thumbnail').onclick=()=>$('#thumbnail-file').click();
 if($('#delete'))$('#delete').onclick=remove;
}
function postSettings(a){const area=a.area||a.category||'熊本県内全域';const areas=[...new Set([area,...AREA_OPTIONS])];const selected=new Set(a.genres||[]);const status=a.draft?'下書き':(new Date(storedDateTime(a.publishedAt)).getTime()>Date.now()?'予約公開':'公開');return '<div class="panel"><h3>公開</h3><div class="publish-summary"><span class="status '+(a.draft?'is-draft':status==='予約公開'?'is-scheduled':'is-published')+'">'+status+'</span><p>'+(a.draft?'この記事は公開されていません。':status==='予約公開'?'指定日時以降に自動公開されます。':'この記事は公開状態です。')+'</p></div><label class="setting-check"><input id="draft-toggle" type="checkbox" '+(a.draft?'checked':'')+'> 下書きとして保存</label><label>公開日時<input id="date" type="datetime-local" step="3600" value="'+esc(dateTimeInput(a.publishedAt))+'"></label><p class="setting-note">公開にするとGitHubへ保存され、サイトの再ビルド後に反映されます。未来の日時を指定すると予約公開になります。</p></div><div class="panel"><h3>エリア</h3><label>掲載エリア<select id="area">'+areas.map(x=>'<option value="'+esc(x)+'" '+(x===area?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select></label><p class="setting-note">カテゴリーは記事の掲載地域として使用します。</p></div><div class="panel"><h3>ジャンル</h3><div id="genre-options" class="genre-options">'+GENRES.map(x=>'<label class="genre-option"><input type="checkbox" name="genre" value="'+esc(x)+'" '+(selected.has(x)?'checked':'')+'>'+esc(x)+'</label>').join('')+'</div><p class="setting-note">複数選択できます。</p></div><div class="panel"><h3>アイキャッチ画像</h3><label>画像URL<input id="thumbnail" value="'+esc(a.thumbnail||'')+'" placeholder="画像をアップロードするかURLを入力"></label><button type="button" id="choose-thumbnail" class="btn small">PCから画像を選択</button> <button type="button" id="open-media" class="btn small">メディアライブラリ</button><input id="thumbnail-file" type="file" accept="image/jpeg,image/png,image/gif,image/webp" hidden>'+(a.thumbnail?'<img class="thumbnail-preview" src="'+esc(a.thumbnail.startsWith('http')?a.thumbnail:siteImageUrl(a.thumbnail))+'" alt="アイキャッチ画像プレビュー" onerror="this.style.display=\'none\'">':'<div id="thumbnail-preview"></div>')+'</div><div class="panel"><h3>抜粋</h3><label>記事の説明<textarea id="description" rows="4" placeholder="記事一覧などに表示する説明">'+esc(a.description||'')+'</textarea></label></div><div class="panel"><h3>URLスラッグ</h3><code>/articles/</code><input id="slug-side" value="'+esc(a.slug)+'" ></div>'+(a.slug?'<div class="panel danger-panel"><button id="delete" class="btn danger">この記事を削除</button></div>':'');}
function blockSettings(el=null){
  if(!el)return '<div class="panel"><h3>ブロック設定</h3><p class="setting-note">本文内のブロックをクリックすると、種類に応じた設定を変更できます。文章は本文上で直接編集できます。</p><p class="setting-note">選択したブロックは移動・削除もできます。</p></div>';
  const info=el.closest('.article-info-box');
  if(info){const rows=[...info.querySelectorAll('dl > div')];return '<div class="panel"><h3>情報ボックス</h3><label>見出し<input id="info-title" value="'+esc(info.querySelector('.article-info-box__title')?.textContent||'施設情報')+'"></label><p class="setting-note">項目は自由に追加・削除できます。項目名と内容はここから編集できます。</p>'+rows.map((row,i)=>'<div class="info-row-setting"><label>項目名<input data-info-label="'+i+'" value="'+esc(row.querySelector('dt')?.textContent||'')+'"></label><label>内容<textarea data-info-value="'+i+'" rows="2">'+esc(row.querySelector('dd')?.textContent||'')+'</textarea></label><button type="button" class="btn small danger" data-info-remove="'+i+'">項目を削除</button></div>').join('')+'<button type="button" id="info-add-row" class="btn small">＋ 項目を追加</button><button id="block-remove" class="btn small danger">ボックスを削除</button></div>';}
  const map=el.closest('.article-map');
  if(map)return '<div class="panel"><h3>Googleマップ</h3><label>Googleマップの共有リンク<input id="map-url" value="'+esc(map.dataset.mapUrl||map.parentElement.querySelector('.article-map-link')?.href||'')+'" placeholder="Googleマップの共有リンクを貼り付け"></label><button type="button" id="map-apply" class="btn small">地図を更新</button><p class="setting-note">Googleマップの「共有」からコピーしたリンクを貼り付けてください。場所を特定できる長いURLを推奨します。</p><button id="block-remove" class="btn small danger">地図を削除</button></div>';
  const table=el.matches('table')?el:el.closest('table');
  if(table)return '<div class="panel"><h3>表の設定</h3><label>行数（見出し行を含む）<input id="table-rows" type="number" min="1" max="30" value="'+table.querySelectorAll('tr').length+'"></label><label>列数<input id="table-cols" type="number" min="1" max="12" value="'+(table.querySelector('tr')?.children.length||1)+'"></label><label class="setting-check"><input id="table-header" type="checkbox" '+(table.querySelector('thead')?'checked':'')+'> 先頭行に色を付ける</label><p class="setting-note">列幅はセル内の文字量に合わせて自動調整されます。</p><button id="table-apply" class="btn small">行数・列数を適用</button><button id="block-remove" class="btn small danger">表を削除</button></div>';
  if(el.closest('.article-callout')){const box=el.closest('.article-callout');return '<div class="panel"><h3>ボックス設定</h3><label>デザイン<select id="callout-style"><option value="normal" '+(!box.classList.contains('article-callout--tip')&&!box.classList.contains('article-callout--warning')?'selected':'')+'>通常</option><option value="tip" '+(box.classList.contains('article-callout--tip')?'selected':'')+'>ポイント</option><option value="warning" '+(box.classList.contains('article-callout--warning')?'selected':'')+'>注意</option></select></label><p class="setting-note">見出し・本文はボックス内を直接クリックして編集します。</p><button id="block-remove" class="btn small danger">ボックスを削除</button></div>';}
  const link=el.closest('.article-button-wrap,.article-linkcard')?.querySelector('a');
  if(link)return '<div class="panel"><h3>リンク設定</h3><label>リンク先URL<input id="block-link-url" value="'+esc(link.getAttribute('href')||'')+'"></label><p class="setting-note">ボタンやリンクカードの文字は本文上で直接編集できます。</p><button id="block-remove" class="btn small danger">ブロックを削除</button></div>';
  return '<div class="panel"><h3>ブロック設定</h3><p class="setting-note">'+esc(blockLabel(el))+'を選択中です。文字や内容は本文上で直接編集できます。</p><button id="block-up" class="btn small">↑ 上へ移動</button><button id="block-down" class="btn small">↓ 下へ移動</button><button id="block-remove" class="btn small danger">ブロックを削除</button></div>';
}
function blockLabel(el){return el.matches('.article-toc')?'目次':el.matches('.article-info-box')?'情報ボックス':el.matches('.article-map')?'Googleマップ':el.matches('img,figure')?'画像':el.matches('.article-balloon')?'吹き出し':el.matches('.article-faq')?'FAQ':el.matches('.article-columns')?'2カラム':el.matches('blockquote')?'引用':el.matches('hr')?'区切り線':'ブロック';}
function showBlockInspector(el){S.selectedBlock=el;S.sidebar='block';const tabs=[...document.querySelectorAll('#body [data-tab]')];tabs.forEach(b=>b.classList.toggle('selected',b.dataset.tab==='block'));const target=$('#sidebar-content');if(target)target.innerHTML=blockSettings(el);bindBlockInspector(el);}
function bindBlockInspector(el){
  if(!el)return;
  const remove=$('#block-remove');if(remove)remove.onclick=()=>{const target=el.closest('table,.article-toc,.article-callout,.article-info-box,.article-map,.article-button-wrap,.article-balloon,.article-linkcard,.article-faq,.article-columns,blockquote,figure,img,hr')||el;target.remove();S.selectedBlock=null;$('#sidebar-content').innerHTML=blockSettings();refreshEditorToc($('#visual-editor'));markChanged();updateCounts();};
  const move=direction=>{const target=el.closest('table,.article-toc,.article-callout,.article-info-box,.article-map,.article-button-wrap,.article-balloon,.article-linkcard,.article-faq,.article-columns,blockquote,figure,img,hr')||el;const sibling=direction<0?target.previousElementSibling:target.nextElementSibling;if(!sibling)return;if(direction<0)target.parentNode.insertBefore(target,sibling);else target.parentNode.insertBefore(sibling,target);markChanged();};
  if($('#block-up'))$('#block-up').onclick=()=>move(-1);if($('#block-down'))$('#block-down').onclick=()=>move(1);
  const info=el.closest('.article-info-box');
  if(info){const title=info.querySelector('.article-info-box__title');if($('#info-title'))$('#info-title').oninput=e=>{title.textContent=e.target.value;markChanged();};
    $('#info-add-row')?.addEventListener('click',()=>{const row=document.createElement('div');const dt=document.createElement('dt'),dd=document.createElement('dd');dt.contentEditable='true';dd.contentEditable='true';dt.textContent='新しい項目';dd.textContent='内容を入力';row.append(dt,dd);info.querySelector('dl').append(row);markChanged();showBlockInspector(info);});
    $('#sidebar-content').querySelectorAll('[data-info-label]').forEach(input=>input.oninput=()=>{const dt=info.querySelectorAll('dl > div')[Number(input.dataset.infoLabel)]?.querySelector('dt');if(dt)dt.textContent=input.value;markChanged();});
    $('#sidebar-content').querySelectorAll('[data-info-value]').forEach(input=>input.oninput=()=>{const dd=info.querySelectorAll('dl > div')[Number(input.dataset.infoValue)]?.querySelector('dd');if(dd)dd.textContent=input.value;markChanged();});
    $('#sidebar-content').querySelectorAll('[data-info-remove]').forEach(button=>button.onclick=()=>{info.querySelectorAll('dl > div')[Number(button.dataset.infoRemove)]?.remove();markChanged();showBlockInspector(info);});return;}
  const map=el.closest('.article-map');if(map){const apply=()=>{applyGoogleMap(map,$('#map-url').value);markChanged();};$('#map-apply')?.addEventListener('click',apply);$('#map-url')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();apply();}});return;}
  if($('#callout-style'))$('#callout-style').onchange=e=>{const box=el.closest('.article-callout');box.classList.remove('article-callout--tip','article-callout--warning');if(e.target.value==='tip')box.classList.add('article-callout--tip');if(e.target.value==='warning')box.classList.add('article-callout--warning');markChanged();};
  if($('#block-link-url'))$('#block-link-url').onchange=e=>{const a=el.closest('.article-button-wrap,.article-linkcard')?.querySelector('a');if(a)a.href=e.target.value;markChanged();};
  if(el.matches('table')||el.closest('table')){const table=el.matches('table')?el:el.closest('table');$('#table-apply').onclick=()=>{resizeTable(table,Number($('#table-rows').value),Number($('#table-cols').value));markChanged();showBlockInspector(table);};$('#table-header').onchange=e=>{setTableHeader(table,e.target.checked);markChanged();};}
}
function resizeTable(table,rows,cols){
 rows=Math.max(1,Math.min(30,Math.floor(rows)||1));cols=Math.max(1,Math.min(12,Math.floor(cols)||1));
 const old=[...table.querySelectorAll('tr')].map(tr=>[...tr.children].map(c=>c.innerHTML));
 const hasHeader=!!table.querySelector('thead');const data=[];
 for(let r=0;r<rows;r++){data[r]=[];for(let c=0;c<cols;c++)data[r][c]=old[r]?.[c]??(hasHeader&&r===0?'見出し':'内容');}
 table.replaceChildren();let start=0;
 if(hasHeader){const head=document.createElement('thead'),tr=document.createElement('tr');for(const value of data[0]){const th=document.createElement('th');th.innerHTML=value;tr.append(th);}head.append(tr);table.append(head);start=1;}
 const body=document.createElement('tbody');for(let r=start;r<rows;r++){const tr=document.createElement('tr');for(const value of data[r]){const td=document.createElement('td');td.innerHTML=value;tr.append(td);}body.append(tr);}if(body.children.length)table.append(body);table.classList.toggle('article-table--no-header',!hasHeader);
}
function setTableHeader(table,on){
 const rows=[...table.querySelectorAll('tr')];if(!rows.length)return;
 const first=rows[0];const cells=[...first.children];
 const head=table.querySelector('thead');const body=table.querySelector('tbody')||table.appendChild(document.createElement('tbody'));
 if(on){const newHead=document.createElement('thead');cells.forEach(cell=>{if(cell.tagName!=='TH'){const th=document.createElement('th');th.innerHTML=cell.innerHTML;cell.replaceWith(th);}});newHead.append(first);table.insertBefore(newHead,table.firstChild);if(head)head.remove();}
 else{cells.forEach(cell=>{if(cell.tagName!=='TD'){const td=document.createElement('td');td.innerHTML=cell.innerHTML;cell.replaceWith(td);}});body.insertBefore(first,body.firstChild);head?.remove();}
 table.classList.toggle('article-table--no-header',!on);
}
function captureEditorRange(){const editor=$('#visual-editor'),sel=window.getSelection();if(editor&&sel?.rangeCount){const r=sel.getRangeAt(0);if(editor.contains(r.commonAncestorContainer))savedEditorRange=r.cloneRange();}}
function insertHtmlAtCursor(html){
 const editor=$('#visual-editor');if(!editor)return;editor.focus();let range=savedEditorRange;
 if(!range||!editor.contains(range.commonAncestorContainer)){range=document.createRange();range.selectNodeContents(editor);range.collapse(false);}
 range.deleteContents();const fragment=range.createContextualFragment(html);const last=fragment.lastChild;range.insertNode(fragment);if(last){range.setStartAfter(last);range.collapse(true);const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);savedEditorRange=range.cloneRange();}
 refreshEditorToc(editor);markChanged();updateCounts();
}
function refreshEditorToc(root){
 if(!root)return;const headings=[...root.querySelectorAll('h2,h3')];const used=new Set();
 headings.forEach(h=>{if(!h.id){const base=(h.textContent||'section').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'')||'section';let id=base,n=2;while(used.has(id)){id=base+'-'+n++;}h.id=id;}used.add(h.id);});
 root.querySelectorAll('[data-auto-toc="true"]').forEach(toc=>{const list=document.createElement('ol');let parent=null;headings.forEach(h=>{const li=document.createElement('li'),a=document.createElement('a');a.href='#'+h.id;a.textContent=h.textContent||'';li.append(a);if(h.tagName==='H3'&&parent){let nested=parent.querySelector(':scope > ol');if(!nested){nested=document.createElement('ol');parent.append(nested);}nested.append(li);}else{list.append(li);if(h.tagName==='H2')parent=li;}});toc.querySelector('ol')?.remove();toc.querySelector('p')?.remove();if(headings.length)toc.append(list);else{const p=document.createElement('p');p.textContent='見出しを追加するとここに目次が表示されます。';toc.append(p);}});}

let savedEditorRange=null;
function siteImageUrl(path){return 'https://kumarismweb.github.io/kumarism/'+String(path).replace(/^\/+/, '');}
function setUploadStatus(message){let el=$('#upload-status');if(!el){el=document.createElement('span');el.id='upload-status';el.className='upload-status';$('.editor-topbar .top-actions')?.prepend(el);}el.textContent=message;}
let pendingImageMarker=null;
function beginPendingImage(){
 const editor=$('#visual-editor');
 if(!editor)return;
 const selection=window.getSelection();
 let range=null;
 if(selection&&selection.rangeCount){
  const candidate=selection.getRangeAt(0);
  if(editor.contains(candidate.commonAncestorContainer)||candidate.commonAncestorContainer===editor)range=candidate.cloneRange();
 }
 if(!range){range=document.createRange();range.selectNodeContents(editor);range.collapse(false);}
 const marker=document.createElement('span');
 marker.className='image-upload-placeholder';
 marker.textContent='画像をアップロード中…';
 marker.setAttribute('contenteditable','false');
 range.deleteContents();
 range.insertNode(marker);
 pendingImageMarker=marker;
 updateCounts();
}
function cancelPendingImage(){
 if(pendingImageMarker?.isConnected){const parent=pendingImageMarker.parentNode;pendingImageMarker.remove();parent?.normalize?.();}
 pendingImageMarker=null;
}
function completePendingImage(url){
 if(!pendingImageMarker?.isConnected)throw Error('画像の挿入位置を保持できませんでした。本文内にカーソルを置き、もう一度お試しください。');
 const img=document.createElement('img');
 img.src=siteImageUrl(url);
 img.alt='';
 img.loading='lazy';
 img.dataset.markdownSrc=url;
 const marker=pendingImageMarker;
 marker.replaceWith(img);
 pendingImageMarker=null;
 markChanged();updateCounts();
}
async function uploadImage(file){
 const mimeByExt={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp'};
 const extFromName=(file.name.split('.').pop()||'').toLowerCase();
 const mime=file.type||mimeByExt[extFromName]||'';
 const extByMime={'image/jpeg':'jpg','image/png':'png','image/gif':'gif','image/webp':'webp'};
 if(!extByMime[mime])throw Error('JPEG・PNG・GIF・WebP形式の画像を選んでください');
 if(file.size===0)throw Error('画像ファイルが空です');
 if(file.size>8*1024*1024)throw Error('画像は8MB以下にしてください');
 const ext=extByMime[mime];
 const safe=(file.name.replace(/\.[^.]+$/,'').normalize('NFKC').replace(/[^A-Za-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,45)||'image');
 const filename=Date.now()+'-'+safe+'.'+ext,path='public/images/uploads/'+filename;
 const bytes=new Uint8Array(await file.arrayBuffer());let binary='';
 for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
 const content=btoa(binary);
 const result=await api('/repos/'+REPO+'/contents/'+path,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:'CMS: upload image '+filename,content})});
 if(!result.commit?.sha)throw Error('GitHubへの画像保存を確認できませんでした');
 return '/images/uploads/'+filename;
}
function renderSidebarThumbnail(url){const panel=$('#thumbnail-preview');if(panel)panel.innerHTML='<img class="thumbnail-preview" src="'+esc(siteImageUrl(url))+'" alt="アイキャッチ画像プレビュー">';else{const old=$('.thumbnail-preview');if(old)old.src=siteImageUrl(url);}}
function currentSnapshot(){if(!$('#visual-editor'))return '';try{return JSON.stringify({title:$('#title')?.value||'',slug:$('#slug-side')?.value||'',area:$('#area')?.value||'',genres:[...($('#genre-options')?.querySelectorAll('input[name=genre]:checked')||[])].map(x=>x.value),date:$('#date')?.value||'',draft:$('#draft-toggle')?.checked??false,description:$('#description')?.value||'',thumbnail:$('#thumbnail')?.value||'',content:htmlToMarkdown($('#visual-editor'))});}catch{return '';}}
function markChanged(){S.dirty=S.baseline!==null&&currentSnapshot()!==S.baseline;const s=$('#save-state');if(s)s.textContent=S.dirty?'未保存の変更':'保存済み';}
function confirmIfDirty(){if(!S.dirty)return true;const ok=confirm('保存されていない変更があります。保存されませんがよいですか？');if(ok){S.dirty=false;S.baseline=null;}return ok;}
window.addEventListener('beforeunload',e=>{if(S.dirty){e.preventDefault();e.returnValue='';}});
function editorText(){return $('#visual-editor')?.innerText||'';}
function updateCounts(){const t=editorText();if($('#word-count'))$('#word-count').textContent=(t.match(/[A-Za-z0-9一-龯ぁ-んァ-ヶ]+/g)||[]).length;if($('#char-count'))$('#char-count').textContent=t.length;}
function insertWidget(type){
 if(type==='image'){insertBlock('image');return;}if(type==='media'){openMediaPicker('body');return;}if(type==='map'){const url=prompt('Googleマップの共有リンクを貼り付けてください','https://www.google.com/maps');if(!url)return;try{insertHtmlAtCursor(makeGoogleMapBlock(url));const editor=$('#visual-editor'),maps=editor.querySelectorAll('.article-map');if(maps.length)showBlockInspector(maps[maps.length-1]);markChanged();}catch(e){alert('Googleマップのリンクを確認してください：'+e.message);}return;}
 const snippets={
  h2:'<h2>見出し</h2><p><br></p>',h3:'<h3>小見出し</h3><p><br></p>',paragraph:'<p>ここに文章を入力してください。</p>',ul:'<ul><li>リスト項目</li><li>リスト項目</li></ul><p><br></p>',
  table:'<table class="article-table" data-widget-block="table"><thead><tr><th>見出し</th><th>見出し</th><th>見出し</th></tr></thead><tbody><tr><td>内容</td><td>内容</td><td>内容</td></tr><tr><td>内容</td><td>内容</td><td>内容</td></tr></tbody></table><p><br></p>',
  toc:'<nav class="article-toc" data-auto-toc="true"><strong>目次</strong><p>見出しを追加するとここに目次が表示されます。</p></nav><p><br></p>',
  callout:'<div class="article-callout" data-widget-block="callout"><strong>ポイント</strong><p>ここに内容を入力してください。</p></div><p><br></p>',
  tip:'<div class="article-callout article-callout--tip" data-widget-block="callout"><strong>ここがポイント</strong><p>補足情報を入力してください。</p></div><p><br></p>',
  warning:'<div class="article-callout article-callout--warning" data-widget-block="callout"><strong>注意</strong><p>注意事項を入力してください。</p></div><p><br></p>',
  button:'<div class="article-button-wrap" data-widget-block="button"><a class="article-button" href="https://">ボタンのテキスト</a></div><p><br></p>',
  balloon:'<div class="article-balloon" data-widget-block="balloon"><div class="article-balloon__icon">K</div><div class="article-balloon__body"><strong>ひとこと</strong><p>吹き出しの文章を入力してください。</p></div></div><p><br></p>',
  linkcard:'<div class="article-linkcard" data-widget-block="linkcard"><a href="https://"><strong>リンク先のタイトル</strong><span>リンク先の説明文を入力</span></a></div><p><br></p>',
  faq:'<div class="article-faq" data-widget-block="faq"><strong class="article-faq__q">Q. 質問を入力してください</strong><p class="article-faq__a">A. 回答を入力してください。</p></div><p><br></p>',
  columns:'<div class="article-columns" data-widget-block="columns"><div><p>左カラムの内容</p></div><div><p>右カラムの内容</p></div></div><p><br></p>',
  quote:'<blockquote><p>引用文を入力してください。</p></blockquote><p><br></p>',hr:'<hr><p><br></p>'
 };
 if(!snippets[type])return;insertHtmlAtCursor(snippets[type]);
 const selector={table:'table',toc:'.article-toc',callout:'.article-callout',tip:'.article-callout',warning:'.article-callout',infobox:'.article-info-box',button:'.article-button-wrap',balloon:'.article-balloon',linkcard:'.article-linkcard',faq:'.article-faq',columns:'.article-columns',quote:'blockquote',hr:'hr'}[type];
 const editor=$('#visual-editor');const blocks=editor.querySelectorAll(selector);if(blocks.length)showBlockInspector(blocks[blocks.length-1]);
}
function insertBlock(type){
 const el=$('#visual-editor');if(!el)return;
 if(type==='image'){beginPendingImage();$('#body-image-file')?.click();return;}
 el.focus();
 if(type==='bold'||type==='italic'){document.execCommand(type==='bold'?'bold':'italic');}
 else if(type==='link'){const url=prompt('リンク先URLを入力してください','https://');if(url){el.focus();document.execCommand('createLink',false,url);}}
 else {const html={h2:'<h2>見出し</h2>',h3:'<h3>小見出し</h3>',quote:'<blockquote><p>引用文を入力</p></blockquote>',ul:'<ul><li>リスト項目</li><li>リスト項目</li></ul>',hr:'<hr><p><br></p>'}[type];if(html)document.execCommand('insertHTML',false,html);}
 markChanged();updateCounts();
}
function htmlToMarkdown(root){
 const inline=n=>{if(n.nodeType===3)return n.nodeValue.replace(/\s+/g,' ');if(n.nodeType!==1)return '';const tag=n.tagName.toLowerCase(),v=[...n.childNodes].map(inline).join('');if(tag==='strong'||tag==='b')return '**'+v+'**';if(tag==='em'||tag==='i')return '*'+v+'*';if(tag==='a')return '['+v+']('+n.getAttribute('href')+')';if(tag==='img'){const src=n.dataset.markdownSrc||n.getAttribute('src')||'';return '!['+(n.getAttribute('alt')||'')+']('+src.replace(/^https:\/\/kumarismweb\.github\.io\/kumarism\//,'/')+')';}if(tag==='br')return '\n';return v;};
 const block=n=>{if(n.nodeType===3)return n.nodeValue.trim();if(n.nodeType!==1)return '';const tag=n.tagName.toLowerCase(),children=[...n.childNodes];if(n.matches?.('.article-callout,.article-info-box,.article-map,.article-button-wrap,.article-balloon,.article-linkcard,.article-faq,.article-columns,.article-toc')||tag==='table')return n.outerHTML;if(tag==='h1'||tag==='h2'||tag==='h3')return '#'.repeat(Number(tag[1]))+' '+children.map(inline).join('').trim();if(tag==='p')return children.map(inline).join('').trim();if(tag==='blockquote')return children.map(block).join('\n').split('\n').map(x=>'> '+x).join('\n');if(tag==='ul'||tag==='ol')return children.filter(x=>x.nodeType===1&&x.tagName==='LI').map((x,i)=>(tag==='ul'?'- ':(i+1)+'. ')+[...x.childNodes].map(inline).join('').trim()).join('\n');if(tag==='img')return inline(n);if(tag==='hr')return '---';return children.map(block).filter(Boolean).join('\n\n');};
 return [...root.childNodes].map(block).filter(Boolean).join('\n\n').replace(/\n{3,}/g,'\n\n').trim();
}
function readForm(){const a=S.article;return{...a,title:$('#title').value.trim(),slug:($('#slug-side')?.value??a.slug).trim().replace(/[^\p{L}\p{N}_-]/gu,'-').replace(/-+/g,'-').replace(/^-|-$/g,'').slice(0,100),publishedAt:$('#date')?.value||a.publishedAt,area:$('#area')?.value||a.area||'熊本県内全域',genres:[...($('#genre-options')?.querySelectorAll('input[name=genre]:checked')||[])].map(x=>x.value),thumbnail:$('#thumbnail')?.value.trim()??a.thumbnail,description:$('#description')?.value.trim()??a.description,draft:$('#draft-toggle')?.checked??a.draft,content:htmlToMarkdown($('#visual-editor'))};}
function preview(){const a=readForm();S.article={...S.article,...a};S.preview=true;$('#heading').textContent='プレビュー';$('#body').className='preview-shell';$('#body').innerHTML='<div class="editor-topbar"><button id="return" class="btn">← 編集に戻る</button><span class="save-state">公開サイトと同じCSSでプレビュー</span><button id="savePreview" class="btn primary">GitHubに保存</button></div><iframe id="preview-frame" title="公開サイトのプレビュー" class="public-preview-frame"></iframe>';const content=DOMPurify.sanitize(marked.parse(a.content),{ADD_TAGS:['iframe'],ADD_ATTR:['src','title','loading','referrerpolicy','allowfullscreen','class','data-map-url','target','rel']});const thumb=a.thumbnail?(a.thumbnail.startsWith('http')?a.thumbnail:siteImageUrl(a.thumbnail)):'';const doc='<!doctype html><html lang="ja"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="https://kumarismweb.github.io/kumarism/"><link rel="stylesheet" href="styles/site.css"><style>body{margin:0}.article-layout{width:min(820px,calc(100% - 32px));display:block;margin:28px auto 60px}.article-panel{padding:clamp(20px,3vw,36px)}.article-content{font-size:16px;line-height:2.05}</style></head><body><main class="article-layout"><article class="article-panel"><header class="article-heading"><span class="page-kicker">'+esc(a.area||'熊本県内全域')+'</span><h1>'+esc(a.title)+'</h1>'+(thumb?'<img class="article-thumbnail" src="'+esc(thumb)+'" alt="'+esc(a.title)+'">':'')+'</header><div class="content article-content">'+content+'</div></article></main></body></html>';$('#preview-frame').srcdoc=doc;$('#return').onclick=()=>{S.preview=false;$('#heading').textContent='投稿を編集';$('#body').className='editor-shell';renderEditor();};$('#savePreview').onclick=()=>save(a);}async function save(a=readForm()){if(!a.title||!a.slug||!a.content)return alert('タイトル・スラッグ・本文を入力してください');try{const path=pathFor(a.slug);let sha;try{sha=(await api(path)).sha;}catch(e){if(!String(e.message).includes('Not Found'))throw e;}const body={message:(sha?'CMS: update ':'CMS: create ')+a.slug,content:encode(frontmatter(a))};if(sha)body.sha=sha;await api(path,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});S.dirty=false;S.baseline=null;const deletedSlugs=JSON.parse(localStorage.getItem('km_deleted_slugs')||'[]').filter(slug=>slug!==a.slug);localStorage.setItem('km_deleted_slugs',JSON.stringify(deletedSlugs));alert(a.draft?'下書きをGitHubに保存しました。':(new Date(storedDateTime(a.publishedAt)).getTime()>Date.now()?'予約公開として保存しました。指定日時以降、最大1時間程度で公開されます。':'公開設定でGitHubに保存しました。サイトのビルド後に反映されます。'));S.article={...a};await listPosts();}catch(e){alert('保存失敗：'+e.message);}}
async function remove(){if(!S.article?.slug||!confirm('この記事をGitHubから削除しますか？'))return;const slug=S.article.slug;try{const p=pathFor(slug),d=await api(p);await api(p,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:'CMS: delete '+slug,sha:d.sha})});const deletedSlugs=JSON.parse(localStorage.getItem('km_deleted_slugs')||'[]');if(!deletedSlugs.includes(slug))deletedSlugs.push(slug);localStorage.setItem('km_deleted_slugs',JSON.stringify(deletedSlugs));alert('削除しました。この記事は一覧から直ちに非表示になります。公開サイトからの削除は自動ビルド後に反映されます。');await listPosts();}catch(e){alert('削除失敗：'+e.message);}}
function settings(){$('#heading').textContent='接続設定';$('#new').hidden=true;$('#body').innerHTML='<h2>GitHub接続</h2><p>接続アカウント：<b>@'+esc(S.login)+'</b></p><p>保存先：<b>'+REPO+'/'+FOLDER+'</b></p><p class="muted">トークンはこのタブを閉じると破棄されます。別のトークンに切り替える場合はログアウトしてください。</p><button id="back" class="btn">投稿一覧へ戻る</button>';$('#back').onclick=listPosts;}

function makeGoogleMapBlock(raw){const url=String(raw||'').trim();let query=url;const u=new URL(url);if(!(u.hostname==='google.com'||u.hostname.endsWith('.google.com')||u.hostname==='maps.app.goo.gl'||u.hostname==='goo.gl'))throw Error('Googleマップの共有リンクを入力してください');query=u.searchParams.get('q')||u.searchParams.get('query')||'';if(!query){const place=u.pathname.match(/\/place\/([^/]+)/);if(place)query=decodeURIComponent(place[1].replace(/\+/g,' '));}if(!query){const coords=u.pathname.match(/@(-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?)/);if(coords)query=coords[1];}if(!query)query=url;const embed='https://www.google.com/maps?q='+encodeURIComponent(query)+'&output=embed';return '<div class="article-map" data-map-url="'+esc(url)+'"><iframe src="'+esc(embed)+'" title="Googleマップ" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe></div><p><a class="article-map-link" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Googleマップで開く ↗</a></p><p><br></p>';}
function applyGoogleMap(block,raw){try{const html=makeGoogleMapBlock(raw),doc=new DOMParser().parseFromString(html,'text/html'),replacement=doc.querySelector('.article-map');block.dataset.mapUrl=replacement.dataset.mapUrl;const frame=replacement.querySelector('iframe');let current=block.querySelector('iframe');if(!current){current=document.createElement('iframe');block.append(current);}current.src=frame.src;current.title='Googleマップ';current.loading='lazy';const link=block.parentElement.querySelector('.article-map-link');if(link)link.href=raw;}catch(e){alert('Googleマップのリンクを確認してください：'+e.message);}}
async function openMediaPicker(mode='thumbnail'){try{const response=await fetch('/kumarism/media-library.json?build=20261204-2',{cache:'no-store'});if(!response.ok)throw Error('メディア一覧を取得できません（HTTP '+response.status+'）');let images=await response.json();if(!Array.isArray(images))throw Error('メディア一覧の形式が正しくありません');const modal=document.createElement('div');modal.className='media-modal';modal.id='media-modal';modal.innerHTML='<div class="media-dialog"><div class="media-dialog-head"><strong>メディアライブラリ</strong><button type="button" class="icon-btn" id="media-close">×</button></div><p class="setting-note">既存のWordPress移行画像とアップロード済み画像を検索・再利用できます。</p><input id="media-search" type="search" placeholder="ファイル名で検索"><div id="media-grid" class="media-grid"></div><div class="media-dialog-foot"><label class="btn small">新しい画像をアップロード<input id="media-upload-file" type="file" accept="image/jpeg,image/png,image/gif,image/webp" hidden></label><span id="media-result-count" class="muted"></span></div></div>';$('#body').append(modal);const grid=$('#media-grid');const draw=()=>{const q=$('#media-search').value.trim().toLowerCase();const found=images.filter(f=>(f.name+' '+f.path).toLowerCase().includes(q));const shown=found.slice(0,100);grid.innerHTML=shown.length?shown.map(f=>'<button type="button" class="media-item" data-media-use="'+esc(f.path)+'"><img loading="lazy" src="'+esc(siteImageUrl(f.path))+'" alt=""><span>'+esc(f.name)+'</span></button>').join(''):'<p>該当する画像がありません。</p>';$('#media-result-count').textContent=found.length+'件中 '+shown.length+'件を表示';grid.querySelectorAll('[data-media-use]').forEach(button=>button.onclick=()=>{const path=button.dataset.mediaUse;if(mode==='thumbnail'){const input=$('#thumbnail');if(input){input.value=path;input.dispatchEvent(new Event('input',{bubbles:true}));renderSidebarThumbnail(path);markChanged();}}else{insertHtmlAtCursor('<img src="'+esc(siteImageUrl(path))+'" data-markdown-src="'+esc(path)+'" alt="">');markChanged();updateCounts();}modal.remove();});};$('#media-close').onclick=()=>modal.remove();$('#media-search').oninput=draw;draw();$('#media-upload-file').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;try{setUploadStatus('画像をアップロードしています…');const path=await uploadImage(file);images.unshift({path,name:path.split('/').pop(),size:file.size});$('#media-search').value=path.split('/').pop();draw();setUploadStatus('画像をアップロードしました');}catch(err){alert('アップロードに失敗しました：'+err.message);}finally{e.target.value='';}};}catch(e){alert('メディアライブラリを読み込めません：'+e.message);}}
function logout(){if(!confirmIfDirty())return;sessionStorage.removeItem('km_github_token');S.token='';S.login='';login();}
if(S.token)dashboard();else login();
