/* S6 security.
   Backups that include progress photos are locked with a password, because photos are the most private thing in Apex
   (in the cloud they are already encrypted with the account's vault key). The file is AES-GCM encrypted with a key made
   from the password by PBKDF2-SHA-256 (310,000 rounds, random salt). Apex never stores the password: a forgotten one
   cannot be recovered. Restoring asks for it; files from before 0.87 (not locked) still restore as before.
   Backups without photos stay plain JSON, readable in any text editor. */
const BK_ITER=310000;
async function bkKey(pass,salt,iter){const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:iter,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function bkSeal(text,pass){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),k=await bkKey(pass,salt,BK_ITER);
  const c=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(text));
  return JSON.stringify({app:'apex',enc:1,note:'Apex backup with progress photos, locked with a password. Restore it in Apex: Settings › Privacy › Restore from a backup file.',kdf:'PBKDF2-SHA-256',iter:BK_ITER,salt:b64(salt),iv:b64(iv),exported:new Date().toISOString(),data:b64(c)})}
async function bkOpen(o,pass){const iter=Math.min(2e6,Math.max(1e5,+o.iter||BK_ITER)),k=await bkKey(pass,unb64(o.salt),iter);
  return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(o.iv)},k,unb64(o.data)))}
const bkIsLocked=o=>!!(o&&o.app==='apex'&&o.enc===1&&typeof o.data==='string'&&typeof o.salt==='string'&&typeof o.iv==='string');

/* making one: ask for a password first (only when there are photos to protect) */
{const bw0=backupWithPhotos;backupWithPhotos=function(){if(!S.weights.some(w=>w.p))return bw0.apply(this,arguments);
  openSheet(`<h2>Backup with photos</h2><p>Progress photos are private, so this file is locked with a password. You need the password to restore it. Apex does not keep it and cannot recover it, so write it down somewhere safe.</p>
    <div class="stack"><input type="password" id="bk-a" autocomplete="new-password" placeholder="Password, at least 8 characters" aria-label="Password, at least 8 characters">
    <input type="password" id="bk-b" autocomplete="new-password" placeholder="Same password again" aria-label="Same password again">
    <button class="btn primary block" data-a="bk-make">Make locked backup</button></div>`,'bkpass')}}
async function bkMake(){const a=($('#bk-a')||{}).value||'',b=($('#bk-b')||{}).value||'';
  if(a.length<8){toast('Use at least 8 characters.');return}if(a!==b){toast('The two passwords do not match.');return}
  const btn=document.querySelector('#sheet [data-a="bk-make"]');if(btn){btn.textContent='Locking…';btn.setAttribute('aria-disabled','true')}
  const dates=S.weights.filter(w=>w.p).map(w=>w.d),photos=[];for(const d of dates){try{const v=await phGet(d);if(v&&v.img)photos.push({d,img:v.img,th:v.th||null})}catch(e){}}
  let data;try{data=await bkSeal(JSON.stringify({app:'apex',version:1,exported:new Date().toISOString(),...S,photos}),a)}catch(e){toast('Could not lock the backup on this browser.');closeSheet();return}
  const name='apex-backup-photos-'+ymd(Date.now())+'.json';lsSet('.lastBackup',String(Date.now()));closeSheet();
  let file=null;try{file=new File([data],name,{type:'application/json'})}catch(e){}
  try{if(file&&navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file]});return}}catch(e){if(e&&e.name==='AbortError')return}
  try{const l=document.createElement('a');l.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));l.download=name;document.body.appendChild(l);l.click();l.remove();toast('Locked backup with '+photos.length+' photo'+(photos.length===1?'':'s')+' downloaded.')}catch(e){toast('Could not export a backup on this browser.')}}

/* restoring one: unlock, then hand the plain backup to the usual restore (photos and the Replace everything? check) */
let bkPending=null;
{const rs0=restore;restore=function(text){let o=null;try{o=JSON.parse(text)}catch(e){}if(!bkIsLocked(o))return rs0.apply(this,arguments);bkPending={o,rs0};
  openSheet(`<h2>Locked backup</h2><p>This backup includes progress photos, so it is locked. Enter the password chosen when it was made.</p>
    <div class="stack"><input type="password" id="bk-p" autocomplete="current-password" placeholder="Backup password" aria-label="Backup password"><button class="btn primary block" data-a="bk-open">Unlock and continue</button></div>`,'bkopen')}}
async function bkUnlock(){const p=bkPending,i=$('#bk-p');if(!p||!i)return;let plain;try{plain=await bkOpen(p.o,i.value)}catch(e){i.value='';toast('Wrong password, or the file is damaged.');return}
  bkPending=null;p.rs0(plain)}

function secureAction(a){switch(a){case 'bk-make':bkMake();return true;case 'bk-open':bkUnlock();return true}return false}
{const ta=trainAction;trainAction=function(a){return secureAction(a)||ta.apply(this,arguments)}}
document.addEventListener('keydown',ev=>{if(ev.key==='Enter'&&ev.target&&ev.target.id==='bk-p'){ev.preventDefault();bkUnlock()}});
