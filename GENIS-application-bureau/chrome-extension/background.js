const GENIS_MATCHES=['https://sopp24.github.io/G.E.N.I.S/*','http://localhost/*','http://127.0.0.1/*'];
const KEY=id=>'genisBridge:'+String(id);
const WKEY=id=>'genisWin:'+String(id); // fenêtres Chrome ouvertes depuis GENIS : { windowId, genisTabId }
const MAX_URLS=20,MAX_URL_LEN=2048;
const isGenisUrl=v=>GENIS_MATCHES.some(p=>typeof v==='string'&&v.startsWith(p.replace('/*','')));
const isWebUrl=v=>{if(typeof v!=='string'||v.length>MAX_URL_LEN)return false;try{const u=new URL(v);return u.protocol==='https:'||u.protocol==='http:';}catch{return false;}};
async function getBridgeForGenis(id){const all=await chrome.storage.session.get(null);return Object.entries(all).find(([k,x])=>k.startsWith('genisBridge:')&&x&&x.genisTabId===id)?.[1]||null;}
async function disconnectSource(id,notify=true){const key=KEY(id),found=await chrome.storage.session.get(key),state=found[key];await chrome.storage.session.remove(key);if(state&&notify)try{await chrome.tabs.sendMessage(state.genisTabId,{type:'GENIS_CHROME_STOP'});}catch{}}
async function connectActiveTab(targetId){
 const [source]=await chrome.tabs.query({active:true,lastFocusedWindow:true});
 if(!source||typeof source.id!=='number')throw new Error('Aucun onglet Chrome actif.');
 if(source.id===targetId)throw new Error('Choisis un onglet GENIS différent de l’onglet à afficher.');
 const genis=await chrome.tabs.get(targetId);if(!isGenisUrl(genis.url))throw new Error('L’onglet de destination n’est pas une page GENIS autorisée.');
 const page=await chrome.tabs.get(source.id),previous=await getBridgeForGenis(targetId);
 if(previous)await disconnectSource(previous.sourceTabId,true);await disconnectSource(source.id,false);
 let streamId;
 try{streamId=await chrome.tabCapture.getMediaStreamId({targetTabId:source.id,consumerTabId:targetId});}
 catch(e){throw new Error('Chrome n’a pas pu capturer cet onglet. Clique sur l’extension depuis l’onglet à afficher, puis réessaie. '+(e?.message||''));}
 await chrome.storage.session.set({[KEY(source.id)]:{sourceTabId:source.id,genisTabId:targetId,url:page.url||'',title:page.title||'Onglet Chrome'}});
 try{await chrome.tabs.sendMessage(targetId,{type:'GENIS_CHROME_CAPTURE',streamId,sourceTabId:source.id,url:page.url||'',title:page.title||'Onglet Chrome'});}
 catch(e){await chrome.storage.session.remove(KEY(source.id));throw new Error('Ouvre d’abord Atelier → Page web dans GENIS, puis relance la connexion. '+(e?.message||''));}
 return{ok:true};
}

/* ---------- Fenêtres Chrome pilotées depuis GENIS ----------
   Les fenêtres sont de vraies fenêtres Chrome « normales » (barre d’onglets, barre d’adresse) ouvertes dans le PROFIL Chrome courant :
   une connexion à un compte Google y est donc mémorisée par Chrome lui-même, comme pour n’importe quel onglet. GENIS ne voit ni mot de passe ni cookie.
   GENIS ne peut lister, activer ou fermer QUE les onglets des fenêtres qu’il a lui-même ouvertes. */
async function ownerOfWindow(windowId){const k=WKEY(windowId),r=await chrome.storage.session.get(k);return r[k]?.genisTabId??null;}
async function managedWindowIds(genisTabId){const all=await chrome.storage.session.get(null);return Object.entries(all).filter(([k,v])=>k.startsWith('genisWin:')&&v&&v.genisTabId===genisTabId).map(([,v])=>v.windowId).sort((a,b)=>a-b);}
async function adoptWindow(windowId,genisTabId){await chrome.storage.session.set({[WKEY(windowId)]:{windowId,genisTabId}});}
async function assertOwnedWindow(genisTabId,windowId){if(!Number.isInteger(windowId)||(await ownerOfWindow(windowId))!==genisTabId)throw new Error('Cette fenêtre Chrome n’a pas été ouverte depuis GENIS.');}
async function ownedTab(genisTabId,tabId){if(!Number.isInteger(tabId))throw new Error('Onglet inconnu.');const t=await chrome.tabs.get(tabId);await assertOwnedWindow(genisTabId,t.windowId);return t;}
async function listWindows(genisTabId){
 const out=[];
 for(const id of await managedWindowIds(genisTabId)){
  try{const w=await chrome.windows.get(id,{populate:true});out.push({id:w.id,focused:!!w.focused,tabs:(w.tabs||[]).map(t=>({id:t.id,title:t.title||'',url:t.pendingUrl||t.url||'',active:!!t.active,loading:t.status==='loading'}))});}
  catch{await chrome.storage.session.remove(WKEY(id));}
 }
 return{ok:true,windows:out};
}
async function openWindow(genisTabId,payload={}){
 const list=Array.isArray(payload.urls)?payload.urls:payload.url?[payload.url]:[];
 const urls=list.filter(isWebUrl).slice(0,MAX_URLS),opts={type:'normal',focused:true};
 if(urls.length)opts.url=urls; // sans adresse : page « Nouvel onglet » de Chrome
 const b=payload.bounds||{};for(const k of ['left','top','width','height'])if(Number.isFinite(b[k]))opts[k]=Math.round(b[k]);
 const w=await chrome.windows.create(opts);await adoptWindow(w.id,genisTabId);scheduleNotify();
 return{ok:true,windowId:w.id,tabId:w.tabs?.[0]?.id??null};
}
async function openTab(genisTabId,payload={}){
 const url=isWebUrl(payload.url)?payload.url:undefined;
 let wid=Number(payload.windowId);
 if(!Number.isInteger(wid)||(await ownerOfWindow(wid))!==genisTabId)wid=(await managedWindowIds(genisTabId)).at(-1);
 if(wid==null)return openWindow(genisTabId,{urls:url?[url]:[]});
 try{const t=await chrome.tabs.create({windowId:wid,url,active:true});await chrome.windows.update(wid,{focused:true});scheduleNotify();return{ok:true,windowId:wid,tabId:t.id};}
 catch{await chrome.storage.session.remove(WKEY(wid));return openWindow(genisTabId,{urls:url?[url]:[]});}
}
async function handleWindowCommand(genisTabId,action,p){
 if(action==='chrome-list')return listWindows(genisTabId);
 if(action==='chrome-open-window')return openWindow(genisTabId,p);
 if(action==='chrome-open-tab')return openTab(genisTabId,p);
 if(action==='chrome-focus-tab'){const t=await ownedTab(genisTabId,Number(p.tabId));await chrome.tabs.update(t.id,{active:true});await chrome.windows.update(t.windowId,{focused:true});return{ok:true,windowId:t.windowId};}
 if(action==='chrome-close-tab'){const t=await ownedTab(genisTabId,Number(p.tabId));await chrome.tabs.remove(t.id);return{ok:true};}
 if(action==='chrome-focus-window'){const id=Number(p.windowId);await assertOwnedWindow(genisTabId,id);await chrome.windows.update(id,{focused:true});return{ok:true,windowId:id};}
 if(action==='chrome-close-window'){const id=Number(p.windowId);await assertOwnedWindow(genisTabId,id);await chrome.windows.remove(id);return{ok:true};}
 if(action==='chrome-navigate-tab'){const t=await ownedTab(genisTabId,Number(p.tabId));if(!isWebUrl(p.url))throw new Error('Adresse HTTP ou HTTPS attendue.');await chrome.tabs.update(t.id,{url:p.url,active:true});return{ok:true,windowId:t.windowId};}
 return null;
}
let notifyTimer=0;
function scheduleNotify(){clearTimeout(notifyTimer);notifyTimer=setTimeout(async()=>{try{const all=await chrome.storage.session.get(null),owners=new Set(Object.entries(all).filter(([k,v])=>k.startsWith('genisWin:')&&v).map(([,v])=>v.genisTabId));for(const id of owners)chrome.tabs.sendMessage(id,{type:'GENIS_CHROME_WINDOWS_CHANGED'}).catch(()=>{});}catch{}},150);}
async function notifyIfOwned(windowId){if(Number.isInteger(windowId)&&windowId>=0&&(await ownerOfWindow(windowId))!=null)scheduleNotify();}

async function handleCommand(message,sender){
 const id=sender.tab?.id;if(typeof id!=='number'||!isGenisUrl(sender.url||sender.tab?.url))throw new Error('Origine GENIS non autorisée.');
 const p=message.payload&&typeof message.payload==='object'?message.payload:{};
 const w=await handleWindowCommand(id,message.action,p);if(w)return w;
 const state=await getBridgeForGenis(id);if(!state)throw new Error('Aucun onglet Chrome connecté.');
 if(message.action==='stop'){await disconnectSource(state.sourceTabId,true);return{ok:true};}
 if(message.action==='navigate'){if(!isWebUrl(p.url))throw new Error('Adresse HTTP ou HTTPS attendue.');await chrome.tabs.update(state.sourceTabId,{url:p.url});return{ok:true};}
 if(message.action==='reload'){await chrome.tabs.reload(state.sourceTabId);return{ok:true};}
 if(message.action==='back'){await chrome.tabs.goBack(state.sourceTabId);return{ok:true};}
 if(message.action==='forward'){await chrome.tabs.goForward(state.sourceTabId);return{ok:true};}
 if(message.action==='focus'){await chrome.tabs.update(state.sourceTabId,{active:true});return{ok:true};}
 throw new Error('Commande GENIS inconnue.');
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
 if(m?.type==='GENIS_CONNECT_ACTIVE_TAB'){connectActiveTab(Number(m.targetTabId)).then(reply).catch(e=>reply({ok:false,error:e?.message||'Connexion impossible.'}));return true;}
 if(m?.type==='GENIS_WEBVIEW_COMMAND'){handleCommand(m,s).then(reply).catch(e=>reply({ok:false,error:e?.message||'Commande impossible.'}));return true;}
});
chrome.tabs.onRemoved.addListener((id,info)=>{(async()=>{
 const all=await chrome.storage.session.get(null);
 for(const [key,state] of Object.entries(all)){
  if(!state)continue;
  if(key.startsWith('genisBridge:')){if(state.sourceTabId===id){await chrome.storage.session.remove(key);try{await chrome.tabs.sendMessage(state.genisTabId,{type:'GENIS_CHROME_STOP'});}catch{}}else if(state.genisTabId===id)await chrome.storage.session.remove(key);}
  else if(key.startsWith('genisWin:')&&state.genisTabId===id)await chrome.storage.session.remove(key); // l’onglet GENIS est fermé : les fenêtres Chrome restent ouvertes mais ne sont plus pilotées
 }
 if(!info?.isWindowClosing)await notifyIfOwned(info?.windowId);
})().catch(()=>{});});
chrome.tabs.onCreated.addListener(t=>{notifyIfOwned(t.windowId).catch(()=>{});});
chrome.tabs.onUpdated.addListener((id,info,t)=>{if(info.title!=null||info.url!=null||info.status!=null)notifyIfOwned(t.windowId).catch(()=>{});});
chrome.tabs.onActivated.addListener(i=>{notifyIfOwned(i.windowId).catch(()=>{});});
const detached=new Map(); // onglet sorti d’une fenêtre GENIS → onglet GENIS propriétaire
chrome.tabs.onDetached.addListener((id,i)=>{(async()=>{const owner=await ownerOfWindow(i.oldWindowId);if(owner!=null){detached.set(id,owner);scheduleNotify();}})().catch(()=>{});});
chrome.tabs.onAttached.addListener((id,i)=>{(async()=>{
 // Un onglet glissé hors d’une fenêtre GENIS crée une nouvelle fenêtre : elle reste pilotée par le même onglet GENIS.
 const owner=detached.get(id);detached.delete(id);
 if(owner!=null&&(await ownerOfWindow(i.newWindowId))==null){const w=await chrome.windows.get(i.newWindowId,{populate:true}).catch(()=>null);if(w?.tabs?.length===1)await adoptWindow(i.newWindowId,owner);}
 await notifyIfOwned(i.newWindowId);
})().catch(()=>{});});
chrome.windows.onRemoved.addListener(windowId=>{(async()=>{const owner=await ownerOfWindow(windowId);if(owner==null)return;await chrome.storage.session.remove(WKEY(windowId));chrome.tabs.sendMessage(owner,{type:'GENIS_CHROME_WINDOWS_CHANGED'}).catch(()=>{});})().catch(()=>{});});
