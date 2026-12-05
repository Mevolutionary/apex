/* F3 Report a problem. A short note, the screen it was sent from and the app version go to Firestore reports/<id>.
   Nothing else: no screenshots, no workouts or food, no email or user ID. Only the owner can read reports (Firestore rules in
   README), in the debug menu. Not signed in or offline: the report waits on this phone (localStorage apex.reports) and sends later. */
ITEMS.report={label:'Report a problem',kind:'tool'};
ICON.report='<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>';
const RP_KEY='apex.reports',RP_NAMES={home:'Home',train:'Train',history:'History',ranks:'Ranks',body:'Body',food:'Food',coach:'Coach',studies:'Studies',board:'Leaderboard',progress:'Progress',ask:'Ask'};
let rpFrom='home';
const rpQueue=()=>{try{return JSON.parse(localStorage.getItem(RP_KEY)||'[]')}catch(e){return[]}};
const rpSave=l=>{try{if(l.length)localStorage.setItem(RP_KEY,JSON.stringify(l.slice(-10)));else localStorage.removeItem(RP_KEY)}catch(e){}};
const rpDevice=()=>{const ua=navigator.userAgent;return (/iPhone|iPad|iPod/.test(ua)?'iPhone':/Android/.test(ua)?'Android':'Computer')+' · '+(isApp()?'Home Screen app':'browser')+' · '+innerWidth+'×'+innerHeight};
const rpCan=()=>!!(fb&&fbUser&&cloudReady);
function reportSheet(){rpFrom=tab;
  openSheet(`<h2>Report a problem</h2><p class="small muted" style="margin-top:0">Say what you were doing and what went wrong. Apex sends your note with the screen you were on (${esc(RP_NAMES[rpFrom]||rpFrom)}), the app version (${VERSION}) and the kind of device. No screenshots, workouts, food or account details are sent.</p>
  <div class="stack"><textarea id="rp-note" rows="5" maxlength="1000" placeholder="What happened?" aria-label="What happened?" style="width:100%;font-size:16px;resize:vertical"></textarea>
  ${rpCan()?'':'<div class="tile small">You are not signed in, so the report waits on this phone and sends the next time you are signed in and online.</div>'}
  <button class="btn primary block" data-a="rp-send">Send report</button></div>`,'report');
  setTimeout(()=>{const t=document.getElementById('rp-note');if(t)try{t.focus({preventScroll:true})}catch(e){}},280)}
async function rpPut(r){await fb.F.addDoc(fb.F.collection(fb.db,'reports'),r)}
/* send anything waiting; a rules refusal keeps them waiting rather than losing them */
async function rpFlush(){if(!rpCan())return;let l=rpQueue();while(l.length){try{await rpPut(l[0])}catch(e){return}l=l.slice(1);rpSave(l)}}
async function rpSend(){const t=document.getElementById('rp-note'),note=(t&&t.value||'').trim();
  if(!note){if(typeof badField==='function')badField(t,'Write a few words about what went wrong first.');else toast('Write a few words about what went wrong first.');return}
  const r={screen:String(rpFrom).slice(0,40),v:VERSION,note:note.slice(0,1000),at:Date.now(),device:rpDevice().slice(0,40)};
  const btn=document.querySelector('#sheet [data-a="rp-send"]');if(btn){btn.textContent='Sending…';btn.setAttribute('aria-disabled','true')}
  if(rpCan()){try{await rpPut(r);closeSheet();toast('Sent. Thank you, Asher will take a look.');return}catch(e){}}
  rpSave(rpQueue().concat([r]));closeSheet();toast(rpCan()?'Saved on this phone. It sends once reports are switched on.':'Saved on this phone. It sends next time you are signed in and online.')}

/* the owner's list, opened from the debug menu */
async function rpListSheet(){if(typeof isOwner==='undefined'||!isOwner)return;let rows=[],err='';
  try{const sn=await fb.F.getDocs(fb.F.query(fb.F.collection(fb.db,'reports'),fb.F.orderBy('at','desc'),fb.F.limit(50)));sn.forEach(d=>rows.push(Object.assign({id:d.id},d.data())))}catch(e){err=String(e&&e.code||e)}
  pushMode=!!$('#scrim').classList.contains('on');
  openSheet(`<h2>Problem reports</h2>${err?`<p>${/permission/.test(err)?'Add the reports block to your Firestore rules (it is in the README), then open this again.':'Could not load reports. Check your connection.'}</p>`:
    rows.length?`<div class="list">${rows.map(r=>`<div><div class="row between small muted"><span>${esc(new Date(r.at).toLocaleString(undefined,{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}))} · ${esc(RP_NAMES[r.screen]||r.screen)} · ${esc(r.v)}</span><button class="btn sm" data-a="rp-del" data-v="${esc(r.id)}" aria-label="Delete this report">Delete</button></div><div style="margin-top:4px;white-space:pre-wrap;overflow-wrap:anywhere">${esc(r.note)}</div>${r.device?`<div class="small muted" style="margin-top:2px">${esc(r.device)}</div>`:''}</div>`).join('')}</div>`:'<p class="muted">No reports yet.</p>'}`,'reports')}

{const oi=openItem;openItem=function(id){if(id==='report'){launcherClose();reportSheet();return}return oi.apply(this,arguments)}}
{const rs=refreshSettings;refreshSettings=function(){const r=rs.apply(this,arguments);if(rpQueue().length)rpFlush();return r}}
function reportAction(a,v){switch(a){
  case 'report':reportSheet();return true;
  case 'rp-send':rpSend();return true;
  case 'rp-list':rpListSheet();return true;
  case 'rp-del':fb.F.deleteDoc(fb.F.doc(fb.db,'reports',v)).then(()=>{toast('Report deleted.');closeSheet();rpListSheet()}).catch(()=>toast('Could not delete it.'));return true}
  return false}
{const ta=trainAction;trainAction=function(a,v,b){return reportAction(a,v,b)||ta.apply(this,arguments)}}
