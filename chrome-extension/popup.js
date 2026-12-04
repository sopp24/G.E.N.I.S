const MATCHES=['https://sopp24.github.io/G.E.N.I.S/*','http://localhost/*','http://127.0.0.1/*'];
const target=document.getElementById('target'),connect=document.getElementById('connect'),status=document.getElementById('status');
function tell(t,error=false){status.textContent=t;status.style.color=error?'#ff9c91':'#8fced5';}
async function init(){try{
 const [active]=await chrome.tabs.query({active:true,lastFocusedWindow:true});
 const pages=await chrome.tabs.query({url:MATCHES}),choices=pages.filter(t=>t.id!==active?.id);
 target.replaceChildren();
 for(const tab of choices){const option=document.createElement('option');option.value=String(tab.id);option.textContent=(tab.title||'GENIS')+' — '+(tab.url||'');target.append(option);}
 const activeIsGenis=MATCHES.some(p=>active?.url?.startsWith(p.replace('/*','')));
 if(activeIsGenis)tell('Reviens sur l’onglet du site à afficher avant de connecter.',true);
 else if(!choices.length)tell('Aucun onglet GENIS trouvé. Ouvre GENIS et Atelier → Page web.',true);
 else{connect.disabled=false;tell('Onglet source : '+(active?.title||active?.url||'onglet actif')+'.');}
 }catch(e){tell(e.message||'Impossible de détecter les onglets.',true);}}
connect.addEventListener('click',async()=>{connect.disabled=true;tell('Connexion à GENIS…');try{
 const r=await chrome.runtime.sendMessage({type:'GENIS_CONNECT_ACTIVE_TAB',targetTabId:Number(target.value)});
 if(!r?.ok)throw new Error(r?.error||'Connexion impossible.');
 tell('Aperçu en direct connecté. La navigation se pilote depuis GENIS ; les clics dans l’aperçu ne sont pas transmis.');
 }catch(e){tell(e.message||'Connexion impossible.',true);connect.disabled=false;}});
init();