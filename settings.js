/* V2 Settings: a full page in the iPhone style. A grouped list (Account, General, Workouts, Food, Devices, Privacy, About)
   with search on top; each group slides in from the right, and a swipe from the left edge (or the Back button) goes back.
   The controls inside each group are the same ones the old Settings sheet had, so every data-a action still works.
   It sits under the sheet layer (z 9 < scrim 10), so a sheet opened from Settings (PIN, AI key, guides) appears on top.
   settingsSheet(group) opens it; refreshSettings() and closing any sheet redraw what is showing. */
(()=>{const st=document.createElement('style');st.textContent=`
#setpage{position:absolute;inset:0;z-index:9;display:none;overflow:hidden;background:var(--bg);touch-action:pan-y}
#setpage.on{display:block}
.sp-pane{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;background:var(--bg);
  padding:calc(env(safe-area-inset-top) + 8px) max(16px,env(safe-area-inset-right)) calc(var(--sab) + 40px) max(16px,env(safe-area-inset-left));will-change:transform}
#sp-det{display:none;box-shadow:-12px 0 30px rgb(0 0 0 / .35)}
#setpage.det #sp-det{display:block}
.sp-bar{display:flex;align-items:center;justify-content:space-between;min-height:44px;margin:0 -8px}
.sp-bar button{min-height:44px;min-width:44px;padding:0 8px;display:inline-flex;align-items:center;gap:2px;font-size:17px;font-weight:600;color:var(--blue)}
.sp-bar button svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.sp-title{font-family:var(--display);font-size:32px;font-weight:900;letter-spacing:-.4px;line-height:1.1;margin:2px 4px 14px;text-wrap:balance}
.sp-search{display:flex;align-items:center;gap:8px;min-height:44px;padding:0 12px;border-radius:12px;background:var(--surface-2);margin-bottom:22px}
.sp-search svg{width:18px;height:18px;flex:none;fill:none;stroke:var(--ink-3);stroke-width:2.2;stroke-linecap:round}
.sp-search input{flex:1;min-width:0;border:0;background:transparent;padding:10px 0;font-size:17px;color:var(--ink);outline:0;box-shadow:none;min-height:0}
.sp-search input::-webkit-search-cancel-button{-webkit-appearance:none}
.sp-x{min-width:32px;min-height:32px;border-radius:999px;color:var(--ink-3);font-size:15px}
.sp-group{background:var(--surface);border-radius:14px;overflow:hidden;margin-bottom:22px}
.sp-row{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;padding:8px 14px;text-align:left;position:relative}
.sp-row+.sp-row::before{content:"";position:absolute;top:0;right:0;left:58px;border-top:1px solid var(--sep)}
.sp-row:active{background:var(--surface-2)}
.sp-ic{width:32px;height:32px;flex:none;border-radius:9px;display:grid;place-items:center;background:var(--surface-3)}
.sp-ic svg{width:19px;height:19px;fill:none;stroke:var(--ink);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.sp-l{flex:1;min-width:0;font-size:17px;font-weight:600;line-height:1.25}
.sp-l small{display:block;font-size:13px;font-weight:400;color:var(--ink-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sp-chev{width:14px;height:14px;flex:none;fill:none;stroke:var(--ink-3);stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
.sp-cap{font-size:13px;font-weight:600;color:var(--ink-2);text-transform:uppercase;letter-spacing:.4px;margin:0 14px 7px}
.sp-card{background:var(--surface);border-radius:14px;padding:16px;margin-bottom:22px;--ir:10px}
.sp-card .tile{background:var(--surface-2);border-color:transparent}
.sp-sub{font-size:13px;font-weight:600;color:var(--ink-2);text-transform:uppercase;letter-spacing:.4px;margin-top:8px}
.sp-off{display:none!important}
.sp-none{text-align:center;color:var(--ink-2);padding:30px 10px}
#setpage.anim .sp-pane,#setpage.anim{transition:transform .28s var(--ease-sheet)}
#setpage.out .sp-pane,#setpage.out{transition-duration:.22s}
html.calm #setpage.anim .sp-pane,html.calm #setpage.anim{transition:none}
`;document.head.appendChild(st)})();

const SP_ICON={account:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',general:ICON.settings,workouts:ICON.train,food:ICON.food,
  devices:'<rect x="7" y="6" width="10" height="12" rx="3"/><path d="M9 6l.6-3h4.8l.6 3M9 18l.6 3h4.8l.6-3"/>',
  privacy:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',about:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  report:'<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'};
const SP_LABEL={account:'Account',general:'General',workouts:'Workouts',food:'Food',devices:'Devices',privacy:'Privacy',about:'About'};
/* the root list: iPhone Settings puts the account first, then everyday settings, then the rest */
const SP_GROUPS=[['account'],['general','workouts','food'],['devices','privacy'],['about']];
/* extra words a search should find each group by (the words on the controls themselves are searched too) */
const SP_KW={general:'general units kg lb pounds kilograms sex male female standards accessibility text size font motion animation contrast haptics vibration effects blur battery display',
  workouts:'workouts training rest timer sets reps rir coach',food:'food nutrition calories kcal kj kilojoules energy water macros protein targets ai gemini key',
  devices:'devices apple watch health scale shortcuts home screen install icon reminders notifications',account:'account sign in login email password sync cloud user id',
  privacy:'privacy security pin lock face id fingerprint encryption encrypted photos backup export restore import hevy csv wipe',
  about:'about version update updates patch notes terms licences licenses sources welcome guide debug report problem bug feedback'};
/* old tab names (links from other screens and the welcome guide) map to the new groups */
const SP_OLD={access:'general',security:'privacy',data:'privacy'};
const spNorm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const SP={open:false,g:null,q:''};

function spBodies(){
  const vault=cloudState!=='synced'?'<div class="tile small">Sign in under Account to back up progress photos. They are encrypted before upload.</div>':vaultKey?'<div class="tile small">Progress photos are encrypted on this device before upload. Only your password can unlock them.</div>':'<div class="tile stack"><div class="small">Photo encryption is off on this device, so photos are not uploaded yet. Enter your account password to switch it on.</div><div class="row"><input type="password" autocomplete="current-password" id="vault-pw" placeholder="Account password"><button class="btn sm" data-a="vault-on">Turn on</button></div></div>';
  const sync={off:'<div class="tile small">Your data is saved on this phone. Cloud sync is not set up yet, so export a backup now and then.</div>',
    connecting:'<div class="tile small">Connecting to cloud sync…</div>',
    error:'<div class="tile small">Cloud sync cannot connect right now. Changes are kept on this device and sync when you are back online. <button class="info" data-a="sync-now">Try again</button></div>',
    signedout:'<div class="tile stack"><div class="small muted">Sign in to sync between your phone and computer. Use the same email and password on each device.</div><input type="text" inputmode="email" autocomplete="email" autocapitalize="off" id="au-email" placeholder="Email"><input type="password" autocomplete="current-password" id="au-pass" placeholder="Password"><div class="tick small"><div role="button" tabindex="0" class="check" id="au-terms" data-a="terms-tick" aria-pressed="false" aria-label="I agree to the terms of use"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><span>New here? Tick to agree to the <button class="info" data-a="terms">terms of use</button> before creating an account.</span></div><div class="row"><button class="btn sm" style="flex:1" data-a="signin">Sign in</button><button class="btn sm" style="flex:1" data-a="signup">Create account</button></div><button class="info" data-a="forgot">Forgot password</button></div>',
    blocked:blockReason==='verify'?`<div class="tile stack"><div class="small">Almost there. Open the verification email sent to ${esc(fbUser&&fbUser.email||'your address')} and tap its link. Until then your data stays on this device.</div><div class="row"><button class="btn sm" style="flex:1" data-a="verify-check">I have verified</button><button class="btn sm" style="flex:1" data-a="verify-resend">Resend email</button></div><button class="info" data-a="signout">Sign out</button></div>`:`<div class="tile stack"><div class="small">${esc(fbUser&&fbUser.email||'This address')} is not on the invite list yet. Ask the person who shared Apex with you to add it. Until then your data stays on this device.</div><div class="row"><button class="btn sm" style="flex:1" data-a="sync-now">Try again</button><button class="btn sm" style="flex:1" data-a="signout">Sign out</button></div></div>`,
    synced:`<div class="tile small row between"><span style="min-width:0;overflow-wrap:anywhere">Syncing as ${esc(fbUser&&fbUser.email||'')}</span><button class="btn sm" data-a="signout">Sign out</button></div>
    ${isOwner?'<button class="btn block" data-a="invites">Invite friends</button>':''}`}[cloudState];
  const acct=fbUser?`<div class="tile small row between"><span style="min-width:0;overflow-wrap:anywhere">Your user ID<br><span class="muted num">${esc(fbUser.uid)}</span></span><button class="btn sm" data-a="copy-uid">Copy</button></div>`:'';
  const seg=(k,opts)=>`<div class="seg">${opts.map(o=>`<button data-a="set" data-k="${k}" data-v="${o[0]}" class="${String(S.settings[k])===String(o[0])?'on':''}">${o[1]}</button>`).join('')}</div>`;
  const body={
    general:`<div class="row between"><span>Weight units</span>${seg('unit',[['kg','kg'],['lb','lb']])}</div>
      <div class="row between"><span>Rank standards</span>${seg('sex',[['male','Male'],['female','Female']])}</div>
      <div><div style="margin-bottom:8px">Rest timer between sets</div>${seg('rest',[[0,'Off'],[60,'60s'],[90,'90s'],[120,'120s'],[180,'180s']]).replace('class="seg"','class="seg" style="justify-content:space-between"')}</div>${typeof generalExtra==='function'?generalExtra():''}`,
    access:`${(()=>{const u=uiGet(),sw=(k,on,label,sub)=>`<div class="row between" style="gap:12px"><span>${label}<br><span class="small muted">${sub}</span></span><div class="seg" style="flex:none"><button data-a="ui" data-k="${k}" data-v="0" class="${on?'':'on'}">Off</button><button data-a="ui" data-k="${k}" data-v="1" class="${on?'on':''}">On</button></div></div>`;
        return `      <div><div class="row between" style="flex-wrap:wrap;gap:8px"><span>Text size</span><div class="seg">${[['auto','Auto'],['100','Standard'],['112','Large'],['125','Larger']].map(o=>`<button data-a="ui" data-k="text" data-v="${o[0]}" class="${String(u.text)===o[0]?'on':''}">${o[1]}</button>`).join('')}</div></div><div class="small muted" style="margin-top:6px">Auto follows your iPhone's Text Size setting${u.text==='auto'?` (now ${tsAuto()}%)`:''}.</div></div>
      ${sw('calm',u.calm,'Reduce motion','Turns off slides, bounces and count-ups')}
      ${sw('lite',u.lite,'Lite effects','No blur or moving background. Smoother on older phones and easier on the battery')}
      ${sw('hc',u.hc,'High contrast','Solid panels, brighter text and stronger outlines')}
      ${sw('hap',u.hap!==false,'Haptics','Taps and ticks you can feel')}
      <div class="small muted">These five apply to this device only.</div>`})()}`,
    devices:`<div class="tile small row between"><span>Start workouts on Apple Watch<br><span class="muted">${watchOn()?'On for this phone':'Off'}</span></span><button class="btn sm" data-a="watch-guide">${watchOn()?'Options':'Set up'}</button></div>
      <div class="tile small row between"><span>${isApp()?'On your Home Screen':'Add Apex to your Home Screen'}</span><button class="btn sm" data-a="install-guide">${isApp()?'Share':'Show me how'}</button></div>
      ${typeof healthRow==='function'?healthRow():''}
      ${typeof devicesExtra==='function'?devicesExtra():''}
      <div class="tile small">Apple Health and other watches cannot connect to a web app directly. The Apple Watch and Apple Health options work through shortcuts.</div>`,
    about:`<div class="tile small row between"><span>Apex ${VERSION}</span><button class="btn sm" data-a="check-update">Check for updates</button></div>
      <div class="tile small row between"><span>What changed in each version</span><button class="btn sm" data-a="notes">Patch notes</button></div>
      <div class="tile small row between"><span>Terms of use</span><button class="btn sm" data-a="terms">Read</button></div>
      <div class="tile small row between"><span>Data sources and licences</span><button class="btn sm" data-a="sources">View</button></div>
      <div class="tile small row between"><span>Welcome guide</span><button class="btn sm" data-a="wl-again">Show again</button></div>
      ${typeof debugRow==='function'?debugRow():''}
      <p class="small muted" style="margin:0;font-size:11px">Screen ${innerWidth}×${innerHeight} of ${screen.width}×${screen.height} · page ${document.documentElement.clientHeight} · fill ${window.vgap||0} · app ${(matchMedia('(display-mode:standalone)').matches||navigator.standalone)?'yes':'no'}</p>`,
    food:typeof nutSettingsRow==='function'?nutSettingsRow():'',
    account:sync+acct+(fbUser?'<button class="btn block danger" data-a="delete-sheet">Delete my account</button>':''),
    security:`<div class="row between"><span>App lock</span><button class="btn sm" data-a="pin-lock">${pinGet()?'On · change':'Set a PIN'}</button></div><div class="tile small">The app lock asks for a PIN when Apex opens and after a minute in the background. It protects this device only.</div>${typeof faceRow==='function'?faceRow():''}${vault}`,
    data:`${typeof backupNote==='function'?backupNote():''}<button class="btn block" data-a="export">Export a backup file</button>
      <button class="btn block" data-a="export-photos">Export a backup with progress photos</button>
      <label class="btn block">Restore from a backup file<input type="file" id="imp-json" accept=".json,application/json" hidden></label>
      <label class="btn block">Import workouts from a Hevy CSV export<input type="file" id="imp-hevy" accept=".csv,text/csv" hidden></label>
      <div class="tile small">A backup file holds your workouts, weigh-ins, food log and settings. The photo version also holds your progress photos, unencrypted, so keep that file somewhere private. Restoring either kind works from the button above.</div>
      <button class="btn block danger" data-a="wipe">Delete all my data</button>`};
  return body}

/* each group's controls, in the order iPhone users expect them */
function spGroupHTML(g){const b=spBodies(),sub=t=>`<div class="sp-sub">${t}</div>`;
  const wkRest=b.general.split('<div><div style="margin-bottom:8px">Rest timer')[1];
  const general=b.general.split('<div><div style="margin-bottom:8px">Rest timer')[0];
  return {account:b.account,
    general:general+sub('Display and accessibility')+b.access,
    workouts:wkRest?'<div><div style="margin-bottom:8px">Rest timer'+wkRest:b.general,
    food:b.food||'<div class="small muted">Food settings appear here once Food has loaded.</div>',
    devices:b.devices,
    privacy:b.security+sub('Backups and data')+b.data,
    about:b.about.replace('<div class="tile small row between"><span>Welcome guide','<div class="tile small row between"><span>Something not working?<br><span class="muted">Tell Asher what happened</span></span><button class="btn sm" data-a="report">Report a problem</button></div><div class="tile small row between"><span>Welcome guide')}[g]||''}
function spSummary(g){try{switch(g){
  case 'account':return fbUser&&fbUser.email?fbUser.email:cloudState==='off'?'Saved on this phone':'Sign in to back up and sync';
  case 'general':return unit()+' · '+(S.settings.sex==='female'?'Female':'Male')+' standards';
  case 'workouts':return 'Rest '+(S.settings.rest?S.settings.rest+'s':'off');
  case 'food':return (typeof isKj==='function'&&isKj()?'kJ':'kcal')+' · water '+((+S.settings.water||2500)/1000)+' L';
  case 'devices':return 'Apple Watch, Health, Home Screen';
  case 'privacy':return (pinGet()?'App lock on':'App lock off')+' · backups';
  case 'about':return 'Apex '+VERSION}}catch(e){}return ''}
const spChev='<svg class="sp-chev" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>';
const spRow=(g,label,sub,a)=>`<button class="sp-row" data-a="${a||'sp-go'}" data-v="${g}"><span class="sp-ic" aria-hidden="true"><svg viewBox="0 0 24 24">${SP_ICON[g]}</svg></span><span class="sp-l">${label}${sub?`<small>${esc(sub)}</small>`:''}</span>${spChev}</button>`;
function spList(){return SP_GROUPS.map(gs=>`<div class="sp-group">${gs.map(g=>spRow(g,SP_LABEL[g],spSummary(g))).join('')}${gs.includes('about')?spRow('report','Report a problem','','report'):''}</div>`).join('')}
/* search shows the matching controls themselves, under their group's name, so a setting can be changed straight from the results */
function spResults(q){const words=spNorm(q).split(' ').filter(Boolean),box=document.getElementById('sp-body');if(!box)return;
  box.innerHTML=withTicks(Object.keys(SP_LABEL).map(g=>`<section data-g="${g}"><div class="sp-cap">${SP_LABEL[g]}</div><div class="sp-card stack">${spGroupHTML(g)}</div></section>`).join(''));
  /* a control shows when its own words match (or the query names its group); a group whose extra keywords match but none of its controls shows as a link to it */
  let any=0;box.querySelectorAll('section').forEach(sec=>{const g=sec.dataset.g,lbl=spNorm(SP_LABEL[g]),kw=spNorm(SP_KW[g]).split(' ');let n=0;
    [...sec.querySelector('.sp-card').children].forEach(el=>{const t=spNorm(el.textContent+' '+[...el.querySelectorAll('input')].map(i=>i.placeholder).join(' '));
      const hit=!el.classList.contains('sp-sub')&&t&&words.every(w=>t.includes(w)||lbl.startsWith(w));el.classList.toggle('sp-off',!hit);if(hit)n++});
    if(!n&&words.every(w=>kw.some(k=>k.startsWith(w))||lbl.startsWith(w))){sec.innerHTML=`<div class="sp-group">${spRow(g,SP_LABEL[g],spSummary(g))}</div>`;n=1}
    sec.classList.toggle('sp-off',!n);any+=n});
  if(!any)box.insertAdjacentHTML('beforeend',`<div class="sp-none">No settings match “${esc(q.trim())}”.</div>`)}
function spRoot(){const r=document.getElementById('sp-root');const top=r.scrollTop;
  r.innerHTML=`<div class="sp-bar"><button data-a="sp-close" aria-label="Back to ${esc(spFrom())}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>${esc(spFrom())}</button><span></span></div><h1 class="sp-title">Settings</h1>
  <label class="sp-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="sp-q" type="search" placeholder="Search settings" autocomplete="off" autocorrect="off" enterkeyhint="search" aria-label="Search settings" value="${esc(SP.q)}">${SP.q?'<button class="sp-x" data-a="sp-clear" aria-label="Clear search">✕</button>':''}</label>
  <div id="sp-body"></div>`;spBody();r.scrollTop=top}
function spBody(){const box=document.getElementById('sp-body');if(!box)return;if(SP.q.trim())spResults(SP.q);else box.innerHTML=spList()}
function spDetail(){const d=document.getElementById('sp-det'),g=SP.g;if(!g)return;const top=d.dataset.g===g?d.scrollTop:0;d.dataset.g=g;
  d.innerHTML=`<div class="sp-bar"><button data-a="sp-back" aria-label="Back to Settings"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>Settings</button><span></span></div><h1 class="sp-title">${SP_LABEL[g]}</h1><div class="sp-card stack">${withTicks(spGroupHTML(g))}</div>`;d.scrollTop=top}
function spEl(){let el=document.getElementById('setpage');if(!el){el=document.createElement('div');el.id='setpage';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Settings');
    el.innerHTML='<div class="sp-pane" id="sp-root"></div><div class="sp-pane" id="sp-det"></div>';document.getElementById('scrim').before(el);spGestures(el)}return el}
const spCalm=()=>document.documentElement.classList.contains('calm');
/* slide a pane (or the whole page) to x px; anim says whether to ease there, done runs once it is there */
function spSlide(el,x,anim,done,out){const pg=spEl();pg.classList.toggle('anim',!!anim);pg.classList.toggle('out',!!out);el.style.transform=x?`translateX(${x}px)`:'';
  const root=document.getElementById('sp-root');if(el.id==='sp-det')root.style.transform=x>=innerWidth?'':`translateX(${-(Math.min(innerWidth,pg.clientWidth)-x)*.3}px)`;
  clearTimeout(spSlide.t);if(done){if(anim&&!spCalm())spSlide.t=setTimeout(done,out?230:290);else done()}}
/* the back button on the main Settings page names the screen it returns to, as iPhone apps do */
const spFrom=()=>(ITEMS[typeof navTab==='function'?navTab():tab]||ITEMS.home).label;
function settingsSheet(g){g=SP_OLD[g]||g;const pg=spEl(),W=pg.clientWidth||innerWidth;if(typeof launcherClose==='function')launcherClose();closeSheet();
  const was=SP.open;SP.open=true;if(!was){SP.q='';spRoot();pg.classList.add('on');pg.style.transform=`translateX(${W}px)`;void pg.offsetWidth;spSlide(pg,0,true,()=>{pg.classList.remove('anim')})}
  else spRoot();
  if(g&&SP_LABEL[g])spGo(g,was);else if(was&&SP.g)spBackPane(true);
  if(typeof andArm==='function')andArm()}
function spGo(g,anim){const pg=spEl(),d=document.getElementById('sp-det'),W=pg.clientWidth||innerWidth;SP.g=g;spDetail();pg.classList.add('det');
  if(anim===false){spSlide(d,0,false);return}d.style.transform=`translateX(${W}px)`;document.getElementById('sp-root').style.transform='';void d.offsetWidth;spSlide(d,0,true,()=>pg.classList.remove('anim'))}
function spBackPane(now){const pg=spEl(),d=document.getElementById('sp-det'),W=pg.clientWidth||innerWidth;const end=()=>{pg.classList.remove('det','anim','out');d.style.transform='';document.getElementById('sp-root').style.transform='';SP.g=null;spBody()};
  if(now){end();return}spSlide(d,W,true,end,true)}
function spClose(now){if(!SP.open)return;const pg=spEl(),W=pg.clientWidth||innerWidth;SP.open=false;const end=()=>{pg.classList.remove('on','det','anim','out');pg.style.transform='';SP.g=null;SP.q='';document.getElementById('sp-det').style.transform='';document.getElementById('sp-root').style.transform='';if(typeof render==='function')render()};
  if(now){end();return}spSlide(pg,W,true,end,true)}
/* Back: a group goes back to the list, the list closes the page. Returns true when it did something (Android's Back asks this). */
function spBack(){if(!SP.open)return false;if(SP.g)spBackPane();else spClose();return true}
const spIsOpen=()=>SP.open;
function spRefresh(){if(!SP.open)return;const a=document.activeElement;if(a&&a.closest&&a.closest('#setpage')&&a.matches('input:not(#sp-q):not(.hx),select'))return; /* never wipe a box someone is typing in */
  if(SP.g)spDetail();spBody()}
/* swipe in from the left edge: the top pane follows the finger and goes back past 40% (or on a flick) */
function spGestures(pg){let ed=null;
  pg.addEventListener('touchstart',e=>{const t=e.touches[0],r=pg.getBoundingClientRect();ed=e.touches.length===1&&t.clientX-r.left<28&&!(typeof andEdge==='function'&&andEdge(t.clientX))?{x:t.clientX,y:t.clientY,on:false,v:0,lx:t.clientX,lt:Date.now(),dx:0}:null},{passive:true});
  pg.addEventListener('touchmove',e=>{if(!ed)return;const t=e.touches[0],dx=t.clientX-ed.x,dy=t.clientY-ed.y,now=Date.now();
    if(!ed.on){if(Math.abs(dx)<8&&Math.abs(dy)<8)return;if(dx>0&&dx>Math.abs(dy)*1.2)ed.on=true;else{ed=null;return}}
    e.preventDefault();if(now>ed.lt){ed.v=ed.v*.4+(t.clientX-ed.lx)/(now-ed.lt)*.6;ed.lx=t.clientX;ed.lt=now}ed.dx=Math.max(0,dx);
    spSlide(SP.g?document.getElementById('sp-det'):pg,ed.dx,false)},{passive:false});
  const end=()=>{if(!ed)return;const d=ed;ed=null;if(!d.on)return;const W=pg.clientWidth||innerWidth,v=Date.now()-d.lt>120?0:d.v,land=d.dx+coast(v),el=SP.g?document.getElementById('sp-det'):pg;
    if(land>W*.4){haptic();if(SP.g)spBackPane();else spClose()}else spSlide(el,0,true,()=>pg.classList.remove('anim'))};
  pg.addEventListener('touchend',end);pg.addEventListener('touchcancel',end)}
/* closing any sheet opened from Settings (PIN, AI key, targets, guides) redraws the page so labels like "On · change" are right */
{const c0=closeSheet;closeSheet=function(){const r=c0.apply(this,arguments);if(SP.open)setTimeout(spRefresh,0);return r}}
document.addEventListener('input',ev=>{if(ev.target&&ev.target.id==='sp-q'){const had=!!SP.q.trim();SP.q=ev.target.value;spBody();const lbl=ev.target.parentElement,x=lbl.querySelector('.sp-x');
  if(SP.q&&!x)lbl.insertAdjacentHTML('beforeend','<button class="sp-x" data-a="sp-clear" aria-label="Clear search">✕</button>');else if(!SP.q&&x)x.remove();if(!had)document.getElementById('sp-root').scrollTop=0}});
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&SP.open&&!document.getElementById('scrim').classList.contains('on'))spBack()});
function settingsAction(a,v){switch(a){
  case 'sp-go':spGo(v);return true;
  case 'sp-back':spBackPane();return true;
  case 'sp-close':spClose();return true;
  case 'sp-clear':{SP.q='';const i=document.getElementById('sp-q');if(i){i.value='';i.focus()}const x=document.querySelector('#setpage .sp-x');if(x)x.remove();spBody();return true}}
  return false}
{const ta=trainAction;trainAction=function(a,v,b){return settingsAction(a,v,b)||ta.apply(this,arguments)}}
