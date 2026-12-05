/* V4 Home: a short ordered list of what matters today.
   1 the workout in progress, or today's plan (the one filled button)
   2 food left today
   3 today's weigh-in
   4 overall rank progress (the glass hero card)
   The weekly stats that used to sit here (this week, sets per muscle, recent records) are weekCards(), shown on Body. */
(()=>{const st=document.createElement('style');st.textContent=`
.hl{display:flex;align-items:center;gap:14px}
.hl>div:not(.btn){flex:1;min-width:0}
.hl>.btn{flex:none}
.hl-k{font-size:13px;font-weight:600;color:var(--ink-2)}
.hl-v{font-family:var(--display);font-size:24px;font-weight:900;line-height:1.15;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.hl-v small{font-size:15px;font-weight:700;color:var(--ink-2)}
.hl-s{font-size:13px;color:var(--ink-2);margin-top:2px;font-variant-numeric:tabular-nums}
.hl-chev{width:14px;height:14px;flex:none;fill:none;stroke:var(--ink-3);stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
.hl-go{display:flex;gap:10px;margin-top:14px}
.hl-go .btn{flex:1;padding:0 12px}
`;document.head.appendChild(st)})();

const hlChev='<svg class="hl-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
const daysAgo=d=>{const n=Math.round((new Date(ymd(Date.now())+'T12:00')-new Date(d+'T12:00'))/DAY);return n<=0?'today':n===1?'yesterday':n+' days ago'};

function homeWorkout(){const a=S.active;
  if(a){const sets=a.exercises.reduce((n,e)=>n+e.sets.length,0),done=a.exercises.reduce((n,e)=>n+e.sets.filter(s=>s.done).length,0);
    return `<section class="glass card"><div class="hl-k">Workout in progress</div><div class="hl-v">${esc(a.name)}</div><div class="hl-s"><span id="elapsed">0:00</span> · ${done} of ${sets} set${sets===1?'':'s'} ticked</div>
      <div class="hl-go"><button class="btn primary" data-a="tab" data-v="train">Continue workout</button></div></section>`}
  const last=S.workouts[S.workouts.length-1];
  if(last&&typeof coachPlan==='function'){try{const plan=coachPlan(),i=nextDay(plan),d=plan[i];if(d)return `<section class="glass card"><div class="hl-k">Today's plan</div><div class="hl-v">${esc(d.name)}</div>
      <div class="hl-s">${d.items.slice(0,3).map(x=>esc(exById(x.id).name)).join(', ')}${d.items.length>3?' and '+(d.items.length-3)+' more':''}</div>
      <div class="hl-go"><button class="btn primary" data-a="coach-start" data-v="${i}">Start ${esc(d.name)}</button><button class="btn" data-a="tab" data-v="train">Other options</button></div></section>`}catch(e){}}
  if(last)return `<section class="glass card"><div class="hl-k">Last workout · ${daysAgo(ymd(last.start))}</div><div class="hl-v">${esc(last.name)}</div><div class="hl-s">${last.exercises.length} exercise${last.exercises.length===1?'':'s'} · ${setCount(last)} sets</div>
      <div class="hl-go"><button class="btn primary" data-a="repeat">Repeat ${esc(last.name)}</button><button class="btn" data-a="tab" data-v="train">Other options</button></div></section>`;
  return `<section class="glass card"><div class="hl-k">Training</div><div class="hl-v">No workouts yet</div><div class="hl-s">Start one and add exercises as you go. Each set you tick is saved straight away.</div>
    <div class="hl-go"><button class="btn primary" data-a="start">Start your first workout</button></div></section>`}

function homeFood(){if(typeof targets!=='function')return '';const tg=targets(),t=fsum(dayList(ymd(Date.now())));
  if(!tg)return `<section class="glass card tap" data-a="tab" data-v="food"><div class="hl"><div><div class="hl-k">Food today</div><div class="hl-v">${t.k?en(t.k)+' <small>'+eu()+' logged</small>':'Nothing logged yet'}</div><div class="hl-s">${t.k?'Protein '+r0(t.p)+' g':'Set targets in Food to see what is left each day'}</div></div>${hlChev}</div></section>`;
  const left=tg.kcal-t.k,pl=tg.p-t.p;
  return `<section class="glass card tap" data-a="tab" data-v="food"><div class="hl"><div><div class="hl-k">Food left today</div><div class="hl-v">${left>=0?en(left)+' <small>'+eu()+'</small>':en(-left)+' <small>'+eu()+' over</small>'}</div>
    <div class="track" style="margin:8px 0 6px" role="img" aria-label="${en(t.k)} of ${en(tg.kcal)} ${eu()} eaten"><i style="width:${Math.min(100,t.k/tg.kcal*100)}%"></i></div>
    <div class="hl-s">${pl>0?'Protein '+r0(pl)+' g to go':'Protein target reached'}</div></div>${hlChev}</div></section>`}

function homeWeigh(){const l=S.weights,today=ymd(Date.now()),w=l.find(x=>x.d===today),last=l[l.length-1];
  if(w)return `<section class="glass card tap" data-a="tab" data-v="body"><div class="hl"><div><div class="hl-k">Weighed in today</div><div class="hl-v">${disp(w.kg)} <small>${unit()}</small></div><div class="hl-s">Trend ${disp(trend(l).pop())} ${unit()}</div></div>${hlChev}</div></section>`;
  return `<section class="glass card"><div class="hl"><div><div class="hl-k">Weigh-in</div><div class="hl-v">Not yet today</div><div class="hl-s">${last?'Last '+disp(last.kg)+' '+unit()+', '+daysAgo(last.d):'Your bodyweight sets your ranks and food targets'}</div></div>
    <button class="btn sm" data-a="home-weigh">Weigh in</button></div></section>`}

function homeRank(){const o=overall();
  return `<section class="glass card hero tap" data-a="tab" data-v="ranks"><div class="hl">${emblem(o?o.tier:0,56)}<div><div class="hl-k">Overall rank</div><div class="hl-v">${o?TIERS[o.tier][0]:'Unranked'}</div>
    ${o?(o.tier<6?`<div class="track" style="margin-top:8px"><i style="width:${Math.round(o.prog*100)}%"></i></div><div class="hl-s" style="margin-top:6px">${Math.round(o.prog*100)}% of the way to ${TIERS[o.tier+1][0]}</div>`:'<div class="hl-s">Top tier reached</div>'):'<div class="hl-s">Log your bodyweight and a ranked lift to get a rank</div>'}</div>${hlChev}</div></section>`}

function home(){
  return `<div class="top"><div><div class="sub">${new Date().toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long'})}</div><h1>Apex</h1></div>
    <button class="iconbtn glass" data-a="settings" aria-label="Settings"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">${ICON.settings}</svg></button></div>
  ${demoBanner()}
  ${cloudState==='signedout'?`<button class="btn block" data-a="login">Sign in to sync and back up your training</button>`:cloudState==='blocked'?`<button class="btn block" data-a="settings-account">Finish setting up sync</button>`:''}
  ${homeWorkout()}${homeFood()}${homeWeigh()}${homeRank()}`}

/* the week at a glance, now on Body */
function weekCards(){const d=V(),ws=weekStart(),wk=d.workouts.filter(w=>w.start>=ws);
  const mus={};for(const w of wk)for(const e of w.exercises){const m=exById(e.exId).muscle;mus[m]=(mus[m]||0)+e.sets.length}
  const mlist=Object.entries(mus).sort((a,b)=>b[1]-a[1]),mmax=Math.max(1,...mlist.map(m=>m[1]));
  const prs=[];for(const w of d.workouts.slice().reverse())for(const p of w.prs||[]){if(prs.length<5)prs.push({...p,at:w.start})}
  return `<section class="glass card"><h2>This week</h2><div class="grid3">
    <div class="tile"><b>${wk.length}</b><span>workouts</span></div>
    <div class="tile"><b>${wk.reduce((a,w)=>a+setCount(w),0)}</b><span>sets</span></div>
    <div class="tile"><b>${big(wk.reduce((a,w)=>a+volume(w),0))}</b><span>${unit()} lifted</span></div></div>
    <div class="small muted" style="margin-top:12px">${streak(d.workouts)} week${streak(d.workouts)===1?'':'s'} in a row with at least one workout</div></section>
  <section class="glass card thermal"><h2>Sets per muscle this week</h2>${mlist.length?`<div class="bars">${mlist.map(([m,n])=>`<div class="barrow"><span>${m}</span><div class="track"><i style="width:${n/mmax*100}%"></i></div><span class="num" style="text-align:right">${n}</span></div>`).join('')}</div>`:'<div class="muted small">No sets logged yet this week.</div>'}</section>
  <section class="glass card"><h2>Recent records</h2>${prs.length?`<div class="list">${prs.map(p=>`<div class="row between tap" data-a="ex" data-v="${esc(p.exId)}"><div><div style="font-weight:600">${esc(exById(p.exId).name)}</div><div class="small muted">${p.type} · ${niceDate(p.at)}</div></div><div class="row"><span class="num" style="font-weight:800">${prVal(p)}</span><span class="pr">PR</span></div></div>`).join('')}</div>`:'<div class="muted small">Records appear here when you beat a previous best.</div>'}</section>`}

function homeAction(a){if(a==='home-weigh'){go('body');setTimeout(()=>{const i=document.getElementById('bw-val');if(i){i.scrollIntoView({block:'center'});try{i.focus({preventScroll:true})}catch(e){}}},60);return true}return false}
{const ta=trainAction;trainAction=function(a){return homeAction(a)||ta.apply(this,arguments)}}
