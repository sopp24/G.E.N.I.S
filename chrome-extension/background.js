const GENIS_MATCHES=['https://sopp24.github.io/G.E.N.I.S/*','http://localhost/*','http://127.0.0.1/*'];
const KEY=id=>'genisBridge:'+String(id);
const isGenisUrl=v=>GENIS_MATCHES.some(p=>typeof v==='string'&&v.startsWith(p.replace('/*','')));
const isWebUrl=v=>{try{const u=new URL(v);return u.protocol==='https:'||u.protocol==='http:';}catch{return false;}};
async function getBridgeForGenis(id){const all=await chrome.storage.session.get(null);return Object.values(all).find(x=>x&&x.genisTabId===id)||null;}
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
async function handleCommand(message,sender){
 const id=sender.tab?.id;if(typeof id!=='number'||!isGenisUrl(sender.url||sender.tab?.url))throw new Error('Origine GENIS non autorisée.');
 const state=await getBridgeForGenis(id);if(!state)throw new Error('Aucun onglet Chrome connecté.');
 if(message.action==='stop'){await disconnectSource(state.sourceTabId,true);return{ok:true};}
 if(message.action==='navigate'){if(!isWebUrl(message.url))throw new Error('Adresse HTTP ou HTTPS attendue.');await chrome.tabs.update(state.sourceTabId,{url:message.url});return{ok:true};}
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
chrome.tabs.onRemoved.addListener(id=>{(async()=>{const all=await chrome.storage.session.get(null);for(const [key,state] of Object.entries(all)){if(!key.startsWith('genisBridge:')||!state)continue;if(state.sourceTabId===id){await chrome.storage.session.remove(key);try{await chrome.tabs.sendMessage(state.genisTabId,{type:'GENIS_CHROME_STOP'});}catch{}}else if(state.genisTabId===id)await chrome.storage.session.remove(key);}})().catch(()=>{});});