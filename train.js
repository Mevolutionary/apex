/* Apex Train screen (phase 3, moved out of index.html under S5). Loaded first of the add-ons.
   W6 Train opens with Repeat last, routines, then Empty workout.
   W1 each exercise card is its name, a ⋯ button, the sets and Add set; everything else is in the ⋯ sheet.
   W3 the weight and reps boxes show the Coach's next-set suggestion as a placeholder, never filled in on their own.
      Ticking an empty set takes the suggestion.
   W2 swipe a set left to delete it (with Undo); tap the set number for a type menu.
   W5 Finish asks only when sets are unticked, then shows one summary sheet.
   W4 the rest timer is a small pill (time and Skip, index.html); tapping the time opens −15 / +15. */

(()=>{const st=document.createElement('style');st.textContent=`
.btn.two{flex-direction:column;gap:1px;min-height:64px;padding:10px 20px;line-height:1.2}.btn.two small{font-size:13px;font-weight:600;opacity:.7}
.exhead{display:flex;align-items:flex-start;gap:8px}
.exname{flex:1;min-width:0;text-align:left;padding:2px 0}
.exname h3{overflow-wrap:anywhere}
.exmore{flex:none;margin:-6px -8px 0 0;color:var(--ink-2)}
.exmore svg{width:22px;height:22px;fill:currentColor}
.exnotes{display:block;width:100%;text-align:left;margin-top:8px;padding:8px 12px;border-radius:12px;background:var(--surface-2);font-size:14px;color:var(--ink-2);overflow-wrap:anywhere}
#view.reorder .exmore{visibility:hidden}
.srow{grid-column:1/-1;display:grid;grid-template-columns:subgrid;row-gap:8px;align-items:center;position:relative;touch-action:pan-y}
.srow::after{content:'Delete';position:absolute;top:0;bottom:0;left:calc(100% + 10px);width:100vw;border-radius:12px;background:oklch(45% 0.12 25);color:#fff;font-weight:800;font-size:15px;display:flex;align-items:center;padding-left:18px;opacity:0;transition:background-color .15s var(--ease-out)}
.srow.swiping::after{opacity:1}.srow.past::after{background:var(--bad)}
.addset{margin-top:12px}
.addrow{display:flex;gap:8px;margin-top:12px}.addrow .addset{flex:1;margin-top:0}.rmset{flex:none;width:56px;padding:0}.rmset svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round}
.sets .h{white-space:nowrap}
/* W3: a suggestion must never look like a logged number: dimmer and lighter than what you type */
.sets input.pf{color:var(--ink-3);font-weight:600}
.sets input::placeholder{color:rgb(245 247 252 / .42);font-weight:600}
.tymenu .on-mark{color:var(--ink);font-weight:800}`;document.head.appendChild(st)})();

/* ---------- W3: the next set ----------
   Rep range as the Coach plans it: compound lifts 6 to 10, everything else 10 to 15. From last time's sets at the top weight:
   every one reached the top of the range (or had 3+ reps in reserve inside the range) → go up a step and start at the bottom;
   otherwise same weight and one more rep than last time. Back-off sets and warm-ups repeat last time. A set with no last
   time follows the set above it. */
const repRange=id=>typeof COMPOUND!=='undefined'&&COMPOUND.has(id)?[6,10]:[10,15];
const loadStep=top=>unit()==='lb'?5/LB:top<20?1:2.5;
function nextSet(e,j){const st=e&&e.sets[j];if(!st)return null;const pe=prevEx(e.exId),p=prevFor(pe,e.sets,j);
  if(!p){for(let k=j-1;k>=0;k--){const q=e.sets[k];if((q.t==='w')!==(st.t==='w'))continue;if(q.r>0||q.w!=null)return{w:q.w,r:q.r};return nextSet(e,k)}return null}
  if(st.t==='w'||!pe.sets.length)return{w:p.w??null,r:p.r??null};
  const [lo,hi]=repRange(e.exId),top=Math.max(0,...pe.sets.map(s=>s.w||0)),ts=pe.sets.filter(s=>(s.w||0)===top),minR=Math.min(...ts.map(s=>s.r||0)),qs=ts.map(s=>s.q).filter(q=>q!=null);
  const pr=p.r||0;
  if((p.w||0)!==top)return{w:p.w??null,r:p.r??null};
  if(!top)return{w:p.w??null,r:pr>=hi?pr:pr+1};
  if(minR>=hi||(qs.length&&Math.min(...qs)>=3&&minR>=lo))return{w:Math.round((top+loadStep(top))*100)/100,r:lo};
  return{w:top,r:pr>=hi?pr:pr+1}}

/* ---------- W6: Train, and the running workout ---------- */
const MORE_ICON='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
const restText=n=>n===0?'off':n%60?Math.floor(n/60)+':'+String(n%60).padStart(2,'0'):n/60+' min';
function train(){const a=S.active;if(!a){const last=S.workouts[S.workouts.length-1];
  const empty=`<button class="btn ${last?'':'primary '}block" data-a="start">Start empty workout</button>`;
  return `<div class="top"><h1>Train</h1><button class="btn sm" data-a="plates">Plates</button></div>${demoBanner()}
  ${last?`<button class="btn primary block two" data-a="repeat"><span>Repeat ${esc(last.name)}</span><small>${niceDate(last.start)} · ${last.exercises.length} exercise${last.exercises.length===1?'':'s'}</small></button>`:empty}
  <section class="glass card"><h2>Routines</h2>${S.routines.length?`<div class="list">${S.routines.map(r=>`<button class="row between" style="width:100%;text-align:left" data-a="routine" data-v="${r.id}"><span style="min-width:0"><span style="font-weight:600;display:block">${esc(r.name)}</span><span class="small muted">${r.exIds.length} exercise${r.exIds.length===1?'':'s'} · ${r.exIds.slice(0,3).map(x=>esc(exById(x).name)).join(', ')}${r.exIds.length>3?' and more':''}</span></span><span class="chip">View</span></button>`).join('')}</div>`:'<div class="muted small">Finish a workout and choose Save as routine to reuse it here.</div>'}</section>
  ${last?empty:''}
  ${typeof coachTrain==='function'?coachTrain():''}`}
  const rir=typeof rirOn==='function'&&rirOn(),notes=S.settings.exNotes||{};
  return `<div class="top"><div style="min-width:0;flex:1"><input type="text" id="wname" data-i="wname" value="${esc(a.name)}" aria-label="Workout name" style="background:none;border:0;padding:0;font-family:var(--display);font-size:28px;font-weight:900;min-height:0;width:100%;text-overflow:ellipsis"><div class="sub num" id="elapsed"></div><div class="small muted" id="estleft">${typeof estLeft==='function'?estLeft():''}</div></div><button class="btn sm" data-a="plates">Plates</button></div>
  ${a.exercises.map((e,i)=>{const ex=exById(e.exId),pe=prevEx(e.exId),best=bestOf(S.workouts,e.exId),linked=i>0&&a.exercises[i-1].ss,ro=(S.settings.exRest||{})[e.exId],note=notes[e.exId];let wn=0;
    return `${linked?'<div class="sslink">Superset</div>':''}<section class="glass card ex ${e.ss||linked?'ss':''}" data-ex="${i}">${a.exercises.length>1?`<div class="exgrab" data-x="${i}" role="button" tabindex="0" aria-label="Reorder ${esc(ex.name)}: drag, or press the up and down arrow keys"><span></span></div>`:''}
    <div class="exhead"><button class="exname" data-a="ex" data-v="${esc(e.exId)}" aria-label="${esc(ex.name)}: history and records"><h3>${esc(ex.name)}</h3><span class="small muted" style="display:block">${typeof muscText==='function'?muscText(ex):ex.muscle}${ex.bw?' · enter added weight':''}${ro!=null?' · rest '+restText(ro):''}</span></button><button class="iconbtn exmore" data-a="ex-more" data-x="${i}" aria-label="Options for ${esc(ex.name)}: rest, swap, warm-up, superset, note, remove">${MORE_ICON}</button></div>
    ${i>0?`<button class="vh" data-a="ex-up" data-x="${i}" aria-label="Move ${esc(ex.name)} earlier">↑</button>`:''}${i<a.exercises.length-1?`<button class="vh" data-a="ex-down" data-x="${i}" aria-label="Move ${esc(ex.name)} later">↓</button>`:''}
    ${note?`<button class="exnotes" data-a="ex-more" data-x="${i}" aria-label="Note: ${esc(note)}. Tap to edit">${esc(note)}</button>`:''}
    ${e.sets.length?`<div class="sets${rir?' rir':''}"><span class="h">Set</span><span class="h">${rir?'Last':'Last time'}</span><span class="h">${ex.bw?'+'+unit():unit()}</span><span class="h">Reps</span>${rir?'<span class="h">RIR</span>':''}<span class="h">Done</span>
    ${e.sets.map((s,j)=>{const p=prevFor(pe,e.sets,j),g=nextSet(e,j),isPr=s.t!=='w'&&s.done&&best&&score(ex,s)>best.sc+1e-6,lab=s.t?SETT[s.t][0]:++wn;if(s.t&&s.t!=='w')wn++;
      return `<div class="srow" data-x="${i}" data-s="${j}"><button class="n ${s.t?'t'+s.t:''}" data-a="set-type" data-x="${i}" data-s="${j}" aria-label="Set ${j+1}, ${s.t?SETT[s.t][1]:'normal set'}. Tap for set type or delete${setsMode()==='button'?'':'. Swipe left to delete'}">${isPr?'<span class="pr">PR</span>':lab}</button><span class="prev">${p?disp(p.w||0)+' × '+p.r:'—'}</span>
      <span class="${s.done?'done':''}"><input type="number" inputmode="decimal" step="any" id="w-${i}-${j}" data-i="set" data-x="${i}" data-s="${j}" data-f="w" ${pfAttr(s,'w',g&&g.w!=null?disp(g.w):null,disp(s.w))} placeholder="${g&&g.w!=null?disp(g.w):'0'}" aria-label="Weight, set ${j+1}${g&&g.w!=null?', suggested '+disp(g.w):''}"></span>
      <span class="${s.done?'done':''}"><input type="number" inputmode="decimal" id="r-${i}-${j}" data-i="set" data-x="${i}" data-s="${j}" data-f="r" ${pfAttr(s,'r',g&&g.r!=null?g.r:null,s.r??'')} placeholder="${g&&g.r!=null?g.r:'0'}" aria-label="Reps, set ${j+1}${g&&g.r!=null?', suggested '+g.r:''}"></span>${typeof rirCell==='function'?rirCell(s,i,j):''}
      <div role="button" tabindex="0" class="check ${s.done?'on':''}" data-a="check" data-x="${i}" data-s="${j}" aria-label="Mark set ${j+1} done" aria-pressed="${!!s.done}"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>${HX}</div>${typeof dropRow==='function'?dropRow(s,i,j):''}</div>`}).join('')}</div>`:''}
    ${setsMode()!=='swipe'&&e.sets.length?`<div class="addrow"><button class="btn sm addset" data-a="add-set" data-x="${i}">Add set</button><button class="btn sm rmset" data-a="set-rm-last" data-x="${i}" aria-label="Remove a set from ${esc(ex.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg></button></div>`:`<button class="btn sm block addset" data-a="add-set" data-x="${i}">Add set</button>`}</section>`}).join('')}
  ${(a.cardio||[]).length?`<section class="glass card"><h3 style="font-size:17px;font-weight:800">Cardio</h3><div class="list" style="margin-top:10px">${a.cardio.map((c,i)=>`<div class="row between"><span>${esc(c.type)} <span class="small muted">${c.mins} min${c.km?' · '+(S.settings.unit==='lb'?Math.round(c.km/1.609*10)/10+' mi':c.km+' km'):''}</span></span><button class="btn sm danger" data-a="cardio-rm" data-x="${i}">Remove</button></div>`).join('')}</div></section>`:''}
  <div class="row"><button class="btn" style="flex:1" data-a="pick">Add exercise</button><button class="btn" style="flex:1" data-a="cardio">Add cardio</button></div>
  ${a.exercises.length?'<div class="small muted" style="text-align:center">Grey numbers are today\'s suggestion. Tick a set to log it. Swipe a set left to delete it, or tap its number for warm-up, drop set or to failure.</div>':''}
  <div class="row"><button class="btn danger" style="flex:1" data-a="cancel">Discard</button><button class="btn primary" style="flex:2" data-a="finish">Finish workout</button></div>`}

/* ---------- W1: the ⋯ sheet ---------- */
function exMoreSheet(i){const a=S.active,e=a&&a.exercises[i];if(!e)return;const ex=exById(e.exId),m=S.settings.exRest||{},cur=m[e.exId]==null?null:m[e.exId],note=(S.settings.exNotes||{})[e.exId]||'';
  const opts=[[null,'Default ('+restText(S.settings.rest)+')'],[60,'1 min'],[90,'1:30'],[120,'2 min'],[180,'3 min'],[240,'4 min'],[0,'Off']],last=i===a.exercises.length-1;
  openSheet(`<h2 style="margin-bottom:2px">${esc(ex.name)}</h2><p class="small">${typeof muscText==='function'?muscText(ex):ex.muscle}</p><div class="stack">
  <div class="tile"><div style="font-weight:800;margin-bottom:10px">Rest timer</div><div class="row wrap" style="gap:8px">${opts.map(o=>`<button class="chip ${cur===o[0]?'on':''}" data-a="exm-rest" data-x="${i}" data-v="${o[0]==null?'':o[0]}" aria-pressed="${cur===o[0]}">${o[1]}</button>`).join('')}</div></div>
  <label class="f">Note<input type="text" class="exnote" data-i="exnote" data-v="${esc(e.exId)}" value="${esc(note)}" placeholder="Seat height, grip, cues" aria-label="Note for ${esc(ex.name)}" maxlength="140" enterkeyhint="done"></label>
  <div class="list">
    <button class="row between" style="width:100%;text-align:left" data-a="ex-swap" data-x="${i}"><span style="font-weight:600">Swap exercise</span><span class="small muted">same muscle</span></button>
    <button class="row between" style="width:100%;text-align:left" data-a="ex-warm" data-x="${i}"><span style="font-weight:600">Add warm-up sets</span><span class="small muted">worked out for you</span></button>
    ${last?'':`<button class="row between" style="width:100%;text-align:left" data-a="ex-ss" data-x="${i}" aria-pressed="${!!e.ss}"><span style="font-weight:600">Superset with next</span><span class="small ${e.ss?'':'muted'}">${e.ss?'✓ On':'Off'}</span></button>`}
    <button class="row between" style="width:100%;text-align:left" data-a="ex" data-v="${esc(e.exId)}"><span style="font-weight:600">History and records</span><span class="small muted">›</span></button>
  </div>
  <button class="btn danger block" data-a="exm-rm" data-x="${i}">Remove exercise</button></div>`,'exmore')}

/* ---------- W2: set type menu, and delete ---------- */
function setTypeSheet(i,j){const e=S.active&&S.active.exercises[i],st=e&&e.sets[j];if(!st)return;
  const opts=[['','Normal set','Counts towards PRs, ranks and volume'],['w','Warm-up','Not counted towards PRs or volume'],['d','Drop set','Add the weights you dropped to under it'],['f','To failure','A working set taken to failure']];
  openSheet(`<h2>Set ${j+1} · ${esc(exById(e.exId).name)}</h2><div class="stack"><div class="list tymenu">${opts.map(o=>{const on=(st.t||'')===o[0];return `<button class="row between" style="width:100%;text-align:left" data-a="set-t" data-x="${i}" data-s="${j}" data-v="${o[0]}" aria-pressed="${on}"><span style="min-width:0"><span style="font-weight:600;display:block">${o[1]}</span><span class="small muted">${o[2]}</span></span>${on?'<span class="on-mark">✓</span>':''}</button>`}).join('')}</div>
  <button class="btn danger block" data-a="set-del" data-x="${i}" data-s="${j}">Delete set</button></div>`,'settype')}
/* U1: how sets are removed: 'swipe' (default, as before 0.88), 'button' (a − beside Add set, no swipe) or 'both' */
/* U4: last time's numbers shown faintly (default, the placeholder) or filled in. A filled-in box only shows the suggestion:
   the set keeps nothing until the box is typed in or the set is ticked, so an untouched set never counts towards PRs or volume. */
const lastFill=()=>!!(S.settings.pers&&S.settings.pers.last==='fill');
function pfAttr(s,f,sug,val){const on=lastFill()&&!s.done&&s[f]==null&&sug!=null;return on?`class="pf" value="${sug}"`:`value="${val}"`}
const setsMode=()=>{const m=S.settings.pers&&S.settings.pers.sets;return m==='button'||m==='both'?m:'swipe'};
function deleteSet(i,j){const e=S.active&&S.active.exercises[i];if(!e||!e.sets[j])return;const s=e.sets.splice(j,1)[0];save('active');render();
  undoToast('Set deleted.',()=>{if(S.active&&S.active.exercises.includes(e)){e.sets.splice(Math.min(j,e.sets.length),0,s);save('active');render()}})}

/* ---------- W5: finish ---------- */
function finishAsk(){const a=S.active;if(!a)return;const open=a.exercises.flatMap(e=>e.sets.filter(s=>!s.done));
  const logged=a.exercises.some(e=>e.sets.some(s=>s.done&&s.r>0&&s.t!=='w'))||(a.cardio||[]).length;
  if(!open.length||!logged){finish();return}
  const n=open.length,typed=open.filter(s=>s.r>0||s.w!=null).length;
  openSheet(`<h2>${n} set${n>1?'s':''} not ticked</h2><p>${typed?`${typed===n?(n>1?'They have':'It has'):typed+' of them '+(typed>1?'have':'has')} numbers typed in. `:''}Sets that are not ticked are not saved.</p>
  <div class="row"><button class="btn" style="flex:1" data-a="close">Go back</button><button class="btn primary" style="flex:1.4;white-space:nowrap" data-a="finish-drop">Finish anyway</button></div>`,'finishask')}

/* every tap goes here first (before polish.js), so these replace the older handlers */
function trainAction(a,v,b){const x=b&&b.dataset?+b.dataset.x:NaN,s=b&&b.dataset?+b.dataset.s:NaN,inSheet=!!(b&&b.closest&&b.closest('#sheet'));
  switch(a){
  case 'ex-more':exMoreSheet(x);return true;
  case 'exm-rest':{const e=S.active&&S.active.exercises[x];if(!e)return true;const m=S.settings.exRest=S.settings.exRest||{};if(v==='')delete m[e.exId];else m[e.exId]=+v;save('settings');
    [...b.parentElement.children].forEach(c=>{c.classList.toggle('on',c===b);c.setAttribute('aria-pressed',String(c===b))});render();return true}
  case 'exm-rm':closeSheet();if(typeof polishAction==='function')polishAction('rm-ex',v,b);return true;
  case 'ex-ss':if(!inSheet||!S.active||!S.active.exercises[x])return false;{const e=S.active.exercises[x];if(e.ss)delete e.ss;else e.ss=1;save('active');render();exMoreSheet(x);if(e.ss)toast('Linked. The rest timer starts after the second exercise.')}return true;
  case 'set-type':if(!S.active)return false;setTypeSheet(x,s);return true;
  case 'set-t':{const st=S.active&&S.active.exercises[x]&&S.active.exercises[x].sets[s];if(!st)return true;if(v)st.t=v;else delete st.t;save('active');closeSheet();render();return true}
  case 'set-del':closeSheet();deleteSet(x,s);return true;
  case 'set-rm-last':{const e=S.active&&S.active.exercises[x];if(!e||!e.sets.length)return true;let j=-1;for(let k=e.sets.length-1;k>=0;k--)if(!e.sets[k].done){j=k;break}deleteSet(x,j<0?e.sets.length-1:j);return true}
  case 'add-set':{const e=S.active&&S.active.exercises[x];if(!e)return true;e.sets.push({w:null,r:null,done:false});save('active');render();return true}
  case 'finish':if(!S.active)return false;finishAsk();return true;
  case 'finish-drop':if(S.active)finish();return true;
  case 'rest-open':{const on=$('#rest').classList.toggle('open');b.setAttribute('aria-expanded',String(on));return true}
  }
  return false}

/* ---------- W2: swipe a set left to delete ----------
   The row follows the finger once the move is clearly sideways; a red Delete strip slides in behind it. Past 40% of the
   row it turns bright red with a tap of haptics, and letting go there deletes the set (Undo in the toast). Vertical
   moves are left to scrolling. On Android the screen edges stay with the system Back gesture. */
let srow=null;
document.addEventListener('touchstart',e=>{const r=e.target.closest&&e.target.closest('#view .srow');srow=null;if(!r||!S.active||e.touches.length>1||setsMode()==='button')return;const t=e.touches[0];
  if(typeof andEdge==='function'&&andEdge(t.clientX))return;srow={r,x:t.clientX,y:t.clientY,dx:0,on:false,dead:false,past:false,w:r.offsetWidth}},{passive:true});
document.addEventListener('touchmove',e=>{const d=srow;if(!d||d.dead)return;const t=e.touches[0],dx=t.clientX-d.x,dy=t.clientY-d.y;
  if(!d.on){if(Math.abs(dy)>8&&Math.abs(dy)>=Math.abs(dx)){d.dead=true;return}if(!(dx<-10&&-dx>Math.abs(dy)*1.2))return;
    d.on=true;d.r.classList.add('swiping');d.r.style.transition='none';const f=document.activeElement;if(f&&d.r.contains(f))f.blur()}
  e.preventDefault();d.dx=Math.min(0,dx+10);const past=-d.dx>d.w*.4;if(past!==d.past){d.past=past;d.r.classList.toggle('past',past);if(typeof haptic==='function')haptic()}
  d.r.style.transform=`translateX(${d.dx}px)`},{passive:false});
function srowEnd(){const d=srow;srow=null;if(!d||!d.on)return;ignoreTapsUntil=Date.now()+350;
  if(d.past){d.r.style.transition='transform .2s var(--ease-out)';d.r.style.transform='translateX(-110%)';setTimeout(()=>deleteSet(+d.r.dataset.x,+d.r.dataset.s),190)}
  else{d.r.style.transition='transform .26s var(--ease-out)';d.r.style.transform='';setTimeout(()=>{d.r.classList.remove('swiping');d.r.style.transition=''},270)}}
document.addEventListener('touchend',srowEnd);document.addEventListener('touchcancel',srowEnd);

/* the note in the ⋯ sheet saves on change (index.html); redraw the card behind so the note shows or hides */
document.addEventListener('change',ev=>{const t=ev.target;if(t.dataset&&t.dataset.i==='exnote'&&tab==='train'&&S.active)render()});

/* W4: each new rest starts as the small pill */
{const sr0=startRest;startRest=function(){const r=document.getElementById('rest');if(r&&!rest){r.classList.remove('open');const t=document.getElementById('restt');t&&t.setAttribute('aria-expanded','false')}return sr0.apply(this,arguments)}}
