import {presets} from './presets.mjs';
import {initCoHost} from './co-client.js';
const $=id=>document.getElementById(id);
const studio=new URLSearchParams(location.search).has('studio') || location.hash==='#studio';
$('studio').hidden=!studio;
const explore=!studio&&location.pathname!=='/watch';
let room,isCapturing=false,media=null,lastVideo='',lastShown=false;
const say=s=>{$('studioStatus').textContent=s};
const note=s=>{$('messageStatus').textContent=s};
async function post(path,payload){
 const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
 const out=await r.json();if(!r.ok)throw Error(out.error||'Request failed');return out;
}
const newEl=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el};
function render(s){
 const reset=explore&&['ended','ending','interrupted','encoder-error','needs-studio'].includes(s.status);
 if(reset)s={...s,status:'waiting',video:'',title:'Live room',messages:[],pinned:'',poll:null,chatOpen:false};
 $('chat').hidden=reset;
 const previous=room;room=s;
 if(!previous||previous.title!==s.title||previous.status!==s.status||previous.video!==s.video)window.dispatchEvent(new CustomEvent('streamspace-state',{detail:{title:s.title,status:s.status,video:s.video}}));
 $('chatState').textContent=reset?'Waiting for the next stream':s.chatOpen?'Chat open':'Chat paused';
 $('roomstate').textContent=({waiting:'WAITING',sending:'CONNECTING TO YOUTUBE',live:'LIVE',test:'LOCAL TEST',ended:'ENDED',ending:'FINISHING ON YOUTUBE','needs-studio':'CHECK YOUTUBE STUDIO',interrupted:'INTERRUPTED','encoder-error':'ENCODER ERROR'})[s.status]||'WAITING';
 $('roomstate').classList.toggle('live',s.status==='live');
 $('viewers').textContent=s.viewers+' connected '+(s.viewers===1?'tab':'tabs');
 const show=!!s.video&&['live','ended'].includes(s.status);
 if(lastVideo!==s.video||lastShown!==show){
  lastVideo=s.video;lastShown=show;
  $('player').replaceChildren();
  $('player').hidden=!show;
  $('waiting').hidden=show;
  if(show){
   const iframe=document.createElement('iframe');iframe.src='https://www.youtube.com/embed/'+s.video;iframe.title='Streamspace broadcast on YouTube';iframe.allow='accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen';iframe.allowFullscreen=true;$('player').append(iframe);
  }
 }
 $('waitingTitle').textContent=s.status==='test'?'Local rehearsal in progress.':s.status==='sending'?'Connecting to YouTube…':'The stream hasn’t started yet.';
 $('pinCard').hidden=!s.pinned;$('pinCard').textContent=s.pinned?'Pinned · '+s.pinned:'';
 $('roomTitle').textContent=s.title||'Live room';
 $('toggleChat').textContent=s.chatOpen?'Pause chat':'Resume chat';
 $('recheckEnd').hidden=s.status!=='needs-studio';
 $('chatText').disabled=!s.chatOpen&&!studio;
 $('chatText').placeholder=!s.chatOpen&&!studio?'Chat paused':'Say something nice…';
 const list=$('messages');const near=list.scrollHeight-list.scrollTop-list.clientHeight<50;
 if(list.dataset.last!==s.messages.map(m=>m.id).join(',')){
  list.dataset.last=s.messages.map(m=>m.id).join(',');list.replaceChildren(...s.messages.map(m=>{const li=document.createElement('li');li.append(newEl('strong',m.name+(m.host?' · presenter':'')),document.createTextNode('  '+m.text));if(studio){const del=newEl('button','Remove');del.className='secondary';del.onclick=async()=>{try{await post('host/remove',{id:m.id},true)}catch(e){note(e.message)}};li.append(del)}return li}));if(near)list.scrollTop=list.scrollHeight;
 }
 if(previous){
  const old=new Set(previous.messages.map(m=>m.id));
  for(const message of s.messages.filter(m=>!old.has(m.id)).slice(-3)){
   if(['❤️','👏','🔥','🎉'].includes(message.text))burst(message.text);
  }
 }
 const poll=$('pollCard');poll.hidden=!s.poll;
 const pollState=JSON.stringify(s.poll);if(poll.dataset.state!==pollState){
  poll.dataset.state=pollState;poll.replaceChildren();
  if(s.poll){poll.append(newEl('strong',s.poll.question)); poll.append(newEl('div',s.poll.open?(s.poll.voted?'Vote counted':'Live poll'):'Poll closed'));s.poll.options.forEach((opt,option)=>{const b=newEl('button',opt+(s.poll.voted||!s.poll.open?' · '+s.poll.counts[option]:''));b.disabled=s.poll.voted||!s.poll.open;b.onclick=async()=>{b.disabled=true;try{await post('vote',{id:s.poll.id,option});note('Vote counted.')}catch(e){note(e.message);b.disabled=false}};poll.append(b)});}
 }
 if(studio && ['encoder-error','interrupted'].includes(s.status)&&media?.transmitting){say('The relay stopped. Check YouTube Studio before restarting.');stopCapture(false);}
}
async function join(){
 try{const r=await fetch('/api/state');if(!r.ok)throw Error();render(await r.json());const events=new EventSource('/api/events');events.onmessage=e=>{render(JSON.parse(e.data));if($('messageStatus').textContent==='Reconnecting to chat…')note('')};events.addEventListener('chat',e=>{if(!room||$('chat').hidden)return;const msg=JSON.parse(e.data);if(!room.messages.some(m=>m.id===msg.id))render({...room,messages:[...room.messages,msg].slice(-50)});});events.onerror=()=>note(events.readyState===EventSource.CLOSED?'Live chat is full or unavailable. You can still watch the video.':'Reconnecting to chat…');}
 catch{note('Could not join. Try refreshing this page.')}
}
join();
$('copyRoom').onclick=async()=>{
 const link=new URL('/watch',location.origin).href;
 try{await navigator.clipboard.writeText(link);note('Viewer link copied.')}
 catch{note('Viewer link: '+link)}
};
$('chat').addEventListener('submit',async e=>{
 e.preventDefault();const input=$('chatText'),value=input.value;if(!value.trim())return;
 input.value='';
 try{await post('chat',{name:$('name').value,text:value});note('');}
 catch(e){if(!input.value)input.value=value;note(e.message);}
});
if($('expandStage'))$('expandStage').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('stage').requestFullscreen()}catch{note('Fullscreen is unavailable in this browser.')}};
function burst(em){
 const box=$('reactionBurst');box.replaceChildren(...Array.from({length:4},()=>{const e=newEl('span',em);e.className='burst-emoji';return e}));
}
for(const button of document.querySelectorAll('[data-reaction]')){
 button.onclick=async()=>{
  if(!$('name').reportValidity())return;
  try{await post('chat',{name:$('name').value,text:button.dataset.reaction});note('')}catch(e){note(e.message)}
 };
}
function syncGuestAudio(track){
 if(!media?.mixed)return;
 if(media.coSource){media.coSource.disconnect();media.coSource=null;}
 if(track&&!coHost?.muted()){
  const src=media.audio.createMediaStreamSource(new MediaStream([track]));src.connect(media.mixed);media.coSource=src;
 }
}
const coHost=studio?initCoHost({onAudio:syncGuestAudio,getMic:()=>media?.hostMic}):null;
$('quality').onchange=()=>{
 const q=$('quality').value;
 $('qualityNote').textContent=q==='economy'?'Economy is the safest starting point on Render Free.':q==='hd'?'About 4 Mbps of video. Rehearse before using on Render Free.':'About 10 Mbps of video. A fast upload and a stronger encoder are recommended.';
};
const youtubeStatus=s=>{$('youtubeStatus').textContent=s};
function setMode(mode){$('mode').value=mode;$('autoFields').hidden=mode!=='auto';$('manualFields').hidden=mode==='auto';$('latencyField').hidden=mode!=='auto';}
$('mode').onchange=()=>setMode($('mode').value);
const connectedStatus=new URLSearchParams(location.search).get('connection');
if(studio&&connectedStatus)youtubeStatus(({'connected':'YouTube connected. Return to the first studio tab to start.','cancelled':'Google sign-in was cancelled.','wrong-channel':'Wrong YouTube channel or more than one channel returned.','invalid':'The sign-in request expired or came from another browser.','failed':'Could not connect. Check OAuth settings and try again.'})[connectedStatus]||'Check your connection.');
async function checkYoutube(){
 const d=await post('host/youtube-info',{},true);
 $('disconnectYoutube').hidden=!d.channel;
 if(d.dry){setMode('manual');youtubeStatus('Local rehearsal mode. No connection to YouTube.');}
 else if(d.channel){setMode('auto');youtubeStatus('Connected to '+d.channel+(d.broadcast?' · prepared event '+d.broadcast:''));}
 else if(!d.available){setMode('manual');youtubeStatus('Google OAuth isn’t configured. Manual stream-key mode is available.');}
 else youtubeStatus('No channel connected. Click Connect YouTube.');
 return d;
}
$('checkYoutube').onclick=async()=>{try{await checkYoutube()}catch(e){youtubeStatus(e.message)}};
$('connectYoutube').onclick=async()=>{try{const d=await post('host/youtube-connect',{},true);const u=new URL(d.url);if(u.origin!=='https://accounts.google.com')throw Error('Unexpected sign-in address.');$('authLink').href=u.href;$('oauthLink').hidden=false;youtubeStatus('Open the Google link below.');}catch(e){youtubeStatus(e.message)}};
$('disconnectYoutube').onclick=async()=>{try{await post('host/youtube-disconnect',{},true);setMode('auto');await checkYoutube()}catch(e){youtubeStatus(e.message)}};
$('clearYoutube').onclick=async()=>{try{await post('host/youtube-clear',{},true);youtubeStatus('Prepared event cleared from the app. You can still manage it in Studio.');}catch(e){youtubeStatus(e.message)}};
$('toggleChat').onclick=async()=>{try{await post('host/chat-mode',{open:!room?.chatOpen},true)}catch(e){say(e.message)}};
$('recheckEnd').onclick=async()=>{try{await post('host/recheck',{},true);say('YouTube confirmed the broadcast ended.');}catch(e){say(e.message)}};
fetch('/health').then(r=>r.json()).then(x=>{if(x.dryRun&&!isCapturing)setMode('manual')}).catch(()=>{});
function onForm(id,fn){$(id).addEventListener('submit',async e=>{e.preventDefault();try{await fn()}catch(e){say(e.message)}})}
onForm('pin',async()=>{await post('host/pin',{text:$('pinText').value},true);say('Pin saved.')});
const dialog=$('pollDialog');
$('showPoll').onclick=()=>{$('pollError').textContent='';dialog.showModal();$('pollQuestion').focus()};
$('dismissPoll').onclick=$('cancelPoll').onclick=()=>dialog.close();
$('addPollOption').onclick=()=>{
 const wrap=$('pollOptions'), n=wrap.children.length+1;if(n>4)return;
 const el=document.createElement('input');el.required=true;el.maxLength=60;el.placeholder='Option '+n;el.setAttribute('aria-label',el.placeholder);wrap.append(el);el.focus();
 $('addPollOption').disabled=n>=4;
};
$('makePoll').onsubmit=async e=>{
 e.preventDefault();$('pollError').textContent='';
 try{
  await post('host/poll',{question:$('pollQuestion').value,options:[...$('pollOptions').querySelectorAll('input')].map(x=>x.value.trim())},true);
  dialog.close();say('Poll open.');
 }catch(err){$('pollError').textContent=err.message}
};
$('closePoll').onclick=async()=>{try{await post('host/close',{},true);say('Poll closed.')}catch(e){say(e.message)}};
const videoID=input=>{const v=input.trim();if(/^[\w-]{11}$/.test(v))return v;try{const u=new URL(v);if(u.protocol!=='https:')return '';if(u.hostname==='youtu.be')return u.pathname.split('/')[1]||'';if(['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname))return u.searchParams.get('v')||u.pathname.match(/^\/live\/([\w-]{11})(?:\/|$)/)?.[1]||''}catch{}return ''};
async function videoTrack(stream){const v=document.createElement('video');v.muted=true;v.playsInline=true;v.srcObject=new MediaStream(stream.getVideoTracks());await v.play();return v}
let previewMedia=null, previewWanted=false;
function closePreview(){
 previewWanted=false;
 previewMedia?.getTracks().forEach(t=>t.stop());previewMedia=null;
 $('localCamera').srcObject=null;$('localCamera').hidden=true;$('monitorWaiting').hidden=false;
 $('previewCam').textContent='Preview camera';$('monitorStatus').textContent='OFFLINE';
}
$('previewCam').onclick=async()=>{
 if(isCapturing)return;
 if(previewWanted){closePreview();return}
 previewWanted=true;
 try{
  const stream=await navigator.mediaDevices.getUserMedia({video:true,audio:false});
  if(!previewWanted){stream.getTracks().forEach(t=>t.stop());return}
  previewMedia=stream;$('localCamera').srcObject=stream;$('localCamera').hidden=false;$('monitorWaiting').hidden=true;
  $('previewCam').textContent='Stop preview';$('monitorStatus').textContent='CAMERA ONLINE';
 }catch{closePreview();say('Camera preview is unavailable. Check your browser permission.')}
};
function stopCapture(sendStop=true){
 const m=media;media=null;isCapturing=false;coHost?.sendMic();$('quality').disabled=$('latency').disabled=false;
 if(m){
  clearInterval(m.paint);
  if(m.rec?.state==='recording')try{m.rec.stop()}catch{}
  if(m.ws?.readyState===1&&sendStop)m.ws.send('stop');
  if(m.ws?.readyState<2)m.ws.close();
  (m.streams||[]).forEach(s=>s.getTracks().forEach(t=>t.stop()));
  (m.videos||[]).forEach(v=>{v.pause();v.srcObject=null});
  m.audio?.close().catch(()=>{});
 }
 $('preview').hidden=true;$('monitorWaiting').hidden=false;$('monitorStatus').textContent='OFFLINE';$('previewCam').disabled=false;$('start').disabled=false;$('stop').disabled=true;$('confirm').disabled=true;
}
onForm('broadcast',async()=>{
 if(isCapturing)return;
 if(!navigator.mediaDevices?.getDisplayMedia||!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)throw Error('Use desktop Chrome or Edge on HTTPS or localhost.');
 const mode=$('mode').value, v=videoID($('video').value), quality=$('quality').value, latency=$('latency').value, profile=presets[quality];
 if(mode==='auto'&&!$('kids').value)throw Error('Choose the YouTube audience setting.');
 if(mode==='manual'&&$('video').value.trim()&&!v)throw Error('Paste a YouTube watch link, live link or video ID.');
 const mime=['video/webm;codecs=vp8,opus','video/webm;codecs=vp9,opus'].find(x=>MediaRecorder.isTypeSupported(x));
 if(!mime)throw Error('This browser cannot send WebM video. Try Chrome or Edge.');
 closePreview();$('previewCam').disabled=true;
 const m={streams:[],videos:[]};media=m;$('quality').disabled=$('latency').disabled=true;isCapturing=true;$('start').disabled=true;$('stop').disabled=false;say('Choose what you want to share.');
 const keep=s=>{if(media!==m){s.getTracks().forEach(t=>t.stop());throw Error('Capture cancelled.')}m.streams.push(s);return s};
 try{
  m.audio=new AudioContext();m.audio.resume().catch(()=>{});
  const screen=keep(await navigator.mediaDevices.getDisplayMedia({video:{width:{ideal:profile.width},height:{ideal:profile.height},frameRate:{ideal:profile.fps,max:profile.fps}},audio:$('shareaudio').checked}));
  screen.getVideoTracks()[0].addEventListener('ended',()=>{if(media===m){stopCapture();say('Screen sharing stopped. End the broadcast in YouTube Studio if it’s still active.')}},{once:true});
  let av;
  try{av=keep(await navigator.mediaDevices.getUserMedia({video:$('cam').checked?{width:{ideal:320},height:{ideal:180}}:false,audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}}))}
  catch(e){if(!$('cam').checked||e.name==='NotAllowedError')throw e;av=keep(await navigator.mediaDevices.getUserMedia({video:false,audio:{echoCancellation:true}}));say('Camera unavailable. Sending screen and microphone.')}
  m.hostMic=av.getAudioTracks()[0];coHost?.sendMic();screen.getVideoTracks()[0].contentHint='detail';
  const screenVideo=await videoTrack(screen);m.videos.push(screenVideo);
  const face=av.getVideoTracks().length?await videoTrack(av):null;if(face)m.videos.push(face);
  if(media!==m)throw Error('Capture cancelled.');
  const canvas=$('preview');canvas.width=profile.width;canvas.height=profile.height;const ctx=canvas.getContext('2d',{alpha:false}), w=canvas.width,h=canvas.height;
  const draw=()=>{ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);const active=coHost?.activeScreen()||screenVideo;const ratio=Math.min(w/active.videoWidth,h/active.videoHeight);const sw=active.videoWidth*ratio,sh=active.videoHeight*ratio;if(sw&&sh)ctx.drawImage(active,(w-sw)/2,(h-sh)/2,sw,sh);if(face?.videoWidth){const fw=w/5,fh=Math.min(h*.24,fw*face.videoHeight/face.videoWidth);ctx.fillStyle='#ffc171';ctx.fillRect(w-fw-18,h-fh-18,fw+4,fh+4);ctx.drawImage(face,w-fw-16,h-fh-16,fw,fh)}};
  draw();m.paint=setInterval(draw,1000/profile.fps);canvas.hidden=false;
  const mixed=m.mixed=m.audio.createMediaStreamDestination();syncGuestAudio(coHost?.audio());
  for(const s of [av,screen])if(s.getAudioTracks().length){const input=m.audio.createMediaStreamSource(new MediaStream(s.getAudioTracks()));const gain=m.audio.createGain();gain.gain.value=s===screen ? 0.45 : 0.9;input.connect(gain).connect(mixed)}
  const encoded=keep(canvas.captureStream(profile.fps));encoded.addTrack(mixed.stream.getAudioTracks()[0]);
  say(mode==='auto'?'Creating the unlisted event on YouTube…':'Connecting the relay…');
  const {ticket,dry,auto}=await post('host/ticket',{video:v,mode,quality,latency,title:$('eventTitle').value,description:$('eventDescription').value,kids:$('kids').value,listReplay:$('listReplay').checked},true);m.auto=auto;if(media!==m)throw Error('Capture cancelled.');
  const ws=new WebSocket((location.protocol==='https:'?'wss':'ws')+'://'+location.host+'/ingest');m.ws=ws;
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Could not start the relay.')),8000);
   ws.onopen=()=>ws.send(ticket);
   ws.onerror=()=>{clearTimeout(timer);reject(Error('Relay connection failed.'))};
   ws.onclose=()=>{clearTimeout(timer);reject(Error('Relay closed.'));if(media===m&&m.transmitting){stopCapture(false);say('Relay disconnected. Check Studio and restart capture.')}};
   ws.onmessage=e=>{const msg=JSON.parse(e.data);if(msg.type==='ready'){clearTimeout(timer);resolve()}else if(msg.type==='status'&&media===m){stopCapture(false);say('Relay status: '+msg.status+'. Check Studio.')}};
  });
  if(media!==m)throw Error('Capture cancelled.');
  const rec=new MediaRecorder(encoded,{mimeType:mime,videoBitsPerSecond:profile.kbps*1000,audioBitsPerSecond:96000});m.rec=rec;m.transmitting=true;
  rec.ondataavailable=e=>{if(!e.data.size||ws.readyState!==1)return;if(ws.bufferedAmount>Math.max(512000,profile.kbps*125)){stopCapture();say('Upload can’t keep up. Check your connection before restarting.');return}ws.send(e.data)};
  rec.onerror=()=>{stopCapture();say('Browser recording failed.')};
  rec.start(250);$('confirm').disabled=dry||auto;
  say(dry?'Local test running. Screen and microphone are being encoded without sending to YouTube.':auto?'Sending to YouTube. The room will show Live after YouTube confirms.':'Sending to YouTube. Confirm the picture and audio in YouTube Studio, then mark live here.');
 }catch(e){if(media===m)stopCapture();say(e.message||'Could not capture your screen.')}
});
$('confirm').onclick=async()=>{try{await post('host/status',{action:'live'},true);say('Viewer room marked live.');$('confirm').disabled=true}catch(e){say(e.message)}};
$('stop').onclick=()=>{const auto=media?.auto;stopCapture();say(auto?'Capture stopped. Waiting for YouTube to confirm the end.':'Capture stopped. End the broadcast in YouTube Studio if it’s still active.')};
window.addEventListener('pagehide',()=>{closePreview();stopCapture()});
