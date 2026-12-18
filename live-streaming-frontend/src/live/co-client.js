const address=()=>new URL('/co-signaling',location.href.replace(/^http/,'ws')).href;
const micOptions={echoCancellation:true,noiseSuppression:true,autoGainControl:true};
const mediaStream=t=>new MediaStream([t]);

// Signaling carries only WebRTC control messages. Media stays in the two browsers.
function socket(identify,handle){
 const ws=new WebSocket(address());
 const send=m=>{if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(m));};
 ws.onopen=()=>send(identify);
 ws.onmessage=e=>handle(JSON.parse(e.data),send);
 return {ws,send};
}
function peer(iceServers,send,onTrack,onStatus){
 const pc=new RTCPeerConnection({iceServers});let queued=[];
 pc.ontrack=onTrack;
 pc.onicecandidate=e=>{if(e.candidate)send({type:'ice',candidate:e.candidate.toJSON()})};
 pc.onconnectionstatechange=()=>onStatus(pc.connectionState);
 return {pc,async ice(candidate){if(!pc.remoteDescription){if(queued.length<64)queued.push(candidate);return}await pc.addIceCandidate(candidate);},
  async remote(type,sdp){await pc.setRemoteDescription({type,sdp});const list=queued;queued=[];for(const c of list)await pc.addIceCandidate(c);}};
}
export function initCoHost({onAudio,getMic}){
 const $=id=>document.getElementById(id), note=m=>{$('coStatus').textContent=m};
 let signaling=null,rtc=null,iceServers=[],remoteAudio=null,screenOn=false,earlyIce=[];
 const screen=$('coScreen'),speaker=$('coSpeaker'), input=$('coInviteLink');
 const clear=()=>{
  rtc?.pc.close();rtc=null;screenOn=false;remoteAudio=null;earlyIce=[];
  screen.srcObject=null;screen.hidden=true;speaker.srcObject=null;$('coShow').checked=false;$('coMute').checked=false;$('coListen').hidden=true;onAudio(null);
 };
 const linkOn=show=>{$('coLinkRow').hidden=!show;if(!show)input.value='';};
 const sendMic=()=>{
  const t=rtc?.pc.getTransceivers().find(x=>x.receiver.track.kind==='audio');
  t?.sender.replaceTrack(getMic()||null).catch(()=>note('Could not share the host microphone with the co-presenter.'));
 };
 const connect=()=>{
  const api=socket({type:'host'},(m,send)=>{
   const handle=async()=>{
    if(m.type==='error'){note(m.error);return;}
    if(m.type==='ready'){iceServers=m.iceServers;send({type:'invite'});return;}
    if(m.type==='invite'){input.value=new URL('/co-present#'+m.code,location.origin).href;linkOn(true);$('coRemove').hidden=false;note('Invite ready. It works once and expires in 15 minutes.');return;}
    if(m.type==='joined'){
     clear();linkOn(false);note('Co-presenter joined. Connecting media…');return;
    }
    if(m.type==='left'||m.type==='removed'){clear();linkOn(false);$('coRemove').hidden=true;note('Co-presenter disconnected.');return;}
    if(m.type==='screen'){screenOn=m.on;screen.hidden=!m.on;if(!m.on)$('coShow').checked=false;return}
    if(m.type==='offer'){
     if(rtc)return;
     rtc=peer(iceServers,send,e=>{
      if(e.track.kind==='audio'){
       remoteAudio=e.track;speaker.srcObject=mediaStream(e.track);speaker.muted=$('coMute').checked;
       speaker.play().catch(()=>{$('coListen').hidden=false;});onAudio(remoteAudio);
      }else if(e.track.kind==='video'){
       screen.srcObject=mediaStream(e.track);screen.play().catch(()=>{});
      }
     },state=>{if(state==='connected')note('Co-presenter connected. Their mic is included unless muted.');if(state==='failed')note('Media could not connect. Retry with a new invite or configure TURN.');});
     const current=rtc;
     await current.remote('offer',m.sdp);for(const c of earlyIce.splice(0))await current.ice(c);
     if(rtc!==current)return;
     const t=current.pc.getTransceivers().find(x=>x.receiver.track.kind==='audio');
     if(t){t.direction='sendrecv';await t.sender.replaceTrack(getMic()||null);}
     const ans=await current.pc.createAnswer();await current.pc.setLocalDescription(ans);
     if(rtc===current)send({type:'answer',sdp:ans.sdp});return;
    }
    if(m.type==='ice'){if(rtc)await rtc.ice(m.candidate);else if(earlyIce.length<64)earlyIce.push(m.candidate);}
   };
   handle().catch(()=>note('The co-presenter connection failed. Make a new invite.'));
  });
  api.ws.onclose=()=>{if(signaling!==api)return;clear();linkOn(false);signaling=null;$('coRemove').hidden=true;if(!/another studio/.test($('coStatus').textContent))note('Co-presenter call closed.');};
  api.ws.onerror=()=>note('Co-presenter signaling couldn’t connect.');
  return api;
 };
 $('coAdd').onclick=()=>{if(!window.RTCPeerConnection){note('This browser does not support co-presenting.');return}
  if(!signaling||signaling.ws.readyState>=2)signaling=connect();else if(signaling.ws.readyState===1)signaling.send({type:'invite'});
 };
 $('coCopy').onclick=async()=>{try{await navigator.clipboard.writeText(input.value);note('Invite copied. Send it privately to your co-presenter.');}catch{input.select();note('Select and copy the invite link.');}};
 $('coRemove').onclick=()=>{signaling?.send({type:'remove'});clear();linkOn(false);$('coRemove').hidden=true;note('Co-presenter removed.')};
 $('coMute').onchange=()=>{speaker.muted=$('coMute').checked;onAudio(remoteAudio);};
 $('coListen').onclick=()=>speaker.play().then(()=>$('coListen').hidden=true).catch(()=>{});
 window.addEventListener('pagehide',()=>{clear();signaling?.ws.close();});
 return {sendMic,audio:()=>remoteAudio,muted:()=>$('coMute').checked,
  activeScreen:()=>screenOn&&$('coShow').checked&&screen.readyState>=2&&screen.videoWidth?screen:null};
}

export function initCoGuest({code,nodes}){
 const {join,mute,share,leave,monitor,status,video}=nodes;
 let rtc=null,mic=null,screen=null,signal=null,generation=0;
 const note=s=>{status.textContent=s;};
 const stopScreen=async()=>{
  const current=screen;screen=null;current?.stop();video.srcObject=null;video.hidden=true;
  const sender=rtc?.pc.getTransceivers().find(t=>t.receiver.track.kind==='video')?.sender;
  try{await sender?.replaceTrack(null)}catch{}
  signal?.send({type:'screen',on:false});share.textContent='Share screen';
 };
 const disconnect=message=>{
  generation++;void stopScreen();const old=signal;signal=null;old?.ws.close();rtc?.pc.close();rtc=null;mic?.stop();mic=null;monitor.srcObject=null;
  join.disabled=false;mute.disabled=share.disabled=leave.disabled=true;mute.textContent='Mute microphone';note(message);
 };
 join.onclick=async()=>{
  if(!/^[a-f0-9]{48}$/.test(code)){note('Open the private invite from your host.');return}
  if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection){note('Use desktop Chrome or Edge over HTTPS.');return}
  join.disabled=true;const run=++generation;note('Allow microphone access…');
  try{
   const local=await navigator.mediaDevices.getUserMedia({audio:micOptions});
   if(generation!==run){local.getTracks().forEach(t=>t.stop());return}
   mic=local.getAudioTracks()[0];
   signal=socket({type:'join',code},(m,send)=>{
    const handle=async()=>{
     if(generation!==run)return;
     if(m.type==='error')return disconnect(m.error);
     if(m.type==='removed')return disconnect('The host ended your co-presenter session.');
     if(m.type==='ready'){
      history.replaceState(null,'','/co-present');
      rtc=peer(m.iceServers,send,e=>{if(e.track.kind==='audio'){monitor.srcObject=mediaStream(e.track);monitor.play().catch(()=>{});}},state=>{
       if(state==='connected'){note('Connected. Your microphone is on unless muted.');share.disabled=!navigator.mediaDevices.getDisplayMedia;}
       if(state==='failed'){share.disabled=true;note('Media could not connect. Ask the host for a new invite or try another network.');}
      });
      rtc.pc.addTransceiver(mic,{direction:'sendrecv'});
      rtc.pc.addTransceiver('video',{direction:'sendonly'});
      const current=rtc, offer=await rtc.pc.createOffer();await current.pc.setLocalDescription(offer);
      if(generation===run)send({type:'offer',sdp:offer.sdp});mute.disabled=leave.disabled=false;note('Connecting to the host…');
     }
     if(m.type==='answer')await rtc?.remote('answer',m.sdp);
     if(m.type==='ice')await rtc?.ice(m.candidate);
    };handle().catch(()=>{if(generation===run)disconnect('The call could not connect. Ask the host for a fresh invite.');});
   });
   signal.ws.onclose=()=>{if(generation===run)disconnect('Disconnected. Ask the host for a fresh invite.');};
  }catch{if(generation===run)disconnect('Couldn’t open the microphone. Check your browser permissions and try again.');}
 };
 mute.onclick=()=>{if(mic){mic.enabled=!mic.enabled;mute.textContent=mic.enabled?'Mute microphone':'Unmute microphone';}};
 share.onclick=async()=>{
  if(screen){await stopScreen();return;}
  if(!rtc||rtc.pc.connectionState!=='connected')return;
  const run=generation;share.disabled=true;
  try{
   const capture=await navigator.mediaDevices.getDisplayMedia({video:{width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:24,max:30}},audio:false});
   const track=capture.getVideoTracks()[0];if(run!==generation){track.stop();return}
   screen=track;track.contentHint='detail';track.onended=()=>{if(screen===track)void stopScreen()};
   const sender=rtc.pc.getTransceivers().find(t=>t.receiver.track.kind==='video').sender;
   await sender.replaceTrack(track);
   if(screen!==track||run!==generation)return;
   video.srcObject=mediaStream(track);video.hidden=false;video.play().catch(()=>{});
   signal.send({type:'screen',on:true});share.textContent='Stop sharing';note('Screen sent to the host. They choose when it goes on air.');
  }catch{if(run===generation){await stopScreen();note('Screen sharing was cancelled or is unavailable.');}}
  finally{if(run===generation)share.disabled=false;}
 };
 leave.onclick=()=>disconnect('You left the call. Ask the host for a fresh invite to rejoin.');
 window.addEventListener('pagehide',()=>disconnect('Disconnected.'));
}
