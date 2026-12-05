/* V1 grouped layout (chosen by Asher, 5 Dec 2026). Five places: Home, Train, Food, Body, Ranks.
   - Train holds History and Studies, Body holds Progress, Ranks holds the Leaderboard, each as a switch at the top of the screen.
   - Coach and Ask are rows at the bottom of Home.
   - The dock is still customisable. The default (Home, Train, Food, Body, Ranks) applies only to people who never changed theirs;
     a customised dock (S.settings.dock) is left exactly as it is, and nothing stored changes.
   - navParent(tab) is the dock place a screen belongs to: the dock lights it and page swipes move from it. A screen whose group
     is not in someone's dock (say they docked History itself) stands on its own as before. */
const navGrouped=()=>true;
const NAV_PARENT={history:'train',studies:'train',board:'ranks',progress:'body',coach:'home',ask:'home'};
const NAV_SUBS={train:[['train','Workout'],['history','History'],['studies','Studies']],ranks:[['ranks','Ranks'],['board','Leaderboard']],body:[['body','Weight'],['progress','Progress']]};
function navParent(t){const d=dock();if(!navGrouped()||d.includes(t))return t;return NAV_PARENT[t]&&d.includes(NAV_PARENT[t])?NAV_PARENT[t]:t}
(()=>{const st=document.createElement('style');st.textContent=`
.subnav{display:flex;padding:3px;border-radius:12px;background:var(--surface);margin:0 0 2px}
.subnav button{flex:1;min-height:44px;border-radius:9px;font-size:14px;font-weight:600;color:var(--ink-2)}
.subnav button.on{background:var(--surface-3);color:var(--ink)}
.hl-more{background:var(--surface);border-radius:var(--r);overflow:hidden}
`;document.head.appendChild(st)})();

{const r0=render;render=function(){const r=r0.apply(this,arguments);if(!navGrouped())return r;const p=navParent(tab),subs=NAV_SUBS[p];
  if(subs&&p!==tab||subs&&!(tab==='train'&&S.active)){const v=document.getElementById('view');
    v.insertAdjacentHTML('afterbegin',`<div class="subnav" role="tablist" aria-label="${ITEMS[p].label}">${subs.filter(s=>ITEMS[s[0]]).map(s=>`<button role="tab" aria-selected="${s[0]===tab}" class="${s[0]===tab?'on':''}" data-a="tab" data-v="${s[0]}">${s[1]}</button>`).join('')}</div>`)}
  return r}}
{const h0=home;home=function(){const html=h0.apply(this,arguments);if(!navGrouped())return html;
  const row=(id,label,sub)=>ITEMS[id]?`<button class="sp-row" data-a="tab" data-v="${id}"><span class="sp-ic" aria-hidden="true"><svg viewBox="0 0 24 24">${ICON[id]}</svg></span><span class="sp-l">${label}<small>${sub}</small></span><svg class="sp-chev" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>`:'';
  return html+`<div class="hl-more">${row('coach','Coach','Your plan and why it suits you')}${row('ask','Ask','Questions about your own numbers')}</div>`}}
