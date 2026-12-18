import {randomBytes,timingSafeEqual} from 'node:crypto';
import {WebSocketServer} from 'ws';

export function setupCoPresenter(server,{origin,hostSession,env=process.env}){
 const svc=new WebSocketServer({noServer:true,maxPayload:32768,perMessageDeflate:false});
 const iceServers=[{urls:'stun:stun.l.google.com:19302'}];
 if(/^turns?:[^\s]{1,250}$/.test(env.CO_TURN_URL||'')&&env.CO_TURN_USERNAME&&env.CO_TURN_CREDENTIAL){
  iceServers.push({urls:env.CO_TURN_URL,username:env.CO_TURN_USERNAME,credential:env.CO_TURN_CREDENTIAL});
 }
 let host=null,guest=null,invite=null;
 const send=(ws,x)=>{if(ws?.readyState===1&&ws.bufferedAmount<131072)ws.send(JSON.stringify(x));};
 const loseGuest=()=>{const ws=guest;guest=null;invite=null;if(ws){send(ws,{type:'removed'});ws.close(1000,'Session ended');send(host,{type:'left'})}};
 const alive=ws=>ws?.request&&hostSession(ws.request);
 server.on('upgrade',(req,socket,head)=>{
  if(req.url?.split('?')[0]!=='/co-signaling')return;
  if(req.headers.origin!==origin||svc.clients.size>=8)return socket.destroy();
  svc.handleUpgrade(req,socket,head,ws=>svc.emit('connection',ws,req));
 });
 svc.on('connection',(ws,req)=>{
  let tries=0,counter=0,windowStart=0;
  const deadline=setTimeout(()=>ws.close(1008,'Authentication required'),7000);deadline.unref();
  const pulse=setInterval(()=>{if(!ws.pong||ws===host&&!alive(ws))return ws.terminate();ws.pong=false;ws.ping()},25000);pulse.unref();
  ws.pong=true;ws.on('pong',()=>ws.pong=true);ws.on('error',()=>ws.terminate());
  const closeWith=error=>{send(ws,{type:'error',error});ws.close(1008,'Not allowed')};
  ws.on('close',()=>{
   clearTimeout(deadline);clearInterval(pulse);
   if(ws===host){host=null;loseGuest()}
   else if(ws===guest){guest=null;send(host,{type:'left'})}
  });
  ws.on('message',(data,binary)=>{
   if(binary)return ws.close(1003,'Signaling only');
   const now=Date.now();if(now-windowStart>=1000){counter=0;windowStart=now;}if(++counter>48)return ws.close(1008,'Too many messages');
   let m;try{m=JSON.parse(data.toString())}catch{return ws.close(1007,'Bad JSON')}
   if(!m||typeof m.type!=='string')return;
   if(ws!==host&&ws!==guest){
    if(++tries>1)return ws.close(1008,'Authentication required');
    if(m.type==='host'&&hostSession(req)){
     if(host)return closeWith('Co-presenter controls are open in another studio tab.');
     host=ws;ws.request=req;clearTimeout(deadline);return send(ws,{type:'ready',iceServers});
    }
    if(m.type==='join'&&alive(host)&&!guest&&invite?.expires>now&&typeof m.code==='string'&&/^[a-f0-9]{48}$/.test(m.code)&&timingSafeEqual(Buffer.from(invite.code),Buffer.from(m.code))){
     invite=null;guest=ws;clearTimeout(deadline);send(host,{type:'joined'});return send(ws,{type:'ready',iceServers});
    }
    return closeWith('This invite is invalid, expired, or already used. Ask the host for a new link.');
   }
   if(!alive(host)){host?.close(1008,'Session expired');return;}
   if(ws===host&&m.type==='invite'){
    loseGuest();invite={code:randomBytes(24).toString('hex'),expires:now+15*60000};return send(host,{type:'invite',...invite});
   }
   if(ws===host&&m.type==='remove'){loseGuest();return send(host,{type:'removed'})}
   const target=ws===host?guest:host;
   if((m.type==='offer'&&ws===guest||m.type==='answer'&&ws===host)&&typeof m.sdp==='string'&&m.sdp.length<=24000&&m.sdp.startsWith('v=0'))send(target,{type:m.type,sdp:m.sdp});
   if(m.type==='ice'&&m.candidate&&typeof m.candidate.candidate==='string'&&m.candidate.candidate.length<2048)send(target,{type:'ice',candidate:m.candidate});
   if(m.type==='screen'&&ws===guest&&typeof m.on==='boolean')send(target,{type:'screen',on:m.on});
  });
 });
 return {revoke(session){if(host&&hostSession(host.request)===session)host.close(1000,'Host signed out')}};
}
