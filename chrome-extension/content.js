(() => {
 const APP_ORIGIN=location.origin;let stream=null,video=null,videoHost=null;
 const announce=(type,detail={})=>window.postMessage({source:'GENIS_CHROME_BRIDGE',type,...detail},APP_ORIGIN);
 const send=(action,payload={})=>chrome.runtime.sendMessage({type:'GENIS_WEBVIEW_COMMAND',action,...payload}).catch(()=>{});
 function surface(){return document.querySelector('.web-view[data-genis-chrome-active="1"]')||document.querySelector('.web-view');}
 function stop(notify=true){if(stream)for(const track of stream.getTracks())track.stop();stream=null;if(video)video.remove();video=null;if(videoHost)delete videoHost.dataset.chromeConnected;videoHost=null;if(notify)announce('disconnected');}
 async function connect(m){
  stop(false);const host=surface();if(!host)throw new Error('Ouvre d’abord Atelier → Page web dans GENIS.');
  const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{mandatory:{chromeMediaSource:'tab',chromeMediaSourceId:m.streamId,maxFrameRate:30}}});
  stream=media;const el=document.createElement('video');el.className='web-chrome-live';el.autoplay=true;el.playsInline=true;el.muted=true;el.tabIndex=-1;
  el.setAttribute('aria-label','Aperçu en direct du contenu de l’onglet Chrome connecté.');
  el.title='Aperçu en direct. La navigation et l’actualisation se pilotent depuis la barre GENIS.';
  host.replaceChildren(el);host.dataset.chromeConnected='1';videoHost=host;video=el;el.srcObject=media;await el.play().catch(()=>{});
  const track=media.getVideoTracks()[0];if(track)track.addEventListener('ended',()=>stop(true),{once:true});
  announce('connected',{url:m.url||'',title:m.title||'Onglet Chrome'});
 }
 chrome.runtime.onMessage.addListener(m=>{
  if(m?.type==='GENIS_CHROME_CAPTURE')connect(m).catch(e=>announce('error',{message:e?.message||'Capture impossible.'}));
  else if(m?.type==='GENIS_CHROME_STOP')stop(true);
 });
 window.addEventListener('message',e=>{
  if(e.source!==window||e.origin!==APP_ORIGIN||e.data?.source!=='GENIS_WEBVIEW')return;
  const d=e.data;
  if(d.action==='ping')announce('ready');
  else if(d.action==='stop'){stop(false);send('stop');}
  else if(d.action==='hide'&&video)video.pause();
  else if(d.action==='show'&&video){const host=surface();if(host){if(videoHost)delete videoHost.dataset.chromeConnected;host.replaceChildren(video);host.dataset.chromeConnected='1';videoHost=host;video.play().catch(()=>{});}}
  else if(['navigate','reload','back','forward','focus'].includes(d.action))send(d.action,{url:d.payload?.url});
 });
})();