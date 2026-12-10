/* Phase 8 Personalisation: how Apex looks and how you control it, as its own group in Settings (V2).
   Every choice lives in one small object, S.settings.pers, saved and synced with the settings document (IndexedDB on the
   device, users/<uid>/data/settings when signed in; on sign-in the account's choices win, see pull() in index.html).
   A copy sits in localStorage['apex.pers'] so the theme and accent are on before the data has loaded (no flash).
   A missing value means today's behaviour, so nobody sees a change until they pick something.
   U1 Removing sets  U2 Opening screen  U3 Week starts on  U4 Last time's numbers  U5 Accent  U6 Theme  U8 Reset
   The set controls are in train.js (setsMode, lastFill) and the week maths in index.html (wkDay0, weekStart). */
const PERS_DEF={sets:'swipe',open:'home',week:null,last:'faint',accent:'current',theme:'dark'};
const PERS_OK={sets:['swipe','button','both'],open:['home','train','food'],week:['mon','sun'],last:['faint','fill'],accent:['current','blue','green','orange','pink'],theme:['light','dark','auto']};
const persGet=k=>{const p=S.settings&&S.settings.pers||{};return PERS_OK[k].includes(p[k])?p[k]:PERS_DEF[k]};
const persMirror=()=>{try{const p=S.settings&&S.settings.pers;p?localStorage.setItem('apex.pers',JSON.stringify(p)):localStorage.removeItem('apex.pers')}catch(e){}};
function persSet(k,v){const p=Object.assign({},S.settings.pers||{});if(v===PERS_DEF[k]||v==null)delete p[k];else p[k]=v;
  if(Object.keys(p).length)S.settings.pers=p;else delete S.settings.pers;save('settings');persMirror();persApply()}

/* ---------- U6 theme and U5 accent ----------
   Light swaps the colour variables (the faint fills and lines in the stylesheets use --hi, --hik and --lok for this).
   Accent presets each carry a dark and a light value, checked at 4.5:1 or better for text on the filled button and on a
   selected switch, and against every background for ticks, focus rings and progress (see the phase 8 report). */
(()=>{const st=document.createElement('style');st.textContent=`
html.light{color-scheme:light;background:var(--bg);
  --bg:oklch(96.5% 0.006 270);--ink:oklch(22% 0.03 273);--ink-2:oklch(22% 0.03 273 / .8);--ink-3:oklch(22% 0.03 273 / .7);
  --surface:oklch(100% 0 0);--surface-2:oklch(95.5% 0.008 270);--surface-3:oklch(91% 0.01 270);--sep:rgb(16 20 40 / .1);
  --glass:rgb(255 255 255 / .55);--glass-strong:rgb(255 255 255 / .85);--edge:rgb(16 20 40 / .12);--tint:rgb(255 255 255 / .6);
  --good:oklch(52% 0.14 158);--gold:oklch(56% 0.12 80);--bad:oklch(54% 0.2 25);--blue:oklch(50% 0.18 257);--warm:oklch(58% 0.19 38);--cool:oklch(50% 0.2 283);
  --hi:16 20 40;--hik:.7;--lok:.15}
html.light .field i:nth-child(1){background:radial-gradient(100% 46% at 30% -6%,oklch(82% 0.08 282 / .45),transparent 70%)}
html.light .field i:nth-child(3){display:none}
html.light .glass{box-shadow:inset 0 1px 0 rgb(255 255 255 / .9),0 10px 28px rgb(16 20 40 / .1)}
html.light .glass.card{box-shadow:0 1px 2px rgb(16 20 40 / .06)}
html.light .glass.card.hero{background:linear-gradient(160deg,#fff,oklch(97% 0.012 282));box-shadow:0 1px 2px rgb(16 20 40 / .06),0 10px 28px rgb(16 20 40 / .08)}
html.light .btn.primary{background:var(--ink);color:#fff;border-color:transparent;box-shadow:0 8px 22px rgb(16 20 40 / .18)}
html.light .chip.on{background:var(--ink);color:#fff}
html.light :focus-visible{outline-color:var(--ink)}
html.light .sets input::placeholder{color:rgb(16 20 40 / .4)}
html.light .check.on svg{stroke:#fff}
html.light #launch::before{background:linear-gradient(170deg,rgb(255 255 255 / .7),rgb(240 242 250 / .9))}
html.light #sheet{background:linear-gradient(180deg,rgb(255 255 255 / .92),rgb(244 245 250 / .97));border-color:rgb(16 20 40 / .08)}
html.light #scrim{background:rgb(16 20 40 / .28)}
html.light [style*="border-top-color:#fff"]{border-top-color:var(--ink)!important}
html.light .plates .p{box-shadow:inset 0 0 0 1px rgb(16 20 40 / .25)}
html.hc.light{--ink-2:oklch(22% 0.03 273 / .92);--ink-3:oklch(22% 0.03 273 / .84);--edge:rgb(16 20 40 / .55)}
html.hc.light .card,html.hc.light .tile{background:#fff!important;border:1px solid rgb(16 20 40 / .5)!important}
html.hc.light #nav,html.hc.light #sheet,html.hc.light #launch,html.hc.light #rest,html.hc.light #toast{background:#fff!important;border:1px solid rgb(16 20 40 / .6)!important}
html.light .chl,html.light .chv{text-shadow:0 0 4px var(--surface),0 0 8px var(--surface)}
html[data-acc=blue]{--acc:oklch(76% 0.13 250);--acc-ink:#0b0d18;--acc-soft:oklch(38% 0.09 255)}
html[data-acc=green]{--acc:oklch(80% 0.16 155);--acc-ink:#0b0d18;--acc-soft:oklch(38% 0.08 158)}
html[data-acc=orange]{--acc:oklch(78% 0.15 55);--acc-ink:#0b0d18;--acc-soft:oklch(38% 0.08 50)}
html[data-acc=pink]{--acc:oklch(76% 0.15 350);--acc-ink:#0b0d18;--acc-soft:oklch(38% 0.09 350)}
html.light[data-acc=blue]{--acc:oklch(50% 0.19 258);--acc-ink:#fff;--acc-soft:oklch(90% 0.045 255)}
html.light[data-acc=green]{--acc:oklch(48% 0.13 155);--acc-ink:#fff;--acc-soft:oklch(91% 0.05 155)}
html.light[data-acc=orange]{--acc:oklch(53% 0.17 42);--acc-ink:#fff;--acc-soft:oklch(91% 0.045 50)}
html.light[data-acc=pink]{--acc:oklch(53% 0.2 355);--acc-ink:#fff;--acc-soft:oklch(91% 0.045 350)}
html[data-acc] .btn.primary{background:var(--acc);color:var(--acc-ink);border-color:transparent;box-shadow:0 8px 22px color-mix(in oklch,var(--acc) 30%,transparent)}
html[data-acc] .check.on{background:var(--acc)}html[data-acc] .check.on svg{stroke:var(--acc-ink)}
html[data-acc] .seg button.on,html[data-acc] .subnav button.on,html[data-acc] .setbar button.on{background:var(--acc-soft);color:var(--ink)}
html[data-acc] .chip.on{background:var(--acc);color:var(--acc-ink)}
html[data-acc] :focus-visible{outline-color:var(--acc)}
html[data-acc] .track i{background:var(--acc)}
html.pers-sw,html.pers-sw *,html.pers-sw *::before,html.pers-sw *::after{transition:none!important;animation:none!important}
.pers-acc{display:flex;gap:6px;flex-wrap:wrap}
.pers-acc button{width:44px;height:44px;border-radius:999px;display:grid;place-items:center}
.pers-acc button span{width:30px;height:30px;border-radius:999px;background:var(--sw);box-shadow:inset 0 0 0 1px rgb(var(--hi) / .25)}
.pers-acc button.on span{box-shadow:0 0 0 2px var(--surface),0 0 0 4px var(--ink)}
`;document.head.appendChild(st)})();
const PERS_SW={current:['Standard','linear-gradient(135deg,#fff 50%,oklch(82.5% 0.150 158.6) 50%)','linear-gradient(135deg,oklch(22% 0.03 273) 50%,oklch(52% 0.14 158) 50%)'],
  blue:['Blue','oklch(76% 0.13 250)','oklch(50% 0.19 258)'],green:['Green','oklch(80% 0.16 155)','oklch(48% 0.13 155)'],
  orange:['Orange','oklch(78% 0.15 55)','oklch(53% 0.17 42)'],pink:['Pink','oklch(76% 0.15 350)','oklch(53% 0.2 355)']};
const persDarkMQ=matchMedia('(prefers-color-scheme: dark)');
function persLook(p){const th=p&&PERS_OK.theme.includes(p.theme)?p.theme:'dark',ac=p&&PERS_OK.accent.includes(p.accent)?p.accent:'current';
  return{light:th==='light'||th==='auto'&&!persDarkMQ.matches,accent:ac}}
let persLast='';
function persApply(p){const l=persLook(p!==undefined?p:S.settings&&S.settings.pers),key=l.light+'|'+l.accent;if(key===persLast)return;
  const de=document.documentElement,first=!persLast;persLast=key;
  if(!first){de.classList.add('pers-sw')}
  de.classList.toggle('light',l.light);if(l.accent==='current')de.removeAttribute('data-acc');else de.dataset.acc=l.accent;
  const m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',l.light?'#f3f4f8':'#070913');
  if(!first)requestAnimationFrame(()=>requestAnimationFrame(()=>de.classList.remove('pers-sw')))}
/* before the data loads: use the copy so a light or accented Apex never flashes dark first */
try{persApply(JSON.parse(localStorage.getItem('apex.pers')||'null'))}catch(e){}
persDarkMQ.addEventListener&&persDarkMQ.addEventListener('change',()=>{persLast='';persApply()});
/* settings can change under us (sync, restore, sign-in): every draw re-checks, which costs nothing when nothing changed */
{const r0=render;render=function(){persApply();return r0.apply(this,arguments)}}

/* ---------- U2: the opening screen, on a fresh launch only (boot runs migrate() once, then go(tab)) ---------- */
{const m0=migrate;let booted=false;migrate=function(){const r=m0.apply(this,arguments);if(!booted){booted=true;persMirror();const o=persGet('open');if(o!=='home'&&ITEMS[o])tab=o}return r}}

/* ---------- U4: a filled-in box stops looking filled-in once it is typed in ---------- */
document.addEventListener('input',ev=>{const t=ev.target;if(t&&t.classList&&t.classList.contains('pf'))t.classList.remove('pf')},true);

/* ---------- the Settings group ---------- */
SP_LABEL.pers='Personalisation';
SP_ICON.pers='<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>';
SP_KW.pers='personalisation personalization customise customize look control remove delete sets swipe minus button opening screen start launch week monday sunday last time numbers filled placeholder suggestion undo typing shake accent colour color theme light dark mode appearance reset default';
SP_GROUPS[1].splice(1,0,'pers');

const SHAKE_TIP='Seeing "Undo Typing" when you move? Turn off Shake to Undo in iPhone Settings → Accessibility → Touch.';
function persBody(){
  const seg=(k,opts,cur)=>{cur=cur!=null?cur:persGet(k);return `<div class="seg">${opts.map(o=>`<button data-a="pers" data-k="${k}" data-v="${o[0]}" class="${cur===o[0]?'on':''}" aria-pressed="${cur===o[0]}">${o[1]}</button>`).join('')}</div>`};
  const row=(label,control,note)=>`<div><div class="row between" style="flex-wrap:wrap;gap:8px"><span>${label}</span>${control}</div>${note?`<div class="small muted" style="margin-top:6px">${note}</div>`:''}</div>`;
  const m=persGet('sets'),wk=persGet('week'),wkNow=wkDay0()===0?'sun':'mon',light=document.documentElement.classList.contains('light');
  return [
    row('Theme',seg('theme',[['light','Light'],['dark','Dark'],['auto','Match phone']]),persGet('theme')==='auto'?`Follows your iPhone's appearance (now ${persDarkMQ.matches?'dark':'light'}).`:''),
    `<div><div style="margin-bottom:8px">Accent colour</div><div class="pers-acc" role="group" aria-label="Accent colour">${PERS_OK.accent.map(a=>{const on=persGet('accent')===a;return `<button data-a="pers" data-k="accent" data-v="${a}" class="${on?'on':''}" aria-pressed="${on}" aria-label="${PERS_SW[a][0]}"><span style="--sw:${PERS_SW[a][light?2:1]}"></span></button>`}).join('')}</div><div class="small muted" style="margin-top:6px">${PERS_SW[persGet('accent')][0]}: buttons, ticks, switches and progress.</div></div>`,
    row('Opening screen',seg('open',[['home','Home'],['train','Train'],['food','Food']]),'Where Apex starts when you open it fresh.'),
    row('Week starts on',seg('week',[['mon','Monday'],['sun','Sunday']],wk||wkNow),wk?'Used by the training calendar and every weekly total.':`Set by your region for now. Used by the training calendar and every weekly total.`),
    row('Removing sets',seg('sets',[['swipe','Swipe'],['button','Button'],['both','Both']]),(m==='swipe'?'Swipe a set to the left to remove it.':m==='button'?'A − button beside Add set removes the last unticked set. Swiping is off.':'Swipe a set to the left, or use the − button beside Add set.')+' Undo is in the message that follows.'),
    row('Last time\'s numbers',seg('last',[['faint','Faint'],['fill','Filled in']]),persGet('last')==='fill'?'Today\'s suggestion is typed into each box, a little dimmer, until you change it or tick the set. Unticked sets never count.':'Today\'s suggestion shows faintly in each empty box. Tick to use it, or type over it.'),
    /Android/i.test(navigator.userAgent)?'':`<p class="small muted" style="margin:0">${SHAKE_TIP}</p>`,
    `<button class="btn block" data-a="pers-reset"${S.settings.pers?'':' aria-disabled="true"'}>Reset to default</button>`].join('')}
{const g0=spGroupHTML;spGroupHTML=function(g){return g==='pers'?persBody():g0.apply(this,arguments)}}
{const s0=spSummary;spSummary=function(g){if(g!=='pers')return s0.apply(this,arguments);
  return {light:'Light',dark:'Dark',auto:'Match phone'}[persGet('theme')]+' · '+PERS_SW[persGet('accent')][0]+' accent'}}

function persReset(){const old=S.settings.pers;if(!old){toast('Already on the defaults.');return}
  delete S.settings.pers;save('settings');persMirror();persApply();spRefresh();render();
  undoToast('Personalisation reset.',()=>{S.settings.pers=old;save('settings');persMirror();persApply();spRefresh();render()})}
function persAction(a,v,b){
  if(a==='pers-reset'){persReset();return true}
  if(a!=='pers'||!b||!b.dataset)return false;const k=b.dataset.k;if(!(k in PERS_DEF)||!PERS_OK[k].includes(v))return true;
  if(k==='week'&&!(S.settings.pers&&S.settings.pers.week)&&v===(wkRegion()===0?'sun':'mon')){ /* picking what the region already gives: keep following the region */ }
  else persSet(k,v);
  if(typeof haptic==='function')haptic();spRefresh();render();return true}
{const ta=trainAction;trainAction=function(a,v,b){return persAction(a,v,b)||ta.apply(this,arguments)}}
