import { marked } from 'https://esm.sh/marked@15.0.12';
import DOMPurify from 'https://esm.sh/dompurify@3.2.6';

const $=s=>document.querySelector(s), app=$('#app');
const IS_DEVELOP_EDITOR=/\/develop\/editor(?:\/|$)/.test(location.pathname);
const CONTENT_BRANCH=IS_DEVELOP_EDITOR?'develop':'main';
const SITE_DATA_BASE=IS_DEVELOP_EDITOR?'/kumarism/develop/':'/kumarism/';
const SITE_REPO='kumarismweb/kumarism';
const REPO='kumarismweb/kumarism-claud', FOLDER=IS_DEVELOP_EDITOR?'src/content/test-posts':'src/content/posts';
const DELETED_SLUGS_KEY='km_deleted_slugs:'+CONTENT_BRANCH;
const S={token:sessionStorage.getItem('km_github_token')||'',login:'',files:[],article:null,sidebar:'hidden',leftSidebar:false,taxonomies:{categories:[],genres:[]},taxonomySha:null,preview:false,dirty:false,baseline:null,editorLock:null,editorLockLost:false,editorLockTimer:null,lockListTimer:null,lockStatuses:{},lockStatusReady:false,backupKey:null,backupTimer:null,deployStatusTimer:null,conflictRecovery:false};
const AREA_OPTIONS=['熊本県内全域','熊本地域','荒尾・玉名地域','山鹿・鹿本地域','菊池地域','阿蘇地域','宇城地域','上益城地域','八代地域','水俣・芦北地域','人吉・球磨地域','天草地域','熊本市エリア','玉名・荒尾・山鹿','南阿蘇・高森・西原村','小国・南小国・産山','人吉・水俣・葦北・球磨','菊池・合志','球磨地域','天草郡','天草エリア','熊本市中央区','熊本市東区','熊本市西区','熊本市南区','熊本市北区','荒尾市','玉名市','玉東町','南関町','長洲町','和水町','山鹿市','菊池市','合志市','大津町','菊陽町','阿蘇市','南阿蘇村','高森町','西原村','小国町','南小国町','産山村','宇土市','宇城市','美里町','益城町','御船町','嘉島町','甲佐町','山都町','八代市','氷川町','水俣市','芦北町','津奈木町','人吉市','錦町','多良木町','湯前町','水上村','相良村','五木村','山江村','球磨村','あさぎり町','天草市','上天草市','苓北町'];
const GENRES=['食べる','観光','宿泊','体験','イベント','文化・歴史','自然','買い物'];
const localInputValue=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')+'T'+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
const localDateTimeNow=()=>{const d=new Date();d.setMinutes(0,0,0);d.setHours(d.getHours()+1);return localInputValue(d);};
const localDateTimeCurrent=()=>localInputValue(new Date());
const dateTimeInput=value=>{if(!value)return '';if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value+'T00:00';const d=new Date(storedDateTime(value));if(!Number.isFinite(d.getTime()))return String(value).slice(0,16);return localInputValue(d);};
const storedDateTime=value=>{if(!value)return '';if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value+'T00:00:00+09:00';if(/[zZ]|[+-]\d{2}:\d{2}$/.test(value))return value;return value+':00+09:00';};
const normalizePublishedAt=value=>{if(!value)return '';const v=String(value);if(/^\d{4}-\d{2}-\d{2}$/.test(v))return v+'T00:00:00+09:00';if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v))return v+':00+09:00';if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(v))return v+'+09:00';return v;};
// Match the public Astro filter: drafts are hidden, and non-drafts require a valid publication date.
function publicationStatus(post,now=Date.now()){if(post.draft===true)return 'draft';const publishedAt=Date.parse(post.publishedAt||'');if(!Number.isFinite(publishedAt))return 'invalid';return publishedAt>now?'scheduled':'published';}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function sanitizeArticleContent(raw){const clean=DOMPurify.sanitize(raw,{ADD_TAGS:['iframe'],ADD_ATTR:['src','title','loading','referrerpolicy','allowfullscreen','frameborder','width','height','class','style','data-map-url','contenteditable','target','rel'],ADD_URI_SAFE_ATTR:['src']});const doc=new DOMParser().parseFromString(clean,'text/html');doc.querySelectorAll('iframe').forEach(frame=>{try{const u=new URL(frame.getAttribute('src')||'');const host=u.hostname.toLowerCase();const allowed=['google.com','google.co.jp','youtube.com','youtube-nocookie.com','youtu.be','vimeo.com'];if(u.protocol!=='https:'||!allowed.some(d=>host===d||host.endsWith('.'+d)))frame.remove();}catch{frame.remove();}});return doc.body.innerHTML;}
const api=async(path,opt={})=>{
 let requestPath=path;
 const method=String(opt.method||'GET').toUpperCase();
 if(path===LOCK_REGISTRY_PATH&&method==='GET')requestPath+='?_lock_read='+Date.now()+'-'+Math.random().toString(36).slice(2);
 if(requestPath.startsWith('/repos/'+REPO+'/contents/')&&method==='GET'&&!/[?&]ref=/.test(requestPath))requestPath+=(requestPath.includes('?')?'&':'?')+'ref='+CONTENT_BRANCH;
 let requestOpt={...opt};
 if(requestPath.startsWith('/repos/'+REPO+'/contents/')&&['PUT','DELETE'].includes(method)&&typeof requestOpt.body==='string'){
  try{const body=JSON.parse(requestOpt.body);body.branch=CONTENT_BRANCH;requestOpt.body=JSON.stringify(body);}catch{}
 }
 const r=await fetch('https://api.github.com'+requestPath,{...requestOpt,cache:method==='GET'?'no-store':requestOpt.cache,headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',Authorization:'Bearer '+S.token,...(opt.headers||{})}});
 const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.message||'GitHub API '+r.status);return d;
};
const pathFor=slug=>'/repos/'+REPO+'/contents/'+FOLDER+'/'+encodeURIComponent(slug)+'.md';
const decode=b64=>new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g,'')),c=>c.charCodeAt(0)));
const encode=s=>btoa(String.fromCharCode(...new TextEncoder().encode(s)));
function parse(md){const m=md.match(/^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/),f=m?m[1]:'',content=m?m[2]:md;const get=k=>{const x=f.match(new RegExp('^'+k+':\\s*(.*)$','m'));if(!x)return '';try{return JSON.parse(x[1]);}catch{return x[1].replace(/^['"]|['"]$/g,'');}};const rawArea=get('area')||get('category')||'熊本県内全域';const area=S.taxonomies.categories.includes(rawArea)||AREA_OPTIONS.includes(rawArea)?rawArea:'熊本県内全域';return{title:get('title'),slug:get('slug'),description:get('description'),area,genres:get('genres')||[],keywords:get('keywords')||[],publishedAt:get('publishedAt'),thumbnail:get('thumbnail'),draft:get('draft')===true||get('draft')==='true',content};}
function frontmatter(a){return '---\ntitle: '+JSON.stringify(a.title)+'\nslug: '+JSON.stringify(a.slug)+'\ndescription: '+JSON.stringify(a.description||'')+'\narea: '+JSON.stringify(a.area||a.category||'熊本県内全域')+'\ngenres: '+JSON.stringify(a.genres||[])+'\nkeywords: '+JSON.stringify(a.keywords||[])+'\npublishedAt: '+JSON.stringify(a.draft?'':normalizePublishedAt(a.publishedAt))+'\nauthor: Kumarism編集部\nthumbnail: '+JSON.stringify(a.thumbnail||'')+'\ndraft: '+(a.draft?'true':'false')+'\n---\n\n'+(a.content||'')+'\n';}
function shell(body){app.innerHTML='<header><a class="brand" href="./"><i>K</i> Kumarism <b>編集室</b></a><span id="who"></span><button id="logout" class="btn" hidden>ログアウト</button></header><main>'+body+'</main><footer>GitHubで記事を管理する編集室</footer>';$('#logout').onclick=logout;}
function login(error=''){shell('<section class="login"><div><small>GITHUB CONTENT STUDIO</small><h1>記事を書く。<br><em>GitHubで公開する。</em></h1><p>GitHubのアクセストークンで接続し、記事を直接リポジトリに保存します。</p></div><div class="card"><h2>GitHubに接続</h2><label>Fine-grained Personal Access Token<input id="token" type="password" autocomplete="off" placeholder="github_pat_..." /></label><button id="connect" class="btn primary">GitHubに接続 →</button><p class="muted">トークンはこのタブの sessionStorage にのみ保存されます。GitHub以外には送信しません。</p><p class="muted">必要な権限：対象リポジトリ <b>kumarismweb/kumarism-claud</b> の Contents: Read and write（Metadata: Read-only は自動付与）。</p><p class="muted">GitHubの Settings → Developer settings → Personal access tokens → Fine-grained tokens から作成してください。</p><p class="muted">トークン作成ページ：<a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHubで作成</a></p>'+(error?'<div class="error">'+esc(error)+'</div>':'')+'</div></section>');$('#connect').onclick=connect;$('#token').addEventListener('keydown',e=>{if(e.key==='Enter')connect();});}
async function connect(){const t=$('#token').value.trim();if(!t)return alert('GitHubトークンを入力してください');S.token=t;$('#connect').disabled=true;$('#connect').textContent='接続確認中…';try{const u=await api('/user');await api('/repos/'+REPO+'/contents/'+FOLDER);S.login=u.login;sessionStorage.setItem('km_github_token',t);await dashboard();}catch(e){S.token='';sessionStorage.removeItem('km_github_token');login('接続できません：'+e.message+'。トークンの対象リポジトリと Contents: Read and write 権限を確認してください。');}}
async function dashboard(){try{const u=await api('/user');S.login=u.login;await loadTaxonomies();shell('<div class="layout"><aside class="workspace"><p>ワークスペース</p><button id="posts" class="nav active">▤ 投稿一覧</button><button id="settings" class="nav">⚙ 接続設定</button><hr><small>リポジトリ</small><p class="repo">'+REPO+' / '+CONTENT_BRANCH+'</p></aside><section class="area"><div class="head"><h1 id="heading">投稿一覧</h1><button id="new" class="btn primary">＋ 新規投稿</button></div><div id="deploy-status" class="deployment-status" aria-live="polite">公開反映状況を確認中…</div><div id="body" class="card">読み込み中…</div></section></div>');$('#who').textContent='@'+u.login;$('#logout').hidden=false;$('#posts').onclick=()=>{if(confirmIfDirty())listPosts();};$('#new').onclick=()=>{if(confirmIfDirty())edit({title:'',content:'',slug:'',area:'熊本県内全域',genres:[],keywords:[],publishedAt:'',draft:true});};$('#settings').onclick=()=>{if(confirmIfDirty())settings();};await listPosts();await refreshDeployStatus();if(S.deployStatusTimer)clearInterval(S.deployStatusTimer);S.deployStatusTimer=setInterval(refreshDeployStatus,60000);}catch(e){S.token='';sessionStorage.removeItem('km_github_token');login('接続が切れました。再度GitHubトークンを入力してください。');}}
async function refreshDeployStatus(){
 const target=$('#deploy-status');if(!target)return;
 try{
  const response=await fetch('https://api.github.com/repos/'+SITE_REPO+'/actions/runs?branch='+CONTENT_BRANCH+'&per_page=20',{headers:{Accept:'application/vnd.github+json'},cache:'no-store'});
  if(!response.ok)throw Error('GitHub Actionsの状態を取得できません（HTTP '+response.status+'）');
  const data=await response.json();
  const run=(data.workflow_runs||[]).filter(item=>item.name==='Build and deploy Kumarism Pages'&&item.head_branch===CONTENT_BRANCH).sort((a,b)=>new Date(b.created_at)-new Date(a.created_at))[0];
  if(!run){target.textContent='このブランチのデプロイ履歴はまだありません。';return;}
  const state=run.status==='completed'?(run.conclusion==='success'?'success':run.conclusion==='cancelled'?'cancelled':'failure'):'running';
  const label=state==='success'?'ビルド・デプロイ成功':state==='running'?'ビルド・デプロイ中':state==='cancelled'?'デプロイ処理がキャンセルされました':'ビルド・デプロイ失敗';
  const when=run.updated_at?new Date(run.updated_at).toLocaleString('ja-JP'):'';
  const detail=run.head_sha?run.head_sha.slice(0,7):'';
  target.innerHTML='<span class="deployment-indicator '+state+'"><i></i>'+label+'</span><span class="deployment-meta">'+esc(CONTENT_BRANCH)+' / '+esc(detail)+' / '+esc(when)+'</span><a href="'+esc(run.html_url||'https://github.com/'+SITE_REPO+'/actions')+'" target="_blank" rel="noopener noreferrer">実行ログ</a>';
 }catch(e){target.textContent='公開反映状況を確認できません：'+e.message;}
}
async function listPosts(savedArticle=null){
 if(S.lockListTimer)clearInterval(S.lockListTimer);S.lockListTimer=null;
 document.body.classList.remove('editing-post');
 
 $('#heading').textContent='投稿一覧';$('#new').hidden=false;$('#body').textContent='GitHubから読み込み中…';
 try{
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),15000);
  let r;
  try{r=await fetch(SITE_DATA_BASE+'editor-posts.json?build=20261223-unified-branch',{cache:'no-store',signal:controller.signal});}
  catch(e){if(e.name==='AbortError')throw Error('投稿一覧の取得が15秒でタイムアウトしました。ページを再読み込みしてください。');throw e;}
  finally{clearTimeout(timeout);}
  if(!r.ok)throw Error('投稿一覧データを取得できません（HTTP '+r.status+'）');
  const files=await r.json();
  if(!Array.isArray(files))throw Error('投稿一覧データの形式が正しくありません');
  const deletedSlugs=JSON.parse(localStorage.getItem(DELETED_SLUGS_KEY)||'[]');
  S.files=files.filter(f=>!deletedSlugs.includes(f.slug)).map(f=>({...f,sha:null}));
  // A successful save is authoritative for this editor session; merge it into the
  // generated index immediately instead of waiting for the Pages rebuild.
  if(savedArticle?.slug){
   const savedRecord={...savedArticle,category:savedArticle.area||savedArticle.category||'熊本県内全域',sha:savedArticle.sha||null};
   const existingIndex=S.files.findIndex(item=>item.slug===savedArticle.slug);
   if(existingIndex>=0)S.files[existingIndex]=savedRecord;else S.files.push(savedRecord);
  }
  S.files.sort((a,b)=>(b.publishedAt||'').localeCompare(a.publishedAt||''));
  let articleViews={},articleViewsReady=false;try{const vr=await fetch(SITE_DATA_BASE+'article-views.json?'+Date.now(),{cache:'no-store'});if(vr.ok){const data=await vr.json();articleViews=data.articles&&typeof data.articles==='object'?data.articles:{};articleViewsReady=true;}}catch{articleViews={};}
  S.lockStatuses=await loadEditorLockStatuses();S.lockStatusReady=true;
  $('#body').innerHTML='<div class="post-list-tools"><input id="list-search" type="search" placeholder="タイトル・スラッグ・エリアで検索"><select id="list-status"><option value="">すべての状態</option><option value="draft">下書き</option><option value="published">公開</option><option value="scheduled">予約公開</option><option value="invalid">公開日時未設定</option></select><button type="button" id="manage-categories" class="btn">カテゴリーを管理</button></div><div id="post-table-wrap"></div>';
  const draw=()=>{const q=$('#list-search').value.trim().toLowerCase(),state=$('#list-status').value;const visible=S.files.filter(f=>{const status=publicationStatus(f);return (!state||state===status)&&(!q||[f.title,f.slug,f.area,f.category].join(' ').toLowerCase().includes(q));});$('#post-table-wrap').innerHTML=visible.length?'<table><thead><tr><th>記事</th><th>エリア</th><th>状態</th><th>公開日時</th><th>閲覧者数（累計）</th><th>閲覧者数（月間）</th><th></th></tr></thead><tbody>'+visible.map(f=>{const status=publicationStatus(f);const label=status==='draft'?'下書き':status==='scheduled'?'予約公開':status==='invalid'?'公開日時未設定':'公開';const lock=S.lockStatuses[f.slug];const locked=!!lock&&Number(lock.expiresAt)>Date.now()&&!sameEditorLogin(lock.login,S.login);const unavailable=!S.lockStatusReady;const editLabel=locked?'編集中：'+(lock.login||'別のユーザー'):unavailable?'状態を再確認して編集':'編集';return '<tr><td>'+esc(f.title||f.slug)+'<small>'+esc(f.slug)+'</small></td><td>'+esc(f.area||f.category||'熊本県内全域')+'</td><td><span class="status '+(status==='draft'?'is-draft':status==='scheduled'?'is-scheduled':status==='invalid'?'is-invalid':'is-published')+'">'+label+'</span></td><td>'+esc(f.publishedAt||'—')+'</td><td class="view-count">'+(articleViewsReady&&articleViews[f.slug]?Number(articleViews[f.slug].total||0).toLocaleString('ja-JP'):'—')+'</td><td class="view-count">'+(articleViewsReady&&articleViews[f.slug]?Number(articleViews[f.slug].month||0).toLocaleString('ja-JP'):'—')+'</td><td><button class="btn small" data-slug="'+esc(f.slug)+'" '+(locked?'disabled title="'+esc(editLabel)+'"':'')+'>'+esc(editLabel)+'</button></td></tr>';}).join('')+'</tbody></table>':'<p class="empty-state">条件に一致する記事がありません。</p>';$('#post-table-wrap').querySelectorAll('[data-slug]').forEach(b=>b.onclick=()=>openFile(b.dataset.slug));};
  $('#list-search').oninput=draw;$('#list-status').onchange=draw;$('#manage-categories').onclick=()=>manageTaxonomy('categories');draw();S.lockListTimer=setInterval(async()=>{try{S.lockStatuses=await loadEditorLockStatuses();S.lockStatusReady=true;}catch(e){console.warn('Editor lock status refresh failed; keeping the last verified lock snapshot. Opening an article still performs an authoritative lock acquisition:',e);}if($('#post-table-wrap'))draw();},EDITOR_LOCK_POLL);
 }catch(e){$('#body').innerHTML='<div class="error">記事一覧の取得に失敗しました：'+esc(e.message)+'</div>';}
}
async function openFile(slug){if(!confirmIfDirty())return;let stage='編集ロックの取得';try{const acquired=await acquireEditorLock(slug);if(!acquired.ok){alert('この記事は現在 '+(acquired.owner.login||'別のユーザー')+' が編集中です。編集ロックが解除されるまでお待ちください。');S.lockStatuses=await loadEditorLockStatuses();S.lockStatusReady=true;await listPosts();return;}stage='記事ファイルの取得';const d=await api(pathFor(slug));if(!d||!d.content)throw Error('記事ファイルの内容が空です（'+pathFor(slug)+'）');stage='記事データの解析と編集画面の表示';const article=parse(decode(d.content));edit({...article,slug,sha:d.sha});}catch(e){console.error('Article open failed:',{slug,stage,error:e});await releaseEditorLock();alert('記事を開けません（'+stage+'）：'+e.message);}}
function editorBackupKey(article){return 'km_editor_backup:'+CONTENT_BRANCH+':'+(article.slug||'new');}
function edit(a){
 document.body.classList.add('editing-post');
 const originalPublishedAt=a.publishedAt||'',originalDraft=a.draft===true,originalSlug=a.slug||'';
 const key=editorBackupKey(a);let recovered=false;S.conflictRecovery=false;
 try{
  const backup=JSON.parse(localStorage.getItem(key)||'null');
  if(backup&&backup.article&&Number(backup.savedAt)>Date.now()-30*24*60*60*1000){
   if(backup.baseSha===(a.sha||null)){
    if(confirm('この端末に未保存の編集内容があります（'+new Date(backup.savedAt).toLocaleString('ja-JP')+'）。復元しますか？')){
     a={...a,...backup.article,sha:a.sha||null};recovered=true;
    }else localStorage.removeItem(key);
   }else if(confirm('この端末に未保存の旧版バックアップがありますが、記事は別の更新で変更されています。旧版をコピー用（GitHubへの保存不可）として開きますか？内容をコピーしてから最新記事へ反映してください。')){
    a={...a,...backup.article,sha:backup.baseSha||null};recovered=true;S.conflictRecovery=true;
   }
  }
 }catch(e){console.warn('Local editor recovery data could not be read:',e);}
 S.backupKey=key;
 const normalizedDraft=a.draft===true;
 const normalizedPublishedAt=normalizedDraft?'':(a.publishedAt||'');
 S.article={area:'熊本県内全域',genres:[],keywords:[],...a,publishedAt:normalizedPublishedAt,draft:normalizedDraft,area:a.area||a.category||'熊本県内全域',_originalPublishedAt:originalPublishedAt,_originalSlug:originalSlug,_originalDraft:originalDraft};
 S.sidebar='hidden';S.leftSidebar=false;S.preview=false;S.baseline=recovered?'__recovered_backup__':null;S.dirty=false;
 $('#heading').textContent=a.slug?'投稿を編集':'新規投稿';$('#new').hidden=true;$('#body').className='editor-shell';renderEditor();
}
function syncArticleFromEditor(){
 if(!$('#visual-editor'))return S.article;
 S.article={...S.article,...readForm()};
 return S.article;
}
function renderSidebarPanel(){
 const target=$('#sidebar-content');
 if(!target)return;
 const a=S.article||{};
 target.innerHTML=S.sidebar==='publish'?publishSettings(a):S.sidebar==='post'?postSettings(a):blockSettings(S.selectedBlock||null);
 $('#body').querySelectorAll('[data-tab]').forEach(tab=>tab.classList.toggle('selected',tab.dataset.tab===S.sidebar));
 if(S.sidebar==='block'){
  if(S.selectedBlock&&S.selectedBlock.isConnected)bindBlockInspector(S.selectedBlock);
 }else bindSidebarControls();
}
function setSidebarTab(tab){
 if(!['post','publish','block'].includes(tab))return;
 syncArticleFromEditor();
 S.sidebar=tab;
 $('.editor-workspace')?.classList.remove('right-settings-hidden');
 $('.settings-sidebar')?.classList.remove('sidebar-hidden');
 $('#settings-toggle')?.setAttribute('aria-expanded','true');
 renderSidebarPanel();
}
function bindSettingsToggle(){
 const button=$('#settings-toggle');
 if(!button)return;
 button.setAttribute('aria-expanded',String(S.sidebar!=='hidden'));
 button.onclick=e=>{
  e.preventDefault();
  syncArticleFromEditor();
  const opening=S.sidebar==='hidden';
  S.sidebar=opening?'post':'hidden';
  const workspace=$('.editor-workspace');
  const sidebar=$('.settings-sidebar');
  workspace?.classList.toggle('right-settings-hidden',!opening);
  sidebar?.classList.toggle('sidebar-hidden',!opening);
  button.setAttribute('aria-expanded',String(opening));
  if(opening)renderSidebarPanel();
 };
}
function bindSidebarControls(){
 const date=$('#date');
 if(date)date.onchange=()=>{S.article.publishedAt=date.value;S.article.draft=!date.value;updatePublishSummary();markChanged();};
 const area=$('#area');
 if(area)area.onchange=()=>{S.article.area=area.value;markChanged();};
 $('#genre-options')?.querySelectorAll('input[name=genre]').forEach(el=>el.onchange=()=>{
  S.article.genres=[...$('#genre-options').querySelectorAll('input[name=genre]:checked')].map(x=>x.value);markChanged();
 });
 const description=$('#description');if(description)description.oninput=()=>{S.article.description=description.value;markChanged();};
 const thumbnail=$('#thumbnail');if(thumbnail)thumbnail.oninput=()=>{S.article.thumbnail=thumbnail.value;markChanged();};
 if($('#open-media'))$('#open-media').onclick=()=>openMediaPicker('thumbnail');
 if($('#manage-genres'))$('#manage-genres').onclick=()=>manageTaxonomy('genres');
 if($('#choose-thumbnail'))$('#choose-thumbnail').onclick=()=>$('#thumbnail-file')?.click();
 if($('#delete'))$('#delete').onclick=remove;
 if($('#unpublish'))$('#unpublish').onclick=unpublishArticle;
 if($('#publish-now'))$('#publish-now').onclick=publishNow;
 const thumbnailFile=$('#thumbnail-file');
 if(thumbnailFile)thumbnailFile.onchange=async e=>{
  const f=e.target.files?.[0];if(!f)return;
  try{setUploadStatus('アイキャッチ画像をアップロードしています…');const url=await uploadImage(f);$('#thumbnail').value=url.replace(/^\/+/, '');$('#thumbnail').dispatchEvent(new Event('input',{bubbles:true}));renderSidebarThumbnail(url);setUploadStatus('アイキャッチ画像を設定しました');}
  catch(err){alert('画像のアップロードに失敗しました：'+err.message);setUploadStatus('');}
  finally{e.target.value='';}
 };
}
function renderEditor(){
 const a=S.article;
 $('#body').innerHTML='<div class="editor-topbar"><button id="back" class="icon-btn" title="投稿一覧へ戻る">←</button><span class="editor-docname">'+(a.slug?'投稿を編集':'新規投稿')+'</span><span id="save-state" class="save-state">未保存の変更</span><span id="backup-state" class="backup-state" title="GitHubへの保存とは別に、この端末のブラウザーへ一時保存します">'+(S.conflictRecovery?'競合した旧版：コピー専用':'自動バックアップ待機中')+'</span><span id="editor-lock-status" class="save-state">'+(S.editorLock?'編集中ロック取得済み':'新規記事：保存時にロック取得')+'</span><div class="top-actions"><button id="preview" class="btn">プレビュー</button><button id="save" class="btn primary" '+(S.conflictRecovery?'disabled title="旧版バックアップは保存できません。最新記事へ内容を移してください。"':'')+'>保存</button><button id="settings-toggle" type="button" class="icon-btn" title="右サイドバーの設定を開閉" aria-label="設定">⚙ 設定</button><button id="left-toggle" class="icon-btn" title="左サイドバーの表示切替">☰</button></div></div>'+
 '<div class="editor-workspace '+(S.leftSidebar?'':'left-library-hidden')+' '+(S.sidebar==='hidden'?'right-settings-hidden':'')+'"><aside class="block-library"><div class="library-heading"><div class="library-heading-row"><strong>ブロック</strong><button type="button" id="library-close" class="library-close" aria-label="左サイドバーを閉じる" title="閉じる">×</button></div><span>クリックすると本文のカーソル位置に挿入</span></div><div class="library-group"><h4>テキスト</h4><button data-widget="h2">H2 見出し</button><button data-widget="h3">H3 小見出し</button><button data-widget="paragraph">¶ 段落</button><button data-widget="ul">☷ 箇条書き</button><button data-widget="quote">❝ 引用</button><button data-widget="hr">― 区切り線</button></div><div class="library-group"><h4>構造・メディア</h4><button data-widget="table">▦ 表</button><button data-widget="toc">☷ 目次</button><button data-widget="image">▧ 画像</button><button data-widget="media">▧ メディアライブラリ</button><button data-widget="map">⌖ Googleマップ</button><button data-widget="html">&lt;/&gt; HTML埋め込み</button><button data-widget="columns">▥ 2カラム</button></div><div class="library-group"><h4>SANGO風パーツ</h4><button data-widget="callout">▤ ボックス</button><button data-widget="infobox">▣ 情報ボックス</button><button data-widget="tip">✓ ポイント</button><button data-widget="warning">⚠ 注意書き</button><button data-widget="button">▣ ボタン</button><button data-widget="balloon">● 吹き出し</button><button data-widget="faq">？ FAQ</button><button data-widget="linkcard">↗ リンクカード</button></div><div class="library-footnote">挿入したパーツは本文上で直接編集できます。選択すると右側に設定が表示されます。</div></aside><section class="writing-area"><div class="writing-inner"><input id="title" class="post-title" value="'+esc(a.title)+'" placeholder="タイトルを追加" aria-label="タイトル"><div class="block-toolbar" aria-label="ブロックツールバー"><button data-insert="h2" title="見出し2">H2</button><button data-insert="h3" title="見出し3">H3</button><i></i><button data-insert="bold" title="太字"><b>B</b></button><button data-insert="italic" title="斜体"><i>I</i></button><button data-insert="quote" title="引用">❝</button><button data-insert="ul" title="リスト">☷</button><button data-insert="link" title="リンク">🔗</button><button data-insert="image" title="PCから画像を選んで本文に挿入">画像を追加</button><button data-insert="html" title="HTMLコードを挿入">HTML</button><button data-insert="hr" title="区切り">—</button></div><div class="content-label">本文 <span>ブロックを直接編集できます</span></div><div id="visual-editor" class="content-editor visual-editor" contenteditable="true" role="textbox" aria-multiline="true" data-placeholder="ここに文章を入力してください">'+sanitizeArticleContent(marked.parse(a.content||''))+'</div><div class="editor-hint">文章をクリックしてそのまま編集できます。画像は「画像」ボタンからPC内のファイルを選ぶだけで挿入できます。</div><input id="body-image-file" type="file" accept="image/jpeg,image/png,image/gif,image/webp" hidden></div></section>'+
 '<aside class="settings-sidebar '+(S.sidebar==='hidden'?'sidebar-hidden':'')+'"><div class="sidebar-tabs"><button type="button" data-tab="post" class="'+(S.sidebar==='post'?'selected':'')+'">カテゴリー</button><button type="button" data-tab="publish" class="'+(S.sidebar==='publish'?'selected':'')+'">公開設定</button><button type="button" data-tab="block" class="'+(S.sidebar==='block'?'selected':'')+'">ブロック</button></div><div id="sidebar-content">'+(S.sidebar==='publish'?publishSettings(a):S.sidebar==='post'?postSettings(a):blockSettings())+'</div></aside></div>'+
 '<div class="editor-bottom"><span>単語数：<b id="word-count">0</b></span><span>文字数：<b id="char-count">0</b></span><span>GitHub保存先：'+FOLDER+'</span></div>';
 $('#back').onclick=async()=>{if(confirmIfDirty()){await releaseEditorLock();listPosts();}};
 $('#preview').onclick=preview;
 const toggleLibrary=()=>{S.leftSidebar=!S.leftSidebar;$('.editor-workspace')?.classList.toggle('left-library-hidden',!S.leftSidebar);}; $('#left-toggle').onclick=toggleLibrary; $('#library-close').onclick=()=>{S.leftSidebar=false;$('.editor-workspace')?.classList.add('left-library-hidden');};
 $('#save').onclick=()=>save(readForm());
 bindSettingsToggle();
 $('#body').querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>setSidebarTab(b.dataset.tab));
 $('#body').querySelectorAll('[data-insert]').forEach(b=>{b.addEventListener('mousedown',e=>e.preventDefault());b.onclick=()=>insertBlock(b.dataset.insert);});
 $('#body').querySelectorAll('[data-widget]').forEach(b=>{b.addEventListener('mousedown',e=>e.preventDefault());b.onclick=()=>insertWidget(b.dataset.widget);});
 $('#body-image-file').onchange=async e=>{const file=e.target.files?.[0];if(!file){cancelPendingImage();return;}try{setUploadStatus('画像をアップロードしています…');const url=await uploadImage(file);completePendingImage(url);setUploadStatus('画像を本文に挿入しました');}catch(err){cancelPendingImage();alert('画像のアップロードに失敗しました：'+err.message);setUploadStatus('');}finally{e.target.value='';}};
 $('#body-image-file').addEventListener('cancel',cancelPendingImage);
 $('#thumbnail-file')?.addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;try{setUploadStatus('アイキャッチ画像をアップロードしています…');const url=await uploadImage(f);$('#thumbnail').value=url.replace(/^\/+/, '');$('#thumbnail').dispatchEvent(new Event('input',{bubbles:true}));renderSidebarThumbnail(url);setUploadStatus('アイキャッチ画像を設定しました');}catch(err){alert('画像のアップロードに失敗しました：'+err.message);setUploadStatus('');}finally{e.target.value='';}});
 ['title','slug-side'].forEach(id=>$('#'+id)?.addEventListener('input',markChanged));
 const editor=$('#visual-editor');enhanceAtomicBlocks(editor);editor.addEventListener('keyup',captureEditorRange);editor.addEventListener('mouseup',captureEditorRange);editor.addEventListener('input',()=>{captureEditorRange();refreshEditorToc(editor);markChanged();updateCounts();});editor.addEventListener('click',e=>{const block=e.target.closest('table,.article-toc,.article-callout,.article-info-box,.article-map,.article-html-embed,.article-button-wrap,.article-balloon,.article-linkcard,.article-faq,.article-columns,blockquote,figure,img,hr,h1,h2,h3,p,ul,ol,li,pre');if(block&&editor.contains(block))showBlockInspector(blockTarget(block));});editor.addEventListener('keyup',e=>{if(e.key==='Escape')showBlockInspector(null);});refreshEditorToc(editor);updateCounts();if(S.baseline===null)S.baseline=currentSnapshot();markChanged();
 bindSidebarControls();
}
function publishSettings(a){
 const isDraft=a.draft===true;
 const isFuture=!!a.publishedAt&&new Date(storedDateTime(a.publishedAt)).getTime()>Date.now();
 const isPublished=!!a.slug&&!isDraft&&!isFuture;
 const status=isDraft?'下書き':isFuture?'予約投稿':'公開済み';
 const slugPanel='<div class="panel"><h3>URLスラッグ</h3><label>記事URL<input id="slug-side" value="'+esc(a.slug||'')+'" placeholder="例：kumamoto-cafe"></label><p class="setting-note">公開URLの末尾です。記事URLは /articles/ の後ろに表示されます。</p></div>';
 return slugPanel+(isPublished
  ? '<div class="panel"><h3>公開状態</h3><div class="publish-summary"><span class="status is-published">公開中</span><p>この記事は現在、公開サイトに掲載されています。通常の保存では公開状態を維持します。</p></div><button type="button" id="unpublish" class="btn" style="width:100%;margin-top:8px">非公開にする</button><p class="setting-note">公開サイトから取り下げ、下書きに戻します。記事データは削除されません。</p></div>'
  : '<div class="panel"><h3>公開設定</h3><div class="publish-summary"><span id="publish-status" class="status '+(isDraft?'is-draft':isFuture?'is-scheduled':'is-published')+'">'+status+'</span><p id="publish-help">'+(isDraft?'公開日時を指定せず保存すると下書きになります。':isFuture?'指定日時に自動で公開されます。':'公開済みの記事です。日時を変更すると予約投稿に切り替わります。')+'</p></div><label>公開日時（予約投稿）<input id="date" type="datetime-local" step="60" value="'+esc(isDraft?'':dateTimeInput(a.publishedAt))+'"></label><p class="setting-note">未来の日時を指定して「保存」すると予約投稿になります。日時を空欄にして保存すると下書きです。予約時刻を過ぎると、通常1時間以内にサイトへ反映されます。</p><button type="button" id="publish-now" class="btn primary" style="width:100%;margin-top:8px">公開する</button><p class="setting-note">「公開する」を押すと公開状態で保存し、サイトの再ビルドを開始します。</p></div>');
}
function postSettings(a){
 const area=a.area||a.category||'熊本県内全域';
 const areas=[...new Set([area,...(S.taxonomies.categories.length?S.taxonomies.categories:AREA_OPTIONS)])];
 const selected=new Set(a.genres||[]);
 const genres=S.taxonomies.genres.length?S.taxonomies.genres:GENRES;
 return '<div class="panel article-setting-section" data-settings-section="taxonomy"><h3>カテゴリー</h3><label>掲載カテゴリー<select id="area">'+areas.map(x=>'<option value="'+esc(x)+'" '+(x===area?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select></label><p class="setting-note">カテゴリーは記事の掲載地域として使用します。</p></div>'+
 '<div class="panel article-setting-section" data-settings-section="genres"><h3>ジャンル</h3><button type="button" id="manage-genres" class="btn small">ジャンルを管理</button><div id="genre-options" class="genre-options">'+genres.map(x=>'<label class="genre-option"><input type="checkbox" name="genre" value="'+esc(x)+'" '+(selected.has(x)?'checked':'')+'>'+esc(x)+'</label>').join('')+'</div><p class="setting-note">複数選択できます。</p></div>'+
 '<div class="panel article-setting-section" data-settings-section="thumbnail"><h3>アイキャッチ画像</h3><label>画像URL<input id="thumbnail" value="'+esc(a.thumbnail||'')+'" placeholder="画像をアップロードするかURLを入力"></label><button type="button" id="choose-thumbnail" class="btn small">PCから画像を選択</button> <button type="button" id="open-media" class="btn small">メディアライブラリ</button><input id="thumbnail-file" type="file" accept="image/jpeg,image/png,image/gif,image/webp" hidden>'+(a.thumbnail?'<img class="thumbnail-preview" src="'+esc(a.thumbnail.startsWith('http')?a.thumbnail:siteImageUrl(a.thumbnail))+'" alt="アイキャッチ画像プレビュー" onerror="this.style.display=\'none\'">':'<div id="thumbnail-preview"></div>')+'</div>'+
 '<div class="panel article-setting-section" data-settings-section="excerpt"><h3>抜粋</h3><label>記事の説明<textarea id="description" rows="4" placeholder="記事一覧などに表示する説明">'+esc(a.description||'')+'</textarea></label></div>'+
 '<div class="panel article-setting-section" data-settings-section="slug"><h3>URLスラッグ</h3><code>/articles/</code><input id="slug-side" value="'+esc(a.slug)+'"></div>'+
 (a.slug?'<div class="panel danger-panel article-setting-section" data-settings-section="delete"><button id="delete" class="btn danger">この記事を削除</button></div>':'');
}
function updatePublishSummary(){const input=$('#date'),status=$('#publish-status'),help=$('#publish-help');if(!input||!status||!help)return;const value=input.value,future=value&&new Date(storedDateTime(value)).getTime()>Date.now();status.textContent=!value?'下書き':future?'予約投稿':'日時を確認';status.className='status '+(!value?'is-draft':future?'is-scheduled':'is-draft');help.textContent=!value?'公開日時を指定せず保存すると下書きになります。':future?'指定日時に自動で公開されます。':'過去の日時は新しい予約投稿には指定できません。未来の日時を選択してください。';}
function blockMoveButtons(){return '<button id="block-up" class="btn small">↑ 上へ移動</button><button id="block-down" class="btn small">↓ 下へ移動</button>';}
function blockSettings(el=null){
  if(!el)return '<div class="panel"><h3>ブロック設定</h3><p class="setting-note">本文内のブロックをクリックすると、種類に応じた設定を変更できます。文章は本文上で直接編集できます。</p><p class="setting-note">選択したブロックは移動・削除もできます。</p></div>';
  const info=el.closest('.article-info-box');
  if(info){const rows=[...info.querySelectorAll('dl > div')];return '<div class="panel"><h3>情報ボックス</h3><label>見出し<input id="info-title" value="'+esc(info.querySelector('.article-info-box__title')?.textContent||'施設情報')+'"></label><p class="setting-note">項目は自由に追加・削除できます。項目名と内容はここから編集できます。</p>'+rows.map((row,i)=>'<div class="info-row-setting"><label>項目名<input data-info-label="'+i+'" value="'+esc(row.querySelector('dt')?.textContent||'')+'"></label><label>内容<textarea data-info-value="'+i+'" rows="2">'+esc(row.querySelector('dd')?.textContent||'')+'</textarea></label><button type="button" class="btn small danger" data-info-remove="'+i+'">項目を削除</button></div>').join('')+'<button type="button" id="info-add-row" class="btn small">＋ 項目を追加</button>'+blockMoveButtons()+'<button id="block-remove" class="btn small danger">ボックスを削除</button></div>';}
  const embed=el.closest('.article-html-embed');
  if(embed)return layoutControls(embed,'<div class="panel"><h3>HTML埋め込み</h3><p class="setting-note">埋め込み枠のサイズと配置を調整できます。</p>'+blockMoveButtons()+'<button id="block-remove" class="btn small danger">埋め込みを削除</button></div>');
  const map=el.closest('.article-map');
  if(map)return layoutControls(map,'<div class="panel"><h3>Googleマップ</h3><label>Googleマップの共有リンク<input id="map-url" value="'+esc(map.dataset.mapUrl||map.parentElement.querySelector('.article-map-link')?.href||'')+'" placeholder="Googleマップの共有リンクを貼り付け"></label><button type="button" id="map-apply" class="btn small">地図を更新</button><p class="setting-note">Googleマップの「共有」からコピーしたリンクを貼り付けてください。</p>'+blockMoveButtons()+'<button id="block-remove" class="btn small danger">地図を削除</button></div>');
  const image=el.matches('img')?el:el.closest('img')||el.querySelector?.('img');
  if(image)return layoutControls(image,'<div class="panel"><h3>画像</h3><p class="setting-note">画像の表示サイズと配置を調整できます。</p>'+blockMoveButtons()+'<button id="block-remove" class="btn small danger">画像を削除</button></div>');
  const table=el.matches('table')?el:el.closest('table');
  if(table)return layoutControls(table,'<div class="panel"><h3>表の設定</h3><label>行数（見出し行を含む）<input id="table-rows" type="number" min="1" max="30" value="'+table.querySelectorAll('tr').length+'"></label><label>列数<input id="table-cols" type="number" min="1" max="12" value="'+(table.querySelector('tr')?.children.length||1)+'"></label><label class="setting-check"><input id="table-header" type="checkbox" '+(table.querySelector('thead')?'checked':'')+'> 先頭行に色を付ける</label><button id="table-apply" class="btn small">行数・列数を適用</button>'+blockMoveButtons()+'<button id="block-remove" class="btn small danger">表を削除</button></div>');
  if(el.closest('.article-callout')){const box=el.closest('.article-callout');return '<div class="panel"><h3>ボックス設定</h3><label>デザイン<select id="callout-style"><option value="normal" '+(!box.classList.contains('article-callout--tip')&&!box.classList.contains('article-callout--warning')?'selected':'')+'>通常</option><option value="tip" '+(box.classList.contains('article-callout--tip')?'selected':'')+'>ポイント</option><option value="warning" '+(box.classList.contains('article-callout--warning')?'selected':'')+'>注意</option></select></label><p class="setting-note">見出し・本文はボックス内を直接クリックして編集します。</p>'+blockMoveButtons()+'<button id="block-remove" class="btn small danger">ボックスを削除</button></div>';}
  if(el.matches('p'))return '<div class="panel"><h3>段落</h3><p class="setting-note">この段落を上下に移動できます。文章の編集は本文上で行います。</p>'+blockMoveButtons()+'<button id="block-remove" class="btn small danger">段落を削除</button></div>';
  if(el.matches('hr'))return '<div class="panel"><h3>区切り線</h3><p class="setting-note">区切り線を選択中です。上下に移動したり削除したりできます。</p>'+blockMoveButtons()+'<button id="block-remove" class="btn small danger">区切り線を削除</button></div>';
  const link=el.closest('.article-button-wrap,.article-linkcard')?.querySelector('a');
  if(link)return '<div class="panel"><h3>リンク設定</h3><label>リンク先URL<input id="block-link-url" value="'+esc(link.getAttribute('href')||'')+'"></label><p class="setting-note">ボタンやリンクカードの文字は本文上で直接編集できます。</p>'+blockMoveButtons()+'<button id="block-remove" class="btn small danger">ブロックを削除</button></div>';
  return '<div class="panel"><h3>ブロック設定</h3><p class="setting-note">'+esc(blockLabel(el))+'を選択中です。文字や内容は本文上で直接編集できます。</p>'+blockMoveButtons()+'<button id="block-remove" class="btn small danger">ブロックを削除</button></div>';
}
function layoutControls(el,html){
 const width=el.style.width||'',height=el.style.height||'';
 const align=el.style.marginLeft==='auto'&&el.style.marginRight==='auto'?'center':el.style.marginLeft==='auto'?'right':el.style.marginRight==='auto'?'left':el.matches('.article-map,.article-html-embed')?'center':'left';
 const value=(v)=>/^\d+(?:\.\d+)?(?:px|%)$/.test(v)?v:'';
 const ui='<div class="block-layout-controls"><h4>サイズ・配置</h4><label>幅<input id="block-width" type="text" inputmode="decimal" placeholder="例：100%、600px" value="'+esc(value(width))+'"></label><label>高さ<input id="block-height" type="text" inputmode="decimal" placeholder="自動" value="'+esc(value(height))+'"></label><label>位置<select id="block-align"><option value="left" '+(align==='left'?'selected':'')+'>左寄せ</option><option value="center" '+(align==='center'?'selected':'')+'>中央</option><option value="right" '+(align==='right'?'selected':'')+'>右寄せ</option></select></label><p class="setting-note">幅・高さは px または % で指定できます。空欄にすると標準サイズに戻ります。</p></div>';
 return html.replace('</div>',ui+'</div>');
}
function bindLayoutControls(el){
 const target=el.matches('img,.article-map,.article-html-embed,table')?el:el.closest('img,.article-map,.article-html-embed,table')||el.querySelector?.('img');
 if(!target)return;
 const width=$('#block-width'),height=$('#block-height'),align=$('#block-align');
 const valid=v=>/^\d+(?:\.\d+)?(?:px|%)$/.test(v.trim())?v.trim():'';
 const apply=()=>{
  if(width){const v=valid(width.value);target.style.width=v;target.style.maxWidth='100%';}
  if(height){const v=valid(height.value);target.style.height=v;if(!v)target.style.removeProperty('height');if(target.matches('.article-map'))target.style.maxHeight=v?'none':'360px';}
  if(align){const v=align.value;target.style.display='block';target.style.marginLeft=v==='left'?'0': 'auto';target.style.marginRight=v==='right'?'0':'auto';}
  markChanged();
 };
 [width,height].forEach(x=>x?.addEventListener('change',apply));align?.addEventListener('change',apply);
}
function blockTarget(el){if(!el)return null;const direct=el.matches('p,h1,h2,h3,hr,ul,ol,li,pre')?el:null;if(direct)return direct;const composite=el.closest('.article-toc,.article-callout,.article-info-box,.article-map,.article-html-embed,.article-button-wrap,.article-balloon,.article-linkcard,.article-faq,.article-columns,table,blockquote,figure');let target=composite||el.closest('img,hr,h1,h2,h3,p,ul,ol,li,pre')||el;if(target?.matches('img')&&target.closest('figure'))target=target.closest('figure');return target;}
function blockMoveTarget(el){const editor=$('#visual-editor');let target=blockTarget(el);if(!editor||!target||!editor.contains(target))return null;if(target.matches('img')&&target.parentElement&&!target.parentElement.matches('figure')&&target.parentElement.matches('p'))target=target.parentElement;return target.parentElement&&editor.contains(target.parentElement)?target:null;}
function blockLabel(el){return el.matches('.article-toc')?'目次':el.matches('.article-info-box')?'情報ボックス':el.matches('.article-map')?'Googleマップ':el.matches('.article-html-embed')?'HTML埋め込み':el.matches('img,figure')?'画像':el.matches('.article-balloon')?'吹き出し':el.matches('.article-faq')?'FAQ':el.matches('.article-columns')?'2カラム':el.matches('.article-callout')?'ボックス':el.matches('.article-linkcard')?'リンクカード':el.matches('.article-button-wrap')?'ボタン':el.matches('table')?'表':el.matches('h1,h2,h3')?'見出し':el.matches('p')?'段落':el.matches('ul,ol,li')?'リスト':el.matches('blockquote')?'引用':el.matches('hr')?'区切り線':el.matches('pre')?'コード':'ブロック';}
function showBlockInspector(el){S.selectedBlock=el;S.sidebar='block';const workspace=$('.editor-workspace');workspace?.classList.remove('right-settings-hidden');$('.settings-sidebar')?.classList.remove('sidebar-hidden');$('#settings-toggle')?.setAttribute('aria-expanded','true');const tabs=[...document.querySelectorAll('#body [data-tab]')];tabs.forEach(b=>b.classList.toggle('selected',b.dataset.tab==='block'));const target=$('#sidebar-content');if(target)target.innerHTML=blockSettings(el);bindBlockInspector(el);}
function bindBlockInspector(el){
  if(!el)return;
  bindLayoutControls(el);
  const remove=$('#block-remove');if(remove)remove.onclick=()=>{const target=blockTarget(el);target?.remove();S.selectedBlock=null;$('#sidebar-content').innerHTML=blockSettings();refreshEditorToc($('#visual-editor'));markChanged();updateCounts();};
  const updateMoveAvailability=()=>{const root=blockMoveTarget(el);const up=$('#block-up'),down=$('#block-down');if(up)up.disabled=!root?.previousElementSibling;if(down)down.disabled=!root?.nextElementSibling;};
  const move=direction=>{const root=blockMoveTarget(el),parent=root?.parentElement,editor=$('#visual-editor');if(!root||!parent||!editor||!editor.contains(parent))return;const sibling=direction<0?root.previousElementSibling:root.nextElementSibling;if(!sibling||sibling.parentElement!==parent)return;if(direction<0)parent.insertBefore(root,sibling);else parent.insertBefore(sibling,root);refreshEditorToc(editor);showBlockInspector(el);updateMoveAvailability();markChanged();};
  if($('#block-up'))$('#block-up').onclick=()=>move(-1);if($('#block-down'))$('#block-down').onclick=()=>move(1);updateMoveAvailability();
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
 refreshEditorToc(editor);enhanceAtomicBlocks(editor);markChanged();updateCounts();
}
function enhanceAtomicBlocks(root){if(!root)return;root.querySelectorAll('.article-map,.article-html-embed').forEach(block=>{if(block.querySelector(':scope > .block-select-handle'))return;const button=document.createElement('button');button.type='button';button.className='block-select-handle';button.contentEditable='false';button.setAttribute('aria-label','埋め込みブロックの設定を開く');button.title='ブロック設定';button.textContent='⚙ ブロック設定';block.append(button);});}
function refreshEditorToc(root){
 if(!root)return;
 const headings=[...root.querySelectorAll('h2,h3')];
 const reserved=new Set([...root.querySelectorAll('[id]')].filter(el=>!el.matches('h2,h3')).map(el=>el.id).filter(Boolean));
 const used=new Set();
 const slug=text=>(text||'section').trim().toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'')||'section';
 headings.forEach(h=>{
  const current=(h.id||'').trim();
  let id=current&&!reserved.has(current)&&!used.has(current)?current:slug(h.textContent);
  const base=id;let n=2;
  while(reserved.has(id)||used.has(id)){id=base+'-'+n++;}
  h.id=id;used.add(id);
 });
 root.querySelectorAll('[data-auto-toc="true"]').forEach(toc=>{
  const list=document.createElement('ol');let parent=null;
  headings.forEach(h=>{
   const li=document.createElement('li'),a=document.createElement('a');
   a.setAttribute('href','#'+h.id);a.textContent=(h.textContent||'').trim();li.append(a);
   if(h.tagName==='H3'&&parent){let nested=parent.querySelector(':scope > ol');if(!nested){nested=document.createElement('ol');parent.append(nested);}nested.append(li);}
   else{list.append(li);if(h.tagName==='H2')parent=li;}
  });
  toc.querySelectorAll(':scope > ol,:scope > p').forEach(node=>node.remove());
  if(headings.length)toc.append(list);
  else{const p=document.createElement('p');p.textContent='見出しを追加するとここに目次が表示されます。';toc.append(p);}
 });
}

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
function currentSnapshot(){if(!$('#visual-editor'))return '';try{return JSON.stringify({title:$('#title')?.value||'',slug:$('#slug-side')?.value||'',area:$('#area')?.value||'',genres:[...($('#genre-options')?.querySelectorAll('input[name=genre]:checked')||[])].map(x=>x.value),date:$('#date')?.value||'',description:$('#description')?.value||'',thumbnail:$('#thumbnail')?.value||'',content:htmlToMarkdown($('#visual-editor'))});}catch{return '';}}
function writeLocalBackup(){
 if(!S.dirty||!S.article||!$('#visual-editor'))return false;
 try{
  const article=readForm();
  const backup={savedAt:Date.now(),baseSha:S.article.sha||null,article};
  localStorage.setItem(S.backupKey||editorBackupKey(S.article),JSON.stringify(backup));
  const status=$('#backup-state');if(status)status.textContent='この端末に自動バックアップ済み';
  return true;
 }catch(e){console.warn('Local editor backup failed:',e);const status=$('#backup-state');if(status)status.textContent='自動バックアップに失敗';return false;}
}
function scheduleLocalBackup(){
 if(S.backupTimer)clearTimeout(S.backupTimer);
 if(!S.dirty){if(S.backupKey)localStorage.removeItem(S.backupKey);const status=$('#backup-state');if(status)status.textContent='自動バックアップなし';return;}
 S.backupTimer=setTimeout(()=>{S.backupTimer=null;writeLocalBackup();},650);
}
function markChanged(){
 S.dirty=!S.article?.slug||(S.baseline!==null&&currentSnapshot()!==S.baseline);
 const s=$('#save-state');if(s)s.textContent=S.dirty?'未保存の変更':'保存済み';
 scheduleLocalBackup();
}
function confirmIfDirty(){if(!S.dirty)return true;const ok=confirm('保存されていない変更があります。保存されませんがよいですか？');if(ok){if(S.backupTimer)clearTimeout(S.backupTimer);S.backupTimer=null;if(S.backupKey)localStorage.removeItem(S.backupKey);S.dirty=false;S.baseline=null;}return ok;}
window.addEventListener('beforeunload',e=>{if(S.dirty){writeLocalBackup();e.preventDefault();e.returnValue='';}});
window.addEventListener('keydown',e=>{
 const command=e.ctrlKey||e.metaKey;
 if(!command||e.altKey||e.key.toLowerCase()!=='s'||!document.body.classList.contains('editing-post')||!$('#visual-editor'))return;
 e.preventDefault();if(!S.editorLockLost)save(readForm());
});
window.addEventListener('online',()=>{const status=$('#backup-state');if(status)status.title='オンラインに戻りました。保存時にGitHubへ接続します。';});
window.addEventListener('offline',()=>{const status=$('#backup-state');if(status)status.textContent='オフライン：端末内に保存';});

function editorText(){return $('#visual-editor')?.innerText||'';}
function updateCounts(){const t=editorText();if($('#word-count'))$('#word-count').textContent=(t.match(/[A-Za-z0-9一-龯ぁ-んァ-ヶ]+/g)||[]).length;if($('#char-count'))$('#char-count').textContent=t.length;}
function insertWidget(type){
 if(type==='image'){insertBlock('image');return;}if(type==='media'){openMediaPicker('body');return;}if(type==='html'){insertHtmlEmbed();return;}if(type==='map'){const url=prompt('Googleマップの共有リンクを貼り付けてください','https://www.google.com/maps');if(!url)return;try{insertGoogleMapAtCursor(url);const editor=$('#visual-editor'),maps=editor.querySelectorAll('.article-map');if(maps.length)showBlockInspector(maps[maps.length-1]);markChanged();}catch(e){alert('Googleマップのリンクを確認してください：'+e.message);}return;}
 const snippets={
  h2:'<h2>見出し</h2><p><br></p>',h3:'<h3>小見出し</h3><p><br></p>',paragraph:'<p>ここに文章を入力してください。</p>',ul:'<ul><li>リスト項目</li><li>リスト項目</li></ul><p><br></p>',
  table:'<table class="article-table" data-widget-block="table"><thead><tr><th>見出し</th><th>見出し</th><th>見出し</th></tr></thead><tbody><tr><td>内容</td><td>内容</td><td>内容</td></tr><tr><td>内容</td><td>内容</td><td>内容</td></tr></tbody></table><p><br></p>',
  infobox:'<section class="article-info-box" data-widget-block="infobox"><h3 class="article-info-box__title">施設情報</h3><dl><div><dt>所在地</dt><dd>住所を入力してください</dd></div><div><dt>営業時間</dt><dd>営業時間を入力してください</dd></div><div><dt>定休日</dt><dd>定休日を入力してください</dd></div></dl></section><p><br></p>',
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
 const selector={h2:'h2',h3:'h3',paragraph:'p',ul:'ul',table:'table',toc:'.article-toc',callout:'.article-callout',tip:'.article-callout',warning:'.article-callout',infobox:'.article-info-box',button:'.article-button-wrap',balloon:'.article-balloon',linkcard:'.article-linkcard',faq:'.article-faq',columns:'.article-columns',quote:'blockquote',hr:'hr'}[type];
 const editor=$('#visual-editor');const blocks=editor.querySelectorAll(selector);if(blocks.length)showBlockInspector(blocks[blocks.length-1]);
}
function insertBlock(type){
 const el=$('#visual-editor');if(!el)return;
 if(type==='image'){beginPendingImage();$('#body-image-file')?.click();return;}if(type==='html'){insertHtmlEmbed();return;}
 el.focus();
 if(type==='bold'||type==='italic'){document.execCommand(type==='bold'?'bold':'italic');}
 else if(type==='link'){const url=prompt('リンク先URLを入力してください','https://');if(url){el.focus();document.execCommand('createLink',false,url);}}
 else {const html={h2:'<h2>見出し</h2>',h3:'<h3>小見出し</h3>',quote:'<blockquote><p>引用文を入力</p></blockquote>',ul:'<ul><li>リスト項目</li><li>リスト項目</li></ul>',hr:'<hr><p><br></p>'}[type];if(html)document.execCommand('insertHTML',false,html);}
 refreshEditorToc(el);if(type==='hr'){const lines=el.querySelectorAll('hr');if(lines.length)showBlockInspector(lines[lines.length-1]);}
 markChanged();updateCounts();
}
function htmlToMarkdown(root){
 const inline=n=>{if(n.nodeType===3)return n.nodeValue.replace(/\s+/g,' ');if(n.nodeType!==1)return '';const tag=n.tagName.toLowerCase(),v=[...n.childNodes].map(inline).join('');if(tag==='strong'||tag==='b')return '**'+v+'**';if(tag==='em'||tag==='i')return '*'+v+'*';if(tag==='code')return '`'+v+'`';if(tag==='del'||tag==='s'||tag==='strike')return '~~'+v+'~~';if(tag==='u')return '<u>'+v+'</u>';if(tag==='a')return '['+v+']('+n.getAttribute('href')+')';if(tag==='img'){return n.outerHTML;}if(tag==='br')return '\n';return v;};
 const listMarkdown=(list,depth=0)=>[...list.children].filter(item=>item.tagName==='LI').map((item,index)=>{const nested=[...item.children].filter(child=>child.tagName==='UL'||child.tagName==='OL');const text=[...item.childNodes].filter(child=>!(child.nodeType===1&&(child.tagName==='UL'||child.tagName==='OL'))).map(inline).join('').trim();const prefix=list.tagName==='UL'?'- ':(index+1)+'. ';const children=nested.map(child=>listMarkdown(child,depth+1)).join('\n');return '  '.repeat(depth)+prefix+text+(children?'\n'+children:'');}).join('\n');
 const block=n=>{if(n.nodeType===3)return n.nodeValue.trim();if(n.nodeType!==1)return '';const tag=n.tagName.toLowerCase(),children=[...n.childNodes];if(n.matches?.('.article-callout,.article-info-box,.article-map,.article-html-embed,.article-button-wrap,.article-balloon,.article-linkcard,.article-faq,.article-columns,.article-toc')||tag==='table'){const clone=n.cloneNode(true);clone.querySelectorAll('.block-select-handle').forEach(button=>button.remove());return clone.outerHTML;}if(tag==='h2'||tag==='h3'){if(n.id)return '<'+tag+' id="'+esc(n.id)+'">'+n.innerHTML+'</'+tag+'>';return '#'.repeat(Number(tag[1]))+' '+children.map(inline).join('').trim();}if(tag==='h1')return '# '+children.map(inline).join('').trim();if(tag==='p')return children.map(inline).join('').trim();if(tag==='blockquote')return children.map(block).join('\n').split('\n').map(x=>'> '+x).join('\n');if(tag==='ul'||tag==='ol')return listMarkdown(n);if(tag==='img')return inline(n);if(tag==='hr')return '---';return children.map(block).filter(Boolean).join('\n\n');};
 return [...root.childNodes].map(block).filter(Boolean).join('\n\n').replace(/\n{3,}/g,'\n\n').trim();
}
function readForm(){const a=S.article,dateInput=$('#date'),publishedAt=dateInput?dateInput.value:(a.publishedAt||'');return{...a,title:$('#title').value.trim(),slug:($('#slug-side')?.value??a.slug).trim().replace(/[^\p{L}\p{N}_-]/gu,'-').replace(/-+/g,'-').replace(/^-|-$/g,'').slice(0,100),publishedAt,area:$('#area')?.value||a.area||'熊本県内全域',genres:[...($('#genre-options')?.querySelectorAll('input[name=genre]:checked')||[])].map(x=>x.value),thumbnail:$('#thumbnail')?.value.trim()??a.thumbnail,description:$('#description')?.value.trim()??a.description,draft:dateInput?!publishedAt:(a.draft===true),content:htmlToMarkdown($('#visual-editor'))};}
function preview(){const a=readForm();S.article={...S.article,...a};S.preview=true;$('#heading').textContent='プレビュー';$('#body').className='preview-shell';$('#body').innerHTML='<div class="editor-topbar"><button id="return" class="btn">← 編集に戻る</button><span class="save-state">公開サイトと同じCSSでプレビュー</span><span id="editor-lock-status" class="save-state">'+(S.editorLock?'編集中ロック取得済み':'新規記事：保存時にロック取得')+'</span><button id="savePreview" class="btn primary" '+(S.editorLockLost||S.conflictRecovery?'disabled':'')+'>GitHubに保存</button></div><iframe id="preview-frame" title="公開サイトのプレビュー" class="public-preview-frame"></iframe>';const previewDocument=new DOMParser().parseFromString(sanitizeArticleContent(marked.parse(a.content)),'text/html');refreshEditorToc(previewDocument.body);const content=previewDocument.body.innerHTML;const thumb=a.thumbnail?(a.thumbnail.startsWith('http')?a.thumbnail:siteImageUrl(a.thumbnail)):'';const doc='<!doctype html><html lang="ja"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="https://kumarismweb.github.io/kumarism/"><link rel="stylesheet" href="styles/site.css?v=20261207-6"><style>body{margin:0}.article-layout{width:min(820px,calc(100% - 32px));display:block;margin:28px auto 60px}.article-panel{padding:clamp(20px,3vw,36px)}.article-content{font-size:16px;line-height:2.05}.article-content h2{margin:2.2em 0 1em;padding:.35em .65em;border-left:4px solid #3288b8;border-radius:8px;background:#eaf5fb;color:#2b3d4b;font-size:1.45em;line-height:1.55;scroll-margin-top:1.5rem}.article-content h3{margin:1.8em 0 .8em;color:#246f9b;font-size:1.2em;line-height:1.6;scroll-margin-top:1.5rem}.article-content [id]{scroll-margin-top:1.5rem}.article-content .article-map{position:relative;width:min(100%,640px);max-width:640px;aspect-ratio:16/9;max-height:360px;margin:1.5em auto;overflow:hidden;border-radius:8px;background:#edf3f7;border:1px solid #dce5eb}.article-content .article-map iframe{position:absolute;inset:0;width:100%;height:100%;border:0}.article-content .article-map-link{display:block;width:max-content;max-width:100%;margin:0 auto 1em;font-size:12px}</style></head><body><main class="article-layout"><article class="article-panel"><header class="article-heading"><span class="page-kicker">'+esc(a.area||'熊本県内全域')+'</span><h1>'+esc(a.title)+'</h1>'+(thumb?'<img class="article-thumbnail" src="'+esc(thumb)+'" alt="'+esc(a.title)+'">':'')+'</header><div class="content article-content">'+content+'</div></article></main></body></html>';$('#preview-frame').srcdoc=doc;$('#return').onclick=()=>{S.preview=false;$('#heading').textContent=S.article?.slug?'投稿を編集':'新規投稿';$('#body').className='editor-shell';renderEditor();};$('#savePreview').onclick=()=>save(a);}async function unpublishArticle(){if(!S.article?.slug)return;if(!confirm('この記事を公開サイトから取り下げ、下書きに戻しますか？\n記事データは削除されません。'))return;const date=$('#date');if(date)date.value='';const a=readForm();a.publishedAt='';a.draft=true;a._publishImmediately=false;await save(a);}
async function publishNow(){if(!S.article)return;const a=readForm();if(!confirm('この記事を今すぐ公開しますか？\n公開状態でGitHubに保存し、サイト更新を待ちます。'))return;a.publishedAt=localDateTimeCurrent();a.draft=false;a._publishImmediately=true;await save(a);}
async function save(a=readForm()){
 if(S.conflictRecovery){alert('このバックアップは別の更新が保存される前の旧版です。上書き事故を防ぐため、この画面からGitHubへ保存できません。本文をコピーして最新記事へ反映してください。');return;}
 if(!a.title||!a.slug||!a.content)return alert('タイトル・スラッグ・本文を入力してください');
 if(a._publishImmediately){a.publishedAt=localDateTimeCurrent();a.draft=false;}
 else if(a.draft===true){a.publishedAt='';a.draft=true;}
 else if(a.publishedAt){
  const timestamp=new Date(storedDateTime(a.publishedAt)).getTime();
  const unchangedExistingDate=a._originalDraft===false&&a._originalPublishedAt===a.publishedAt;
  if(!Number.isFinite(timestamp)||timestamp<=Date.now()&&!unchangedExistingDate)return alert('予約投稿には現在より後の日時を指定してください。');
  a.draft=false;
 }else if(a._originalDraft===false){
  // Existing published articles without a publishedAt value must remain published on ordinary save.
  a.draft=false;
 }else a.draft=true;
 try{
  if(!S.editorLock||S.editorLock.slug!==a.slug){const acquired=await acquireEditorLock(a.slug);if(!acquired.ok){alert('この記事は現在 '+(acquired.owner.login||'別のユーザー')+' が編集中のため保存できません。');return;}}
  if(!await renewEditorLock()){alert('編集ロックを確認できないため保存を中止しました。編集中の内容は画面に残しています。');return;}
  const path=pathFor(a.slug);
  const expectedSha=(a.slug===(a._originalSlug||'')?a.sha:null)||null;
  let current=null;
  try{current=await api(path);}
  catch(e){if(!String(e.message).includes('Not Found'))throw e;}
  if(expectedSha&&!current){
   alert('保存を中止しました。この記事は編集中にGitHub上から削除されています。編集中の内容はこの画面に残しています。投稿一覧から最新状態を確認してください。');
   return;
  }
  if(!expectedSha&&current){
   alert('保存を中止しました。同じスラッグの記事が既に存在します。投稿一覧を更新して、既存記事を開き直してください。');
   return;
  }
  if(expectedSha&&current.sha!==expectedSha){
   alert('更新競合を検出したため保存を中止しました。この記事は編集中に別の更新が行われています。編集中の内容はこの画面に残しています。内容をコピーしてから最新記事を開き直し、必要な変更を反映してください。');
   return;
  }
  const body={message:(expectedSha?'CMS: update ':'CMS: create ')+a.slug,content:encode(frontmatter(a))};
  if(expectedSha)body.sha=expectedSha;
  const saved=await api(path,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  a.sha=saved.content?.sha||expectedSha;
  if(S.backupTimer)clearTimeout(S.backupTimer);S.backupTimer=null;if(S.backupKey)localStorage.removeItem(S.backupKey);
  S.dirty=false;S.baseline=null;
  const deletedSlugs=JSON.parse(localStorage.getItem(DELETED_SLUGS_KEY)||'[]').filter(slug=>slug!==a.slug);
  localStorage.setItem(DELETED_SLUGS_KEY,JSON.stringify(deletedSlugs));
  alert(a._publishImmediately?'今すぐ公開する設定で保存しました。サイトの再ビルド後に反映されます。':a.draft?'下書きを保存しました。':(new Date(storedDateTime(a.publishedAt)).getTime()>Date.now()?'予約投稿として保存しました。指定時刻から通常1時間以内に公開されます。':'公開済み記事を保存しました。サイトの再ビルド後に反映されます。'));
  S.article={...a};await releaseEditorLock();await listPosts(a);
 }catch(e){alert('保存失敗：'+e.message);}
}
async function remove(){
 if(!S.article?.slug||!confirm('この記事をGitHubから削除しますか？'))return;
 const slug=S.article.slug,expectedSha=S.article.sha;
 if(!expectedSha)return alert('記事の読み込み時の更新情報がありません。投稿一覧から開き直してください。');
 try{
  if(!await renewEditorLock())return alert('編集ロックを確認できないため削除を中止しました。');
  const p=pathFor(slug),latest=await api(p);
  if(latest.sha!==expectedSha)return alert('削除を中止しました。この記事は編集中に別の更新が行われています。最新記事を確認してから、必要なら再度削除してください。');
  await api(p,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:'CMS: delete '+slug,sha:expectedSha})});
  const deletedSlugs=JSON.parse(localStorage.getItem(DELETED_SLUGS_KEY)||'[]');
  if(!deletedSlugs.includes(slug))deletedSlugs.push(slug);
  localStorage.setItem(DELETED_SLUGS_KEY,JSON.stringify(deletedSlugs));
  alert('削除しました。この記事は一覧から直ちに非表示になります。公開サイトからの削除は自動ビルド後に反映されます。');
  await releaseEditorLock();await listPosts();
 }catch(e){alert('削除失敗：'+e.message);}
}


const LOCK_REGISTRY_PATH='/repos/'+REPO+'/contents/src/content/.editor-locks.json';
function sameEditorLogin(a,b){return !!a&&!!b&&String(a).trim().toLowerCase()===String(b).trim().toLowerCase();}
const EDITOR_LOCK_TTL=7*60*1000,EDITOR_LOCK_HEARTBEAT=2*60*1000,EDITOR_LOCK_POLL=20000;
const EDITOR_SESSION_ID=(()=>{try{return crypto.randomUUID();}catch{return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);}})();
async function readEditorLockRegistry(){
 const d=await api(LOCK_REGISTRY_PATH);
 const parsed=JSON.parse(decode(d.content));
 return {sha:d.sha,locks:parsed&&parsed.locks&&typeof parsed.locks==='object'?parsed.locks:{}};
}
async function mutateEditorLockRegistry(mutator){
 const maxAttempts=8;
 for(let attempt=0;attempt<maxAttempts;attempt++){
  const current=await readEditorLockRegistry();
  const result=mutator({...current.locks});
  if(!result.write)return result.value;
  const body={message:'CMS: '+result.message,content:encode(JSON.stringify({locks:result.locks},null,2)+'\n'),sha:current.sha};
  try{await api(LOCK_REGISTRY_PATH,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return result.value;}
  catch(e){
   const conflict=/sha|conflict|does not match|reference|already exists/i.test(String(e.message));
   if(!conflict||attempt===maxAttempts-1)throw e;
   // Another editor or heartbeat updated the registry after our GET.
   // Back off before a cache-busted GET so the next attempt uses the latest SHA.
   await new Promise(resolve=>setTimeout(resolve,150*Math.pow(2,Math.min(attempt,4))+Math.floor(Math.random()*100)));
  }
 }
 throw Error('編集ロックの更新が競合しました。最新状態を再取得しても更新できませんでした。少し待ってから再試行してください。');
}
async function acquireEditorLock(slug){
 const now=Date.now(),previous=S.editorLock;
 const result=await mutateEditorLockRegistry(locks=>{
  const existing=locks[slug];
  if(existing&&Number(existing.expiresAt)>now&&!sameEditorLogin(existing.login,S.login))
   return {write:false,value:{ok:false,owner:existing}};
  const lock={login:S.login||'不明なユーザー',sessionId:EDITOR_SESSION_ID,updatedAt:new Date(now).toISOString(),expiresAt:now+EDITOR_LOCK_TTL};
  locks[slug]=lock;
  return {write:true,locks,message:'acquire editor lock '+slug,value:{ok:true,lock}};
 });
 if(!result.ok)return result;
 S.editorLock={slug,...result.lock};
 S.editorLockLost=false;
 startEditorLockHeartbeat();
 if(previous&&previous.slug!==slug)await releaseEditorLock(previous);
 return result;
}
async function renewEditorLock(){
 const current=S.editorLock;
 if(!current||S.editorLockLost)return false;
 const now=Date.now();
 try{
  const renewed=await mutateEditorLockRegistry(locks=>{
   const existing=locks[current.slug];
   if(!existing||!sameEditorLogin(existing.login,current.login))return {write:false,value:false};
   const lock={...existing,login:S.login||existing.login,sessionId:EDITOR_SESSION_ID,updatedAt:new Date(now).toISOString(),expiresAt:now+EDITOR_LOCK_TTL};
   locks[current.slug]=lock;
   return {write:true,locks,message:'renew editor lock '+current.slug,value:lock};
  });
  if(!renewed){markEditorLockLost();return false;}
  S.editorLock={slug:current.slug,...renewed};
  return true;
 }catch(e){markEditorLockLost();console.error('Editor lock renewal failed:',e);return false;}
}
function markEditorLockLost(){
 S.editorLockLost=true;
 const status=$('#editor-lock-status');
 if(status)status.textContent='編集ロックを確認できません。保存は停止しています。';
 const saveButton=$('#save');if(saveButton)saveButton.disabled=true;
 const previewSave=$('#savePreview');if(previewSave)previewSave.disabled=true;
}
function startEditorLockHeartbeat(){
 if(S.editorLockTimer)clearInterval(S.editorLockTimer);
 S.editorLockTimer=setInterval(()=>{renewEditorLock();},EDITOR_LOCK_HEARTBEAT);
}
async function releaseEditorLock(lock=S.editorLock){
 if(!lock)return;
 if(lock===S.editorLock||lock.slug===S.editorLock?.slug){
  if(S.editorLockTimer)clearInterval(S.editorLockTimer);
  S.editorLockTimer=null;
 }
 try{
  await mutateEditorLockRegistry(locks=>{
   const existing=locks[lock.slug];
   if(!existing||!sameEditorLogin(existing.login,lock.login))return {write:false,value:false};
   delete locks[lock.slug];
   return {write:true,locks,message:'release editor lock '+lock.slug,value:true};
  });
 }catch(e){console.warn('Editor lock release deferred until lease expiry:',e);}
 if(lock===S.editorLock||lock.slug===S.editorLock?.slug){S.editorLock=null;S.editorLockLost=false;}
}
async function loadEditorLockStatuses(){
 const registry=await readEditorLockRegistry(),now=Date.now(),active={};
 for(const [slug,lock] of Object.entries(registry.locks))if(Number(lock.expiresAt)>now)active[slug]=lock;
 return active;
}

const TAXONOMY_PATH='/repos/'+REPO+'/contents/src/content/taxonomies.json';
async function loadTaxonomies(){try{const d=await api(TAXONOMY_PATH);S.taxonomySha=d.sha;const data=JSON.parse(decode(d.content));S.taxonomies={categories:Array.isArray(data.categories)&&data.categories.length?data.categories:AREA_OPTIONS,genres:Array.isArray(data.genres)&&data.genres.length?data.genres:GENRES};}catch(e){S.taxonomySha=null;S.taxonomies={categories:[...AREA_OPTIONS],genres:[...GENRES]};}}
async function manageTaxonomy(kind){const editing=document.body.classList.contains('editing-post');if(editing)syncArticleFromEditor();const title=kind==='categories'?'カテゴリー':'ジャンル';const current=S.taxonomies[kind];const input=prompt(title+'の一覧を編集してください。1行に1項目ずつ入力します。',current.join('\n'));if(input===null)return;const values=[...new Set(input.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];if(!values.length)return alert(title+'は1つ以上必要です。');const next={...S.taxonomies,[kind]:values};try{const body={message:'CMS: update '+title+' taxonomy',content:encode(JSON.stringify(next,null,2)+'\n')};if(S.taxonomySha)body.sha=S.taxonomySha;const saved=await api(TAXONOMY_PATH,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});S.taxonomySha=saved.content.sha;S.taxonomies=next;if(editing&&kind==='categories'&&!values.includes(S.article.area))S.article.area=values[0];if(editing&&kind==='genres')S.article.genres=(S.article.genres||[]).filter(x=>values.includes(x));if(editing)renderEditor();else await listPosts();alert(title+'をGitHubに保存しました。');}catch(e){alert(title+'の保存に失敗しました：'+e.message);}}
function settings(){
 $('#heading').textContent='接続設定';$('#new').hidden=true;$('#body').innerHTML='<h2>GitHub接続</h2><p>接続アカウント：<b>@'+esc(S.login)+'</b></p><p>保存先：<b>'+REPO+'/'+FOLDER+'</b></p><p class="muted">トークンはこのタブを閉じると破棄されます。別のトークンに切り替える場合はログアウトしてください。</p><button id="back" class="btn">投稿一覧へ戻る</button>';$('#back').onclick=listPosts;}

function insertHtmlEmbed(){const raw=prompt('埋め込みHTMLを貼り付けてください。Googleマップの場合は「地図を共有」→「地図を埋め込む」→「HTMLをコピー」で取得できます。','<iframe src="https://www.google.com/maps/embed?pb=..." width="600" height="450" style="border:0" allowfullscreen loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>');if(!raw)return;const safe=sanitizeArticleContent(raw);if(!safe.trim())return alert('安全に表示できるHTMLがありません。iframeはGoogleマップ等の対応サービスに限ります。');const doc=new DOMParser().parseFromString(safe,'text/html');const frame=doc.querySelector('iframe');if(!frame)return alert('対応するiframeが見つかりません。Googleマップの「地図を埋め込む」HTMLを貼り付けてください。');const wrap=document.createElement('div');wrap.className='article-html-embed';wrap.setAttribute('contenteditable','false');wrap.innerHTML=doc.body.innerHTML;const iframe=wrap.querySelector('iframe');iframe.removeAttribute('width');iframe.style.width='100%';iframe.style.height=(Number.parseInt(iframe.getAttribute('height')||'450',10)||450)+'px';iframe.style.maxWidth='100%';iframe.style.border='0';insertHtmlAtCursor(wrap.outerHTML+'<p><br></p>');const editor=$('#visual-editor'),items=editor.querySelectorAll('.article-html-embed');if(items.length)showBlockInspector(items[items.length-1]);}
function insertGoogleMapAtCursor(url){const editor=$('#visual-editor');if(!editor) return;const html=makeGoogleMapBlock(url);editor.focus();let range=savedEditorRange;if(!range||!editor.contains(range.commonAncestorContainer)){range=document.createRange();range.selectNodeContents(editor);range.collapse(false);}let anchor=range.commonAncestorContainer.nodeType===1?range.commonAncestorContainer:range.commonAncestorContainer.parentElement;const paragraph=anchor?.closest('p');if(paragraph&&editor.contains(paragraph)){range=document.createRange();range.setStartAfter(paragraph);range.collapse(true);}else if(anchor&&anchor!==editor){const block=anchor.closest('h1,h2,h3,blockquote,li,div');if(block&&editor.contains(block)&&block!==editor){range=document.createRange();range.setStartAfter(block);range.collapse(true);}}const fragment=range.createContextualFragment(html);const last=fragment.lastChild;range.insertNode(fragment);if(last){const next=document.createRange();next.setStartAfter(last);next.collapse(true);const sel=window.getSelection();sel.removeAllRanges();sel.addRange(next);savedEditorRange=next.cloneRange();}refreshEditorToc(editor);enhanceAtomicBlocks(editor);markChanged();updateCounts();}function makeGoogleMapBlock(raw){const url=String(raw||'').trim();let query='';let u;try{u=new URL(url);}catch{throw Error('URL形式を確認してください');}if(!(u.protocol==='https:'&&(u.hostname==='google.com'||u.hostname.endsWith('.google.com')||u.hostname==='google.co.jp'||u.hostname.endsWith('.google.co.jp')||u.hostname==='maps.app.goo.gl'||u.hostname==='goo.gl')))throw Error('Googleマップの共有リンクを入力してください');if(u.pathname.includes('/maps/embed')){return '<div class="article-map" contenteditable="false" data-map-url="'+esc(url)+'"><iframe src="'+esc(url)+'" title="Googleマップ" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe></div><p><a class="article-map-link" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Googleマップで開く ↗</a></p><p><br></p>';}query=u.searchParams.get('q')||u.searchParams.get('query')||'';if(!query){const part=u.pathname.split('/place/')[1]?.split('/')[0];if(part)query=decodeURIComponent(part.split('+').join(' '));}if(!query){const coords=u.pathname.match(/@(-?[0-9.]+),(-?[0-9.]+)/);if(coords)query=coords[1]+','+coords[2];}if(!query&&u.hostname!=='maps.app.goo.gl'&&u.hostname!=='goo.gl')query=u.pathname.split('/').filter(Boolean).filter(x=>x!=='maps').join(' ').trim();if(!query)throw Error('短縮URLだけでは地図の場所を特定できません。場所の名前、またはGoogleマップの通常URLを入力してください。');const embed='https://www.google.com/maps?q='+encodeURIComponent(query)+'&output=embed';return '<div class="article-map" contenteditable="false" data-map-url="'+esc(url)+'"><iframe src="'+esc(embed)+'" title="Googleマップ" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe></div><p><a class="article-map-link" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Googleマップで開く ↗</a></p><p><br></p>';}function applyGoogleMap(block,raw){try{const html=makeGoogleMapBlock(raw),doc=new DOMParser().parseFromString(html,'text/html'),replacement=doc.querySelector('.article-map');block.dataset.mapUrl=replacement.dataset.mapUrl;const frame=replacement.querySelector('iframe');let current=block.querySelector('iframe');if(!current){current=document.createElement('iframe');block.append(current);}current.src=frame.src;current.title='Googleマップ';current.loading='lazy';const link=block.parentElement.querySelector('.article-map-link');if(link)link.href=raw;}catch(e){alert('Googleマップのリンクを確認してください：'+e.message);}}
async function openMediaPicker(mode='thumbnail'){try{const response=await fetch(SITE_DATA_BASE+'media-library.json?build=20261223-unified-branch',{cache:'no-store'});if(!response.ok)throw Error('メディア一覧を取得できません（HTTP '+response.status+'）');let images=await response.json();if(!Array.isArray(images))throw Error('メディア一覧の形式が正しくありません');const modal=document.createElement('div');modal.className='media-modal';modal.id='media-modal';modal.innerHTML='<div class="media-dialog"><div class="media-dialog-head"><strong>メディアライブラリ</strong><button type="button" class="icon-btn" id="media-close">×</button></div><p class="setting-note">既存のWordPress移行画像とアップロード済み画像を検索・再利用できます。</p><input id="media-search" type="search" placeholder="ファイル名で検索"><div id="media-grid" class="media-grid"></div><div class="media-dialog-foot"><label class="btn small">新しい画像をアップロード<input id="media-upload-file" type="file" accept="image/jpeg,image/png,image/gif,image/webp" hidden></label><span id="media-result-count" class="muted"></span></div></div>';$('#body').append(modal);const grid=$('#media-grid');const draw=()=>{const q=$('#media-search').value.trim().toLowerCase();const found=images.filter(f=>(f.name+' '+f.path).toLowerCase().includes(q));const shown=found.slice(0,100);grid.innerHTML=shown.length?shown.map(f=>'<button type="button" class="media-item" data-media-use="'+esc(f.path)+'"><img loading="lazy" src="'+esc(siteImageUrl(f.path))+'" alt=""><span>'+esc(f.name)+'</span></button>').join(''):'<p>該当する画像がありません。</p>';$('#media-result-count').textContent=found.length+'件中 '+shown.length+'件を表示';grid.querySelectorAll('[data-media-use]').forEach(button=>button.onclick=()=>{const path=button.dataset.mediaUse;if(mode==='thumbnail'){const input=$('#thumbnail');if(input){input.value=path;input.dispatchEvent(new Event('input',{bubbles:true}));renderSidebarThumbnail(path);markChanged();}}else{insertHtmlAtCursor('<img src="'+esc(siteImageUrl(path))+'" data-markdown-src="'+esc(path)+'" alt="">');markChanged();updateCounts();}modal.remove();});};$('#media-close').onclick=()=>modal.remove();$('#media-search').oninput=draw;draw();$('#media-upload-file').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;try{setUploadStatus('画像をアップロードしています…');const path=await uploadImage(file);images.unshift({path,name:path.split('/').pop(),size:file.size});$('#media-search').value=path.split('/').pop();draw();setUploadStatus('画像をアップロードしました');}catch(err){alert('アップロードに失敗しました：'+err.message);}finally{e.target.value='';}};}catch(e){alert('メディアライブラリを読み込めません：'+e.message);}}
async function logout(){if(!confirmIfDirty())return;await releaseEditorLock();if(S.lockListTimer)clearInterval(S.lockListTimer);if(S.deployStatusTimer)clearInterval(S.deployStatusTimer);sessionStorage.removeItem('km_github_token');S.token='';S.login='';login();}
if(S.token)dashboard();else login();
