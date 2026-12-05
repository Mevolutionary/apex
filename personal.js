/* Phase 8 Personalisation: how Apex looks and how you control it, as its own group in Settings (V2).
   Every choice lives in one small object, S.settings.pers, so it is saved and synced with the settings document
   (IndexedDB on the device, users/<uid>/data/settings when signed in). A missing value means today's behaviour,
   so nobody sees a change until they pick something.
   U1 Removing sets: Swipe (default), Button or Both. The button and the swipe guard are in train.js (setsMode). */
const PERS_DEF={sets:'swipe'};
const persGet=k=>{const p=S.settings.pers||{};return p[k]!=null?p[k]:PERS_DEF[k]};
function persSet(k,v){const p=Object.assign({},S.settings.pers||{});if(v===PERS_DEF[k])delete p[k];else p[k]=v;
  if(Object.keys(p).length)S.settings.pers=p;else delete S.settings.pers;save('settings')}

SP_LABEL.pers='Personalisation';
SP_ICON.pers='<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>';
SP_KW.pers='personalisation personalization customise customize look control remove delete sets swipe minus button';
SP_GROUPS[1].splice(1,0,'pers');

function persBody(){const seg=(k,opts)=>`<div class="seg">${opts.map(o=>`<button data-a="pers" data-k="${k}" data-v="${o[0]}" class="${persGet(k)===o[0]?'on':''}" aria-pressed="${persGet(k)===o[0]}">${o[1]}</button>`).join('')}</div>`;
  const m=persGet('sets');
  return `<div><div class="row between" style="flex-wrap:wrap;gap:8px"><span>Removing sets</span>${seg('sets',[['swipe','Swipe'],['button','Button'],['both','Both']])}</div>
    <div class="small muted" style="margin-top:6px">${m==='swipe'?'Swipe a set to the left to remove it.':m==='button'?'A − button beside Add set removes the last unticked set. Swiping is off.':'Swipe a set to the left, or use the − button beside Add set.'} Undo is in the message that follows.</div></div>`}
{const g0=spGroupHTML;spGroupHTML=function(g){return g==='pers'?persBody():g0.apply(this,arguments)}}
{const s0=spSummary;spSummary=function(g){if(g!=='pers')return s0.apply(this,arguments);return 'Remove sets by '+{swipe:'swipe',button:'button',both:'swipe or button'}[persGet('sets')]}}

function persAction(a,v,b){if(a!=='pers'||!b||!b.dataset)return false;const k=b.dataset.k;if(!(k in PERS_DEF))return true;
  persSet(k,v);if(typeof haptic==='function')haptic();spRefresh();render();return true}
{const ta=trainAction;trainAction=function(a,v,b){return persAction(a,v,b)||ta.apply(this,arguments)}}
