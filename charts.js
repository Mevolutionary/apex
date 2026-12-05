/* P1 One chart style, used by every line chart (Body weight trend, exercise estimated 1RM).
   - A thin line, a soft band for the range around it, labels on the line itself (no legend), the unit once on the axis.
   - Labels are HTML laid over the drawing, so they follow the text size setting; the drawing stretches to fit.
   - Drag across a chart to scrub: a rule, a dot and the date and value follow the finger, with a haptic tick per point.
     Vertical drags still scroll (touch-action: pan-y), and page swipes and sheet drags skip charts (.chw).
   - Arrow keys scrub too when the chart has focus; VoiceOver reads a one-line summary. */
(()=>{const st=document.createElement('style');st.textContent=`
.chw{position:relative;height:186px;touch-action:pan-y;-webkit-user-select:none;user-select:none;outline-offset:4px;border-radius:12px}
.chp{position:absolute;left:0;right:0;top:32px;bottom:22px}
.chp svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.chy,.chx{position:absolute;font-size:11px;line-height:1;color:var(--ink-3);font-variant-numeric:tabular-nums;white-space:nowrap;pointer-events:none}
.chy.top{font-weight:700;color:var(--ink-2)}
.chy{left:0;transform:translateY(calc(-100% - 3px))}
.chx{bottom:0}.chx.r{right:0}
.chd{position:absolute;width:9px;height:9px;margin:-4.5px 0 0 -4.5px;border-radius:50%;background:var(--ink);pointer-events:none}
.chd.ring{background:var(--bg);box-shadow:inset 0 0 0 2px var(--ink)}
.chl{position:absolute;font-size:12px;font-weight:700;line-height:1;color:var(--ink);white-space:nowrap;pointer-events:none;text-shadow:0 0 3px var(--bg),0 0 6px var(--bg)}
.chl small{font-weight:600;color:var(--ink-2);font-size:inherit}
.chc{position:absolute;top:0;bottom:0;width:1px;margin-left:-.5px;background:var(--ink-2);display:none;pointer-events:none}
.chr{position:absolute;top:0;font-size:13px;font-weight:700;line-height:1.1;color:var(--ink);white-space:nowrap;display:none;pointer-events:none;font-variant-numeric:tabular-nums}
.chr small{display:block;font-size:11px;font-weight:600;color:var(--ink-2)}
.chw.scrub .chc,.chw.scrub .chr{display:block}
.chw.scrub .chl,.chw.scrub .chy.top{visibility:hidden}
.chw.scrub .chd.cur{display:block}.chd.cur{display:none}
.chcap{font-size:13px;color:var(--ink-2);margin-top:8px}
`;document.head.appendChild(st)})();

const CH={};// key -> {pts, unit, date} for scrubbing; replaced on every draw, so it never grows past the charts on screen
/* a few round axis values covering lo..hi */
function chTicks(lo,hi){if(hi-lo<1){const m=(hi+lo)/2;lo=m-.5;hi=m+.5}/* a flat line still gets an axis */const span=Math.max(hi-lo,1e-6),raw=span/2,mag=10**Math.floor(Math.log10(raw)),step=[1,2,2.5,5,10].map(m=>m*mag).find(s=>s>=raw)||10*mag;
  const a=Math.floor(lo/step)*step,b=Math.ceil(hi/step)*step,t=[];for(let v=a;v<=b+step/2;v+=step)t.push(Math.round(v*100)/100);return t}
const chDate=(t,o)=>new Date(t).toLocaleDateString(undefined,o||{day:'numeric',month:'short'});
const chN=v=>String(Math.round(v*10)/10);
/* o: {pts:[{t,v,lo,hi,sub}], unit, label (what the line is), marks:[{i,text}], caption, empty, dateFmt}
   v, lo and hi are already in the unit shown. */
function apexChart(key,o){const p=o.pts;if(p.length<2)return `<div class="muted small">${o.empty}</div>`;
  const vals=p.flatMap(x=>[x.v,x.lo??x.v,x.hi??x.v]),ticks=chTicks(Math.min(...vals),Math.max(...vals)),lo=ticks[0],hi=ticks[ticks.length-1],t0=p[0].t,t1=Math.max(p[p.length-1].t,t0+1);
  const X=t=>(t-t0)/(t1-t0)*100,Y=v=>(1-(v-lo)/Math.max(1e-6,hi-lo))*100,f=n=>n.toFixed(2);
  const dateFmt=o.dateFmt||(t1-t0>300*DAY?{month:'short',year:'numeric'}:{day:'numeric',month:'short'});// a year or more shows months and years, never "Dec 26" for December 2026
  CH[key]={pts:p.map(x=>({...x,x:X(x.t),y:Y(x.v)})),unit:o.unit,dateFmt};
  const line=p.map((x,i)=>(i?'L':'M')+f(X(x.t)*10)+' '+f(Y(x.v)*10)).join(' ');
  const band=p.some(x=>x.lo!=null)?p.map((x,i)=>(i?'L':'M')+f(X(x.t)*10)+' '+f(Y(x.hi??x.v)*10)).join(' ')+' '+p.slice().reverse().map(x=>'L'+f(X(x.t)*10)+' '+f(Y(x.lo??x.v)*10)).join(' ')+' Z':'';
  const last=p.length-1,best=o.best!=null?o.best:null;
  /* a label sits beside its point, flipped to stay inside the chart and moved below the line near the top */
  /* a label goes on the side of the point away from the line next to it: where the line comes from above, below it, and the other way round */
  const lab=(i,html,cls)=>{const x=X(p[i].t),y=Y(p[i].v),right=x>60,span=p.filter(q=>right?X(q.t)<x&&X(q.t)>x-35:X(q.t)>x&&X(q.t)<x+35),near=span.length?span.reduce((a,q)=>a+Y(q.v),0)/span.length:y,below=y<28||(near<y-2&&y<78);
    return `<span class="chl ${cls||''}" style="left:${f(x)}%;top:${f(y)}%;transform:translate(${right?'calc(-100% - 9px)':'9px'},${below?'6px':'calc(-100% - 6px)'})">${html}</span>`};
  const showBest=best!=null&&best!==last&&!(Math.abs(X(p[best].t)-X(p[last].t))<30&&Math.abs(Y(p[best].v)-Y(p[last].v))<22);
  const sum=`${o.label}: ${chN(p[last].v)} ${o.unit} on ${chDate(p[last].t,{day:'numeric',month:'long'})}, from ${chN(p[0].v)} ${o.unit} on ${chDate(p[0].t,{day:'numeric',month:'long',year:'numeric'})}${showBest||best===last?`, best ${chN(p[best].v)} ${o.unit}`:''}. ${p.length} points.`;
  return `<div class="chw" data-ch="${esc(key)}" tabindex="0" role="img" aria-label="${esc(sum)}">
    <div class="chp" aria-hidden="true"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none">
      ${ticks.map(v=>`<line x1="0" x2="1000" y1="${f(Y(v)*10)}" y2="${f(Y(v)*10)}" stroke="var(--sep)" stroke-width="1" vector-effect="non-scaling-stroke"/>`).join('')}
      ${band?`<path d="${band}" fill="rgb(255 255 255 / .1)"/>`:''}
      <path d="${line}" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>
      ${ticks.slice(1).map((v,k,a)=>`<span class="chy${k===a.length-1?' top':''}" style="top:${f(Y(v))}%">${chN(v)}${k===a.length-1?' '+esc(o.unit):''}</span>`).join('')}
      ${showBest||best===last&&best!=null?`<i class="chd ring" style="left:${f(X(p[best].t))}%;top:${f(Y(p[best].v))}%"></i>`:''}
      <i class="chd" style="left:${f(X(p[last].t))}%;top:${f(Y(p[last].v))}%"></i>
      ${showBest?lab(best,o.bestText(p[best])):''}${lab(last,o.lastText(p[last]))}
      <i class="chc"></i><i class="chd cur"></i><span class="chr"></span></div>
    <span class="chx">${chDate(t0,dateFmt)}</span><span class="chx r">${chDate(t1,dateFmt)}</span></div>${o.caption?`<div class="chcap">${o.caption}</div>`:''}`}

/* scrubbing */
let chS=null;// {w: wrapper, key, i}
function chShow(w,i){const c=CH[w.dataset.ch];if(!c)return;i=Math.max(0,Math.min(c.pts.length-1,i));const pt=c.pts[i],same=chS&&chS.w===w&&chS.i===i;if(same&&w.classList.contains('scrub'))return;// nothing to redraw until the finger reaches another point
  w.classList.add('scrub');const rule=w.querySelector('.chc'),dot=w.querySelector('.chd.cur'),r=w.querySelector('.chr');
  rule.style.left=pt.x+'%';dot.style.left=pt.x+'%';dot.style.top=pt.y+'%';
  r.innerHTML=`${chN(pt.v)} ${esc(c.unit)}<small>${chDate(pt.t,{weekday:'short',day:'numeric',month:'short',year:new Date(pt.t).getFullYear()===new Date().getFullYear()?undefined:'numeric'})}${pt.sub?' · '+esc(pt.sub):''}</small>`;
  r.style.top='-32px';r.style.left=pt.x>70?'auto':pt.x<30?'0':pt.x+'%';r.style.right=pt.x>70?'0':'auto';r.style.transform=pt.x>=30&&pt.x<=70?'translateX(-50%)':'none';
  if(!same&&chS&&chS.w===w&&typeof haptic==='function')haptic();
  chS={w,i}}
function chAt(w,cx){const c=CH[w.dataset.ch],b=w.querySelector('.chp').getBoundingClientRect();if(!c)return 0;const x=(cx-b.left)/b.width*100;
  let k=0;for(let i=1;i<c.pts.length;i++)if(Math.abs(c.pts[i].x-x)<Math.abs(c.pts[k].x-x))k=i;return k}
function chEnd(){if(chS){chS.w.classList.remove('scrub');chS=null}}
document.addEventListener('pointerdown',e=>{const w=e.target.closest&&e.target.closest('.chw');if(!w||e.button>0)return;chEnd();chS={w,i:-1};chShow(w,chAt(w,e.clientX));try{w.setPointerCapture(e.pointerId)}catch(_){}});
document.addEventListener('pointermove',e=>{if(chS&&e.buttons!==0||chS&&e.pointerType==='touch')chShow(chS.w,chAt(chS.w,e.clientX))});
for(const ev of ['pointerup','pointercancel'])document.addEventListener(ev,chEnd);
document.addEventListener('keydown',e=>{const w=e.target.closest&&e.target.closest('.chw');if(!w)return;const c=CH[w.dataset.ch];if(!c)return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();const i=chS&&chS.w===w?chS.i:c.pts.length-1;if(!chS||chS.w!==w)chS={w,i};chShow(w,i+(e.key==='ArrowRight'?1:-1))}
  else if(e.key==='Escape')chEnd()});
document.addEventListener('focusout',e=>{if(chS&&e.target===chS.w)chEnd()});

/* Body: trend weight, with the past week's scale readings as the band */
function chart(list){const pts=list.slice(-90),tr=trend(list).slice(-90),U=v=>unit()==='lb'?v*LB:v;
  const P=pts.map((w,i)=>{const t=new Date(w.d+'T12:00').getTime(),wk=pts.filter(x=>x.d<=w.d&&new Date(x.d+'T12:00').getTime()>t-7*DAY).map(x=>x.kg).concat([tr[i]]);
    return{t,v:U(tr[i]),lo:U(Math.min(...wk)),hi:U(Math.max(...wk)),sub:'scale '+disp(w.kg)}});
  return apexChart('weight',{pts:P,unit:unit(),label:'Trend weight',empty:'Add two or more weigh-ins to see your trend.',
    lastText:p=>`Trend ${chN(p.v)}`,caption:'The line is your trend weight. The shading is the range of your scale readings over the week before each point. Drag across to see each day.'})}

/* Exercise sheet: estimated 1RM per session, with the last three sessions' range as the band */
function lineChart(pts){const U=v=>unit()==='lb'?v*LB:v;let best=0;pts.forEach((p,i)=>{if(p.v>=pts[best].v-1e-9)best=i});// a tie goes to the latest, so best and latest share one label
  const P=pts.map((p,i)=>{const w=pts.slice(Math.max(0,i-2),i+1).map(x=>x.v);return{t:p.t,v:U(p.v),lo:U(Math.min(...w)),hi:U(Math.max(...w))}});
  return apexChart('e1rm',{pts:P,unit:unit(),label:'Estimated one-rep max',best,empty:'Log this in two or more sessions to see a chart.',
    lastText:p=>`${chN(p.v)} <small>latest${best===pts.length-1?' · best':''}</small>`,bestText:p=>`Best ${chN(p.v)}`,caption:'The shading is your range over the last three sessions. Drag across to see each one.'})}
