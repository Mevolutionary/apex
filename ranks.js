/* P2 Ranks. Each lift leads with what it takes to rank up: the weight route first (the weight for the reps of your best set),
   then the reps route (more reps at the weight of your best set), around a progress ring.
   The maths is the same as the ranks themselves (rankFor in index.html): an Epley estimated one-rep max, reps counted
   up to E1RM_MAX_REPS, the DOTS bodyweight scaling already in nextKg. Weights round up to the next plate step
   (2.5 kg or 5 lb), so lifting what it says always ranks you up. */
(()=>{const st=document.createElement('style');st.textContent=`
.rk{display:grid;grid-template-columns:auto 1fr;gap:14px;align-items:center}
.rkring{position:relative;display:grid;place-items:center;flex:none}
.rkring svg.ring{position:absolute;inset:0;transform:rotate(-90deg)}
.rk-h{display:flex;justify-content:space-between;align-items:baseline;gap:10px}
.rk-h h3{font-size:16px;font-weight:800}
.rk-t{font-weight:800;font-size:14px;white-space:nowrap}
.rk-k{font-size:13px;font-weight:600;color:var(--ink-2);margin-top:6px}
.rk-v{font-family:var(--display);font-size:22px;font-weight:900;line-height:1.15;font-variant-numeric:tabular-nums}
.rk-s{font-size:14px;color:var(--ink);margin-top:1px;font-variant-numeric:tabular-nums}
.rk-m{font-size:12px;color:var(--ink-2);margin-top:6px;font-variant-numeric:tabular-nums}
`;document.head.appendChild(st)})();

/* the next tier for a lift, two ways: {tier, wAdd, wR, rW, rR, bw} with weights in kg; null when unranked or at the top */
function rankUp(id){const r=rankFor(id);if(!r||!r.nextKg)return null;const ex=exById(id),b=bestOf(V().workouts,id);if(!b)return null;
  const E=r.nextKg+1e-6,bw=ex.bw?bwNow():0,step=unit()==='lb'?5/LB:2.5,reps=Math.min(Math.max(b.r||1,1),E1RM_MAX_REPS);
  const loadFor=n=>n<=1?E:E/(1+n/30);// total load needed for n reps
  const wAdd=Math.ceil((loadFor(reps)-bw)/step-1e-9)*step;
  const out={tier:r.tier+1,bw:!!ex.bw,wAdd:Math.max(0,wAdd),wR:reps,rW:b.w||0,rR:null};
  if(ex.bw&&wAdd<=0)out.wAdd=null;// bodyweight alone is enough for those reps: only the reps route makes sense
  const load=(b.w||0)+bw;if(load>0){const n=Math.max(2,Math.ceil(30*(E/load-1)-1e-9));if(n<=E1RM_MAX_REPS&&n>(b.r||0))out.rR=n}
  return out}
const rkW=(u,kg)=>u.bw?(kg>0?'+'+disp(kg)+' '+unit():'bodyweight'):disp(kg)+' '+unit();
/* the two lines a card shows; also used by the exercise sheet */
function rankUpLines(id){const u=rankUp(id);if(!u)return null;const w=u.wAdd!=null?`${rkW(u,u.wAdd)} × ${u.wR}`:null,r=u.rR?`${u.rR} reps at ${rkW(u,u.rW)}`:null;
  return{to:TIERS[u.tier][0],main:w||r,alt:w&&r?'or '+r:''}}
function rankUpLine(id){const l=rankUpLines(id);return l&&l.main?`To reach ${l.to}: ${l.main}${l.alt?', '+l.alt:''}.`:''}

/* the emblem inside a ring showing progress to the next tier */
function rankRing(tier,prog,size,label){const s=size,r=s/2-3,c=2*Math.PI*r,em=Math.round(s*.68);
  return `<div class="rkring" style="width:${s}px;height:${s}px" role="img" aria-label="${esc(label)}"><svg class="ring" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" aria-hidden="true">
    <circle cx="${s/2}" cy="${s/2}" r="${r}" fill="none" stroke="var(--surface-3)" stroke-width="4"/>
    ${prog>0?`<circle cx="${s/2}" cy="${s/2}" r="${r}" fill="none" stroke="var(--ink)" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(c*Math.min(1,prog)).toFixed(1)} ${c.toFixed(1)}"/>`:''}</svg>${emblem(tier,em)}</div>`}

function ranks(){const bw=bwNow(),o=overall();
  const oLabel=o?(o.tier<6?`${TIERS[o.tier][0]}, ${Math.round(o.prog*100)}% of the way to ${TIERS[o.tier+1][0]}`:`${TIERS[o.tier][0]}, the top tier`):'Unranked';
  return `<div class="top"><h1>Ranks</h1><button class="info" data-a="info" data-v="ranks">How ranks work</button></div>${demoBanner()}
  ${!bw?'<div class="banner">Log your bodyweight on the Body tab. Ranks compare each lift to your bodyweight.</div>':''}
  <section class="glass card"><div class="rk">${rankRing(o?o.tier:0,o&&o.tier<6?o.prog:o?1:0,76,oLabel)}<div><div class="small muted">Overall</div><div class="num" style="font-size:26px;font-weight:900">${o?TIERS[o.tier][0]:'Unranked'}</div>
    <div class="rk-m" style="margin-top:2px">${o?(o.tier<6?`${Math.round(o.prog*100)}% of the way to ${TIERS[o.tier+1][0]}`:'Top tier reached')+' · ':''}At ${disp(bw)||'—'} ${unit()} bodyweight</div></div></div></section>
  ${Object.keys(STD).map(id=>{const r=rankFor(id),ex=exById(id),l=r?rankUpLines(id):null;
    const lead=!r?`<div class="rk-s" style="margin-top:6px;color:var(--ink-2)">${bw?'Log a set to rank this lift.':'Log your bodyweight to rank this lift.'}</div>`
      :l&&l.main?`<div class="rk-k">To reach ${l.to}</div><div class="rk-v">${l.main}</div>${l.alt?`<div class="rk-s">${l.alt}</div>`:''}`
      :r.tier>=6?'<div class="rk-k">Top tier reached</div>':'';
    const ringLabel=r?(r.tier<6?`${TIERS[r.tier][0]}, ${Math.round(r.prog*100)}% of the way to ${TIERS[r.tier+1][0]}`:`${TIERS[r.tier][0]}, the top tier`):'Not ranked';
    return `<section class="glass card tap" role="button" tabindex="0" data-a="ex" data-v="${id}"><div class="rk">${rankRing(r?r.tier:0,r?(r.tier<6?r.prog:1):0,64,ringLabel)}<div style="min-width:0">
      <div class="rk-h"><h3>${ex.name}</h3><span class="rk-t" style="color:${r?'var(--ink)':'var(--ink-3)'}">${r?TIERS[r.tier][0]:'Not logged'}</span></div>${lead}
      ${r?`<div class="rk-m">Est. 1RM ${disp(r.kg)} ${unit()} · ${r.plain.toFixed(2)}× bodyweight</div>`:''}</div></div></section>`}).join('')}
  <section class="glass card"><h2>Tiers</h2><div class="tiers">${TIERS.map((t,i)=>`<span class="tierchip">${emblem(i,30)}${t[0]}</span>`).join('')}</div></section>`}
