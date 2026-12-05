/* Apex food search and Add food (phase 4; S5: this part of nutrition.js is rewritten here). Loaded right after afcd.js.
   N2 forgiving search: punctuation, accents and spacing are ignored, plurals and common names match, small typos are
      forgiven, and an exact match always ranks above a fuzzy one.
   N1 one score for every result: your own foods first, then common Australian foods (AFCD) and the built-in list, then
      branded products weighted by how often people scan them on Open Food Facts and how complete their data is.
      Baby food, infant formula, breast milk, pet food and supplements are held back unless the search names them, with a
      button after the results to show them. Near-duplicates collapse into one row.
   N4 Add food opens with the search on top and up to eight likely foods for this time of day: what you usually have
      at this meal, "same as yesterday's breakfast", and favourites. One tap on + adds the usual amount. */

/* ---------- N2: words ---------- */
const fsNorm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/&/g,' and ').replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const fsStem=w=>w.length>4&&w.endsWith('ies')?w.slice(0,-3)+'y':w.length>4&&/(ches|shes|sses|xes|oes)$/.test(w)?w.slice(0,-2):w.length>3&&w.endsWith('s')&&!/(ss|us|is)$/.test(w)?w.slice(0,-1):w;
/* the same food under another name (both directions are listed) */
const FS_SYN={yoghurt:['yogurt'],yogurt:['yoghurt'],mince:['minced','ground'],minced:['mince'],ground:['mince'],capsicum:['pepper'],prawn:['shrimp'],shrimp:['prawn'],
  fries:['chip'],chip:['fries','crisp'],crisp:['chip'],oat:['porridge','oats'],porridge:['oat'],courgette:['zucchini'],zucchini:['courgette'],eggplant:['aubergine'],aubergine:['eggplant'],
  coriander:['cilantro'],cilantro:['coriander'],rockmelon:['cantaloupe'],cantaloupe:['rockmelon'],lolly:['confectionery','candy'],candy:['lolly','confectionery'],biscuit:['cookie'],cookie:['biscuit'],
  wholemeal:['wholewheat','whole'],scone:['biscuit'],soda:['soft'],coke:['cola'],cola:['coke'],rice:['rice'],bub:['bubbles']};
/* short forms people type, expanded before matching */
const FS_SHORT=[[/\bpb\b/g,'peanut butter'],[/\boj\b/g,'orange juice'],[/\bavo\b/g,'avocado'],[/\bspag\b/g,'spaghetti'],[/\bbol\b/g,'bolognese'],[/\bchoc\b/g,'chocolate'],[/\bparmi\b|\bparma\b/g,'parmigiana'],
  [/\bbrekky\b|\bbrekkie\b/g,'breakfast'],[/\bsanga\b|\bsammie\b|\bsanger\b/g,'sandwich'],[/\bmaccas\b/g,'mcdonalds'],[/\bhash brown\b/g,'hash brown'],[/\bweetbix\b/g,'weet bix'],[/\bbrown rice\b/g,'rice brown']];
const FS_STOP=new Set(['and','with','the','of','a','an','in','some','g','gram','grams']);
const FS_COOK=/\b(cooked|baked|grilled|roasted|roast|boiled|fried|pan fried|steamed|microwaved|poached|casseroled|stewed|barbecued|bbq|toasted|drained)\b/;
const FS_COOKB=/\b(cooked|baked|grilled|roasted|roast|boiled|fried|steamed|microwaved|poached|barbecued)\b/; /* the bonus: meat, fish, veg and grains as eaten (not toast) */
const FS_RAW=/\b(raw|uncooked|dry|dried)\b/;
function fsQuery(q){let s=fsNorm(q);for(const [re,to] of FS_SHORT)s=s.replace(re,to);const all=s.split(' ').filter(Boolean),words=all.filter(w=>!FS_STOP.has(w));
  return{s,words:words.length?words:all,squash:all.join(''),raw:FS_RAW.test(s),cook:FS_COOK.test(s),spec:fsSpecText(s)}}

/* bounded Damerau-Levenshtein: number of single-letter slips between two words, or max+1 if more */
function fsDist(a,b,max){if(Math.abs(a.length-b.length)>max)return max+1;const n=b.length;let pp=null,prev=Array.from({length:n+1},(_,j)=>j);
  for(let i=1;i<=a.length;i++){const cur=[i];let best=i;for(let j=1;j<=n;j++){let v=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));
      if(pp&&i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])v=Math.min(v,pp[j-2]+1);cur[j]=v;if(v<best)best=v}
    if(best>max)return max+1;pp=prev;prev=cur}return prev[n]}

/* a food's words, worked out once */
const fsPrep=new WeakMap();
function fsWords(f){let o=fsPrep.get(f);if(o)return o;const name=fsNorm(f.n),brand=fsNorm(f.b&&f.b!=='Generic'&&f.b!=='Australian average'?f.b:''),nt=name.split(' ').filter(Boolean),all=nt.concat(brand?brand.split(' '):[]);
  o={name,nt,toks:all,stems:all.map(fsStem),squash:all.join(''),nsquash:nt.join(''),bsquash:brand.replace(/ /g,''),cook:FS_COOK.test(name),cookB:FS_COOKB.test(name),raw:FS_RAW.test(name)};fsPrep.set(f,o);return o}
/* how well one typed word matches a food: 4 exact, 3.5 same word (plural), 3 other name, 2.5 start of a word, 2 inside joined words, 1 typo, 0 no */
function fsWordScore(w,F){const st=fsStem(w);let best=0;
  for(let i=0;i<F.toks.length;i++){const t=F.toks[i];if(t===w)return 4;if(F.stems[i]===st)best=Math.max(best,3.5);if(w.length>=2&&t.startsWith(w))best=Math.max(best,2.5)}
  if(best<3)for(const s of FS_SYN[st]||FS_SYN[w]||[])if(F.stems.includes(fsStem(s)))best=Math.max(best,3);
  if(best)return best;if(w.length>=4&&F.squash.includes(w))return 2;
  if(w.length>=4){const max=w.length>=7?2:1;for(const t of F.toks){if(fsDist(w,t,max)<=max)return 1;if(t.length>w.length&&w.length>=5&&fsDist(w,t.slice(0,w.length),1)<=1)return 1}}
  return 0}

/* ---------- N1: specialty foods ---------- */
function fsSpecText(s){return /\b(infant|infants|toddler|toddlers|babies|baby (food|foods|formula|milk|cereal|rice|puree|pouch|pouches|snack|snacks|rusks?|biscuits?)|(infant|baby|toddler|follow on|growing up) (formula|milk)|formula for|breast milk|human milk|milk human|human breast|pet food|pet treats?|dog food|dog treats?|for dogs|puppy|puppies|kitten|kittens|cat food|cat treats?|for cats|supplements?|multivitamins?|(vitamin [a-z0-9]+|fish oil|iron|zinc|magnesium|calcium) (tablets?|capsules?|gummies))\b/.test(s)||/\b\d+ ?\+? ?months?\b/.test(s)}
const FS_SPEC_TAGS=/en:(baby-foods|baby-milks|infant|follow-on|growing-up-milk|pet-food|dog-food|cat-food|dietary-supplements|food-supplements|vitamins)/;
const fsMeta=new WeakMap();   /* Open Food Facts extras per result: scans, completeness, categories */
{const oi0=offItem;offItem=function(p){const it=oi0(p);if(it&&p.serving_size&&it.serv)it.servTxt=String(p.serving_size).slice(0,40);if(it)fsMeta.set(it,{pop:+p.unique_scans_n||0,comp:Math.max(0,Math.min(1,+p.completeness||0)),cats:Array.isArray(p.categories_tags)?p.categories_tags.join(' '):''});return it}}
const fsIsSpec=f=>{const F=fsWords(f),m=fsMeta.get(f);return fsSpecText(F.name+' '+F.bsquash)||!!(m&&FS_SPEC_TAGS.test(m.cats))};

/* ---------- N1: one score ----------
   text match (up to about 85) + where it comes from (your foods 40-45, AFCD 25, built-in 26, branded 0-17 by scans and data)
   − 100 if any word only matched with a typo (so exact matches always come first). */
function fsScore(f,Q,src){const F=fsWords(f);let sum=0,fuzzy=false;
  const whole=Q.squash.length>=4&&F.squash.includes(Q.squash);
  for(const w of Q.words){let s=fsWordScore(w,F);if(!s&&whole)s=2.5;if(!s)return null;if(s===1)fuzzy=true;sum+=s}
  let sc=sum/(4*Q.words.length)*60+Math.min(1,Q.words.length/Math.max(1,F.nt.length))*15;
  if(F.name===Q.s||F.nsquash===Q.squash)sc+=20;
  if(F.nt[0]){const fw=fsWordScore(Q.words[0],{toks:[F.nt[0]],stems:[fsStem(F.nt[0])],squash:F.nt[0]});sc+=fw>=3.5?8:fw?6:0}
if(Q.raw&&F.raw)sc+=6;if(Q.cook&&F.cook)sc+=4;
  if(src==='own')sc+=f.fav?45:40;else if(src==='afcd')sc+=25;else if(src==='gen')sc+=26;
  else{const m=fsMeta.get(f)||{};sc+=Math.min(10,Math.log10(1+(m.pop||0))*4)+(m.comp||0)*5+(f.au?2:0)}
  if(fuzzy)sc-=100;return sc}
function fsRank(pool,Q){const out=[],seen=new Set();
  const scored=pool.map(([f,src])=>[f,src,fsScore(f,Q,src)]).filter(x=>x[2]!=null);
  /* cooked first, but only for foods that also come raw (chicken, rice, broccoli), not bread or biscuits */
  if(!Q.raw&&!Q.cook){const rawFirst=new Set(scored.filter(x=>/\b(raw|uncooked)\b/.test(fsWords(x[0]).name)).map(x=>fsWords(x[0]).nt[0]));for(const x of scored){const F=fsWords(x[0]);if(F.cookB&&rawFirst.has(F.nt[0]))x[2]+=6}}
  scored.sort((a,b)=>b[2]-a[2]);
  for(const [f,src,sc] of scored){const F=fsWords(f),k1=F.nsquash+'|'+F.bsquash,k2=F.nsquash+'|'+Math.round((f.per&&f.per.k||0)/10);
    if(seen.has(k1)||seen.has(k2))continue;seen.add(k1);seen.add(k2);out.push({f,src,sc,spec:!Q.spec&&fsIsSpec(f)})}
  return out}

/* ---------- running a search ---------- */
let fsSeq=0,fsShowSpec=false,fsNet=null,fsLastQ='',fsWhy='';
function fsLocalPool(){const p=S.foods.map(f=>[f,'own']);if(typeof afcdData!=='undefined'&&afcdData)for(const f of afcdData)p.push([f,'afcd']);for(const f of GENERIC)p.push([f,'gen']);return p}
function fsRender(Q){const box=$('#fd-res');if(!box)return;const pool=fsLocalPool();if(Array.isArray(fsNet))for(const f of fsNet)pool.push([f,'off']);
  const all=fsRank(pool,Q),main=all.filter(r=>!r.spec).slice(0,25),spec=all.filter(r=>r.spec).slice(0,15);
  localRes=main.concat(fsShowSpec?spec:[]).map(r=>r.f);
  const row=(r,i)=>{const f=r.f,sub=r.src==='own'?(f.fav?'Favourite':'Your food')+(f.b&&f.b!=='Generic'?' · '+f.b:''):f.b||'';
    return `<button class="frow" data-a="fd-pick" data-v="l${i}"><span class="nm">${esc(f.n)}<span class="small muted" style="display:block;font-weight:400">${esc(sub)}</span></span><span class="num small muted" style="white-space:nowrap">${en(f.per.k)} ${eu()} / 100 g</span></button>`};
  const shown=main.concat(fsShowSpec?spec:[]);
  let html=shown.map(row).join('');
  if(spec.length)html+=`<button class="btn sm block fs-spec" data-a="fs-spec" aria-expanded="${fsShowSpec}">${fsShowSpec?'Hide':'Show'} ${spec.length} baby and specialty food${spec.length>1?'s':''}</button>`;
  if(fsNet==='wait')html+='<div id="fd-wait"><div class="skel" style="padding:12px 0" aria-hidden="true"><i></i><i></i><i></i></div><div class="small muted">Searching the product database…</div></div>';
  else if(fsNet===null&&Q.s)html+=`<div class="tile small"><strong>The product database could not be reached.</strong><br>${shown.length?'The results above are from your own and built-in foods. ':''}You can try again, scan the barcode, or type the numbers in.<div class="row" style="margin-top:10px"><button class="btn sm" data-a="fd-research">Try again</button><button class="btn sm" data-a="fd-quick">Quick add</button></div>${fsWhy?`<div class="muted" style="margin-top:8px;overflow-wrap:anywhere">Details: ${esc(fsWhy)}</div>`:''}</div>`;
  else if(!shown.length&&!spec.length)html+='<div class="muted small">No matches. Try fewer words, scan the barcode, or use Quick add.</div>';
  box.innerHTML=withTicks(html)}
/* local results straight away; the product database after a short pause in typing */
async function runSearch(q,local){const box=$('#fd-res');if(!box)return;q=String(q||'').trim();const sh=$('#sheet');
  if(q.length<2){fsSeq++;fsLastQ='';if(sh)sh.classList.remove('fs-on');if($('#sheet').dataset.kind==='fd-add')box.innerHTML=withTicks(fsSuggestHTML());else box.innerHTML='<div class="muted small">Type at least 2 letters.</div>';return}
  if(sh)sh.classList.add('fs-on');const seq=++fsSeq,Q=fsQuery(q);if(q!==fsLastQ){fsShowSpec=Q.spec;fsLastQ=q}
  if(typeof afcdLoad==='function'&&!afcdData){await afcdLoad();if(seq!==fsSeq)return}
  if(local){fsNet='wait';fsRender(Q);return}
  fsNet='wait';fsRender(Q);let res=null;fsWhy='';
  try{res=await foodSearch(Q.s.replace(/\s+/g,' '))}catch(e){fsWhy=(e&&e.why)||'unknown error'}
  if(seq!==fsSeq)return;fsNet=res;searchRes=res||[];fsRender(Q)}
{const ni0=nutInput;nutInput=function(t){if(t.id==='fd-q'){clearTimeout(searchTimer);const q=t.value;runSearch(q,true);searchTimer=setTimeout(()=>runSearch(q),600);return true}return ni0(t)}}

/* ---------- N4: likely foods for this time of day ---------- */
let fsSug=[];
const fsItemFromEntry=e=>{const own=S.foods.find(f=>f.n===e.n);if(own)return Object.assign({},own,{per:Object.assign({},own.per)});
  const g=e.g,x={};if(e.x)for(const k in e.x)x[k]=e.x[k]*100/g;return{n:e.n,b:'',per:{k:e.k*100/g,p:e.p*100/g,c:e.c*100/g,f:e.f*100/g,x},serv:null}};
function fsLikely(){const slot=mealNow(),base=new Date(foodDay+'T12:00').getTime(),seen=new Map();
  for(let i=1;i<=28;i++){const d=ymd(base-i*DAY);for(const e of dayList(d)){if(e.w||!(e.g>0)||e.m!==slot)continue;const k=fsNorm(e.n),o=seen.get(k)||{e,n:0,w:0,d:''};o.n++;o.w+=1+(28-i)/28;if(d>o.d){o.d=d;o.e=e}seen.set(k,o)}}
  const out=[...seen.values()].sort((a,b)=>b.w-a.w).map(o=>({item:fsItemFromEntry(o.e),g:o.e.g,why:o.n>1?`${MEALS[slot].toLowerCase()} ${o.n} times lately`:'last '+MEALS[slot].toLowerCase()}));
  const have=new Set(out.map(o=>fsNorm(o.item.n)));
  for(const f of S.foods.filter(f=>f.fav).concat(S.foods.filter(f=>!f.fav))){if(out.length>=8)break;const k=fsNorm(f.n);if(have.has(k))continue;have.add(k);out.push({item:Object.assign({},f,{per:Object.assign({},f.per)}),g:f.serv||100,why:f.fav?'favourite':'recent'})}
  return out.slice(0,8)}
function fsYesterday(){const slot=mealNow(),d=ymd(new Date(foodDay+'T12:00').getTime()-DAY),l=dayList(d).filter(e=>!e.w&&e.m===slot);return l.length?{d,l,slot}:null}
function fsSuggestHTML(){fsSug=fsLikely();const y=fsYesterday(),slot=mealNow(),k=y?y.l.reduce((a,e)=>a+(e.k||0),0):0;
  if(!fsSug.length&&!y)return '<div class="muted small" style="padding:6px 0">Foods you log show up here, sorted for the time of day.</div>';
  return `<div class="small muted fs-h">Likely for ${MEALS[slot].toLowerCase()}</div>`+(y?`<div class="row" style="gap:6px"><button class="frow" style="flex:1;min-width:0" data-a="fs-yday"><span class="nm">Same as yesterday's ${MEALS[slot].toLowerCase()}<span class="small muted" style="display:block;font-weight:400">${y.l.length} food${y.l.length>1?'s':''}: ${esc(y.l.slice(0,3).map(e=>e.n).join(', '))}${y.l.length>3?' and more':''}</span></span><span class="num small muted" style="white-space:nowrap">${en(k)} ${eu()}</span></button><button class="iconbtn fs-plus" data-a="fs-yday" aria-label="Add yesterday's ${MEALS[slot].toLowerCase()} again">+</button></div>`:'')
    +fsSug.map((s,i)=>`<div class="row" style="gap:6px"><button class="frow" style="flex:1;min-width:0" data-a="fs-pick" data-v="${i}"><span class="nm">${esc(s.item.n)}<span class="small muted" style="display:block;font-weight:400">${esc(s.why)}</span></span><span class="num small muted" style="white-space:nowrap">${r0(s.g)} g · ${en(s.item.per.k*s.g/100)} ${eu()}</span></button><button class="iconbtn fs-plus" data-a="fs-add" data-v="${i}" aria-label="Add ${esc(s.item.n)}, ${r0(s.g)} g">+</button></div>`).join('')}

/* the Add food sheet: search on top (with a barcode button), likely foods, then every other way to add */
addSheet=function(){gRestore();fsNet=undefined;fsLastQ='';if(typeof afcdLoad==='function')afcdLoad();if(!('BarcodeDetector' in window)&&!window.ZXing)loadScript('vendor/zxing-1d.min.js?v=0.23.0').catch(()=>{});
  openSheet(`<h2>Add food</h2><div class="fs-top"><input type="search" id="fd-q" placeholder="Search foods" autocomplete="off" autocapitalize="off" enterkeyhint="search" aria-label="Search foods"><button class="iconbtn fs-scan" data-a="fd-scan" aria-label="Scan a barcode"><svg viewBox="0 0 24 24">${ICON.scan}</svg></button></div>
  <div class="list fs-res" id="fd-res">${fsSuggestHTML()}</div>
  <div class="fs-more"><div class="lgrid">
    <button class="ltile" data-a="fd-scan"><svg viewBox="0 0 24 24">${ICON.scan}</svg><span>Barcode</span></button>
    <button class="ltile" data-a="fd-quick"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg><span>Quick add</span></button>
    ${aiTile('fd-label-in','Label photo','<path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h4"/>')}${aiTile('fd-meal-in','Meal photo','<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>')}
    <button class="ltile" data-a="ai-text"><svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12.500h5"/></svg><span>Describe it</span><em>AI</em></button>
    <button class="ltile" data-a="sm-open"><svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z"/></svg><span>Saved meals</span></button>
    <button class="ltile" data-a="copy-day"><svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg><span>Copy a day</span></button>
  </div>${typeof recentBlock==='function'?recentBlock():''}</div>`,'fd-add')};
/* the old Search tile and "Search instead" buttons open the same sheet with the box focused */
searchSheet=function(){addSheet();SH.full=true;sheetMeasure(true);setTimeout(()=>{const i=$('#fd-q');i&&i.focus()},300)};

/* N4: + adds the usual amount to the meal for now, with Undo; a row opens the amount screen at the usual amount */
function fsAdd(item,g){const m=mealNow(),e=addEntry(item,g,m),day=foodDay;remember(item);save(fdKey(day),'foods');if(tab==='food')render();
  const r=$('#fd-res');if(r&&!$('#sheet').classList.contains('fs-on'))r.innerHTML=withTicks(fsSuggestHTML());
  undoToast(`${item.n} added to ${MEALS[m].toLowerCase()}.`,()=>{S.food[day]=dayList(day).filter(x=>x.id!==e.id);if(!S.food[day].length)delete S.food[day];save(fdKey(day));render()})}
function foodsearchAction(a,v,b){switch(a){
  case 'fs-spec':fsShowSpec=!fsShowSpec;{const q=$('#fd-q');if(q)fsRender(fsQuery(q.value))}return true;
  case 'fs-pick':{const s=fsSug[+v];if(s)confirmSheet2(Object.assign({},s.item,{_g:s.g}),'');return true}
  case 'fs-add':{const s=fsSug[+v];if(s)fsAdd(s.item,s.g);return true}
  case 'fs-yday':{const y=fsYesterday();if(!y)return true;const day=foodDay,ids=[];for(const e of y.l){const c=cloneEntry(e,y.slot);ids.push(c.id);(S.food[day]||(S.food[day]=[])).push(c)}save(fdKey(day));closeSheet();if(tab!=='food')go('food');else render();
    undoToast(`Yesterday's ${MEALS[y.slot].toLowerCase()} added.`,()=>{S.food[day]=dayList(day).filter(x=>!ids.includes(x.id));if(!S.food[day].length)delete S.food[day];save(fdKey(day));render()});return true}
  }return false}

(()=>{const st=document.createElement('style');st.textContent=`
.fs-top{display:flex;gap:8px;align-items:center;margin-bottom:6px}.fs-top input{flex:1;min-width:0}
.fs-scan{flex:none;width:48px;height:48px;background:var(--surface-2)}.fs-scan svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.fs-res{margin-top:6px}.fs-h{padding-top:6px}
.fs-plus{flex:none;font-size:24px;font-weight:600;background:var(--surface-2);color:var(--ink)}
.fs-spec{margin-top:10px}
#sheet.fs-on .fs-more{display:none}`;document.head.appendChild(st)})();

/* ---------- N3: everyday serving units ----------
   data/ausnut-measures.json: {AFCD public food key: [[measure, grams], ...]} from AUSNUT 2023 Food measures
   (© Food Standards Australia New Zealand, CC BY 4.0; see data/AUSNUT-LICENCE.md). Loaded when Add food opens,
   cached by the service worker. Chips show "1 medium banana · 127 g"; a tap puts the grams in the box, so grams stay one tap away. */
let fsMeasures=null,fsMeasP=null;
function fsMeasLoad(){return fsMeasP||(fsMeasP=fetch('data/ausnut-measures.json?v=1').then(r=>r.ok?r.json():null).then(j=>fsMeasures=j).catch(()=>{fsMeasP=null;return null}))}
const FS_SIZE=/^(small|medium|large|regular|mini|thick|thin|extra large|jumbo|single serve)$/;
function fsUnitLabel(l){const m=l.match(/^(.*?) \((.*)\)$/);if(m&&FS_SIZE.test(m[2]))return `1 ${m[2]} ${m[1]}`;return '1 '+l}
function fsUnits(item){if(!fsMeasures)return[];let key=item.afcd;
  if(!key&&item.b==='Australian average'&&typeof afcdData!=='undefined'&&afcdData){const f=afcdData.find(x=>x.n===item.n);key=f&&f.afcd}
  return key&&fsMeasures[key]?fsMeasures[key].map(([l,g])=>[g,fsUnitLabel(l)]):[]}
/* serving text from the packet ("2 biscuits (30 g)") when it says more than the grams */
const fsServLabel=item=>item.servTxt&&/[a-z]{3,}/i.test(item.servTxt.replace(/\b(g|ml|grams?|serving|serve)\b/gi,''))?item.servTxt:null;
function fsPatchAmount(item){const box=$('#sheet .hscroll');if(!box||nutItem!==item||box.dataset.units)return;box.dataset.units='1';
  const sl=fsServLabel(item),sc=sl&&box.querySelector(`[data-a="fd-amt"][data-v="${item.serv}"]`);if(sc&&sc.firstChild&&sc.firstChild.nodeType===3)sc.firstChild.nodeValue=sl;
  const u=fsUnits(item);if(!u.length)return;{const i=u.findIndex(x=>/ medium /.test(x[1]));if(i>0)u.unshift(u.splice(i,1)[0])} /* the medium one first */
  box.insertAdjacentHTML('afterbegin',withTicks(u.map(([g,l])=>`<button class="chip" data-a="fd-amt" data-v="${g}">${esc(l)} · ${r0(g)} g</button>`).join('')));
  /* no usual amount and no packet serving: start at the medium (or first) measure instead of 100 g */
  if(!item._g&&!item.serv){const pick=u[0],gi=$('#fd-g');if(gi&&gi.value==='100'){gi.value=r0(pick[0]);totLine()}}}
{const cs0=confirmSheet2;confirmSheet2=function(item,note){const r=cs0.apply(this,arguments);if(fsMeasures||!item.afcd&&item.b!=='Australian average')fsPatchAmount(item);else fsMeasLoad().then(()=>fsPatchAmount(item));return r}}
{const as0=addSheet;addSheet=function(){const r=as0.apply(this,arguments);fsMeasLoad();return r}}
