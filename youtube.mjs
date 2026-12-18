import {createHash, randomBytes} from 'node:crypto';

const nonce=()=>randomBytes(36).toString('base64url');
const safeId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const videoId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{11}$/.test(x);
const keyOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(x);
const replayFooter='Listed in Streamspace Past Streams.';
const oauthScope='https://www.googleapis.com/auth/youtube.force-ssl';
const reasons={
 liveStreamingNotEnabled:'Enable live streaming on this channel in YouTube Studio first.',
 livePermissionBlocked:'This account is not allowed to broadcast on that YouTube channel.',
 insufficientPermissions:'Reconnect the channel and grant YouTube permissions.',
 quotaExceeded:'The YouTube API quota for this Google Cloud project has been reached.',
 accessNotConfigured:'Enable YouTube Data API v3 in the Google Cloud project.',
 invalid_grant:'Google authorization expired. Reconnect YouTube.',
 invalid_client:'Check the Google OAuth client ID and secret on the server.',
 invalidTransition:'YouTube has not reached the required broadcast state.',
 errorStreamInactive:'YouTube has not detected an active feed yet.'
};
export class YoutubeError extends Error{
 constructor(message,status=502){super(message);this.name='YoutubeError';this.status=status;}
}
export function createYoutube({origin,clientId,clientSecret,expectedChannel='',fetcher=fetch,now=()=>Date.now()}){
 const configured=Boolean(clientId&&clientSecret);
 const redirect=origin+'/youtube/callback';
 let flow=null, account=null, connecting=false, producing=false, room=null, inFlightRefresh=null;
 async function request(url,opts={},label='YouTube'){
  let res;try{res=await fetcher(url,{...opts,redirect:'error',signal:AbortSignal.timeout(8000)})}
  catch{throw new YoutubeError(label+' could not be reached. Check again before retrying.')}
  if(res.status===204)return {};
  let data;try{data=await res.json()}catch{throw new YoutubeError(label+' returned an unreadable response.')}
  if(!res.ok){
   const reason=typeof data.error==='string'?data.error:data.error?.errors?.[0]?.reason;
   throw new YoutubeError(reasons[reason]||label+' rejected the request. Check YouTube Studio or Google Cloud settings.',res.status===401?401:502);
  }
  return data;
 }
 const token=(params)=>request('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({...params,client_id:clientId,client_secret:clientSecret})},'Google sign-in');
 const call=(access,path,params,method='GET',body)=>request('https://www.googleapis.com/youtube/v3/'+path+'?'+new URLSearchParams(params),{method,headers:{Authorization:'Bearer '+access,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 async function getAccess(){
  if(!account)throw new YoutubeError('Connect your YouTube channel first.',409);
  if(account.expiry>now()+45000)return account.access;
  if(!account.refresh)throw new YoutubeError('Google authorization expired. Reconnect YouTube.',401);
  if(!inFlightRefresh){
   const current=account;
   inFlightRefresh=token({grant_type:'refresh_token',refresh_token:current.refresh}).then(data=>{
    if(account!==current||!data.access_token)throw new YoutubeError('Reconnect YouTube.',401);
    account.access=data.access_token;account.expiry=now()+Number(data.expires_in||3600)*1000;return account.access;
   }).finally(()=>{inFlightRefresh=null;});
  }
  return inFlightRefresh;
 }
 const api=async(...args)=>call(await getAccess(),...args);
 function begin(){
  if(!configured)throw new YoutubeError('Google OAuth is not configured on this host.',409);
  if(connecting||producing||room&& !['complete','revoked'].includes(room.life))throw new YoutubeError('Finish the current YouTube event before switching channels.',409);
  const state=nonce(), browser=nonce(), verifier=nonce()+nonce();
  flow={state,browser,verifier,expires:now()+600000};
  const params={client_id:clientId,redirect_uri:redirect,response_type:'code',access_type:'offline',prompt:'consent select_account',scope:oauthScope,state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'};
  return {url:'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams(params),browser};
 }
 async function finish({state,code,browser,error}){
  if(!flow||connecting||flow.expires<now()||!browser||state!==flow.state||browser!==flow.browser)return 'invalid';
  const {verifier}=flow;flow=null;
  if(error||!code)return 'cancelled';
  connecting=true;
  try{
   const data=await token({code,code_verifier:verifier,grant_type:'authorization_code',redirect_uri:redirect});
   if(!data.access_token)return 'failed';
   const list=await call(data.access_token,'channels',{part:'snippet',mine:'true',maxResults:'2'});
   const channel=list.items?.length===1?list.items[0]:null;
   if(!channel||!safeId(channel.id)||expectedChannel&&channel.id!==expectedChannel)return 'wrong-channel';
   account={access:data.access_token,refresh:data.refresh_token||'',expiry:now()+Number(data.expires_in||3600)*1000,channel:channel.snippet?.title||channel.id,channelId:channel.id};
   return 'connected';
  }catch{return 'failed'}finally{connecting=false;}
 }
 const info=()=>({available:configured,channel:account?.channel||null,channelId:account?.channelId||null,broadcast:room?.video||null,title:room?.title||null,life:room?.life||null});
 async function prepare(title, description, madeForKids, listReplay=false,latencyPreference='ultraLow'){
  if(listReplay)description=(description.trimEnd()+'\n\n'+replayFooter).trimStart();
  if(!configured||!account)throw new YoutubeError('Connect your YouTube channel first.',409);
  if(producing)throw new YoutubeError('The previous YouTube request is still running.',409);
  if(room && !['complete','revoked'].includes(room.life) && (room.title!==title||room.description!==description||room.madeForKids!==madeForKids||room.latencyPreference!==latencyPreference))throw new YoutubeError('A YouTube event is already prepared. Finish it or clear it before creating another.',409);
  producing=true;
  try{
   if(!room||['complete','revoked'].includes(room.life))room={title,description,madeForKids,latencyPreference,life:'created'};
   if(room.ready)return {video:room.video,key:room.key};
   if(!room.stream){
    const s=await api('liveStreams',{part:'snippet,cdn,contentDetails'},'POST',{snippet:{title:title+' • web encoder'},cdn:{ingestionType:'rtmp',resolution:'variable',frameRate:'variable'},contentDetails:{isReusable:false}});
    if(!safeId(s.id)||!keyOk(s.cdn?.ingestionInfo?.streamName))throw new YoutubeError('YouTube did not return a usable stream key.');
    room.stream=s.id;room.key=s.cdn.ingestionInfo.streamName;
   }
   if(!room.video){
    const b=await api('liveBroadcasts',{part:'snippet,status,contentDetails'},'POST',{snippet:{title,description,scheduledStartTime:new Date(now()).toISOString()},status:{privacyStatus:'unlisted',selfDeclaredMadeForKids:madeForKids},contentDetails:{enableAutoStart:true,enableAutoStop:true,enableEmbed:true,enableDvr:true,latencyPreference,recordFromStart:true,monitorStream:{enableMonitorStream:false}}});
    if(!videoId(b.id)||b.status?.privacyStatus!=='unlisted')throw new YoutubeError('YouTube did not confirm an unlisted broadcast. Check Studio before retrying.');
    room.video=b.id;
   }
   const b=await api('liveBroadcasts/bind',{part:'id,status,contentDetails',id:room.video,streamId:room.stream},'POST');
   if(b.id!==room.video||b.contentDetails?.boundStreamId!==room.stream||b.status?.privacyStatus!=='unlisted')throw new YoutubeError('YouTube did not confirm the unlisted broadcast and its encoder binding.');
   room.ready=true;room.life=b.status?.lifeCycleStatus||'ready';return {video:room.video,key:room.key};
  }finally{producing=false;}
 }
 async function lifecycle(video){
  if(!room||video!==room.video)throw new YoutubeError('This broadcast is not owned by the current studio session.',409);
  const r=await api('liveBroadcasts',{part:'status',id:video});
  const b=r.items?.find(x=>x.id===video);
  if(!b)throw new YoutubeError('YouTube could not find the prepared broadcast.',404);
  if(b.status?.privacyStatus!=='unlisted')throw new YoutubeError('The broadcast is no longer unlisted. Check YouTube Studio.',409);
  room.life=b.status?.lifeCycleStatus||'unknown';return room.life;
 }
 async function end(video){
  const life=await lifecycle(video);
  if(life==='complete')return true;
  if(life!=='live')return false;
  const b=await api('liveBroadcasts/transition',{part:'id,status',id:video,broadcastStatus:'complete'},'POST');
  if(b.id!==video||b.status?.lifeCycleStatus!=='complete')return false;
  room.life='complete';return true;
 }
 async function clear(){
  if(producing||connecting)throw new YoutubeError('Wait for the pending YouTube request.',409);
  if(room?.video){const life=await lifecycle(room.video);if(['live','liveStarting','testing','testStarting'].includes(life))throw new YoutubeError('End the current broadcast in YouTube Studio before clearing it.',409);}
  room=null;
 }
 function disconnect(){if(flow)flow=null;if(producing||connecting||room&&!['complete','revoked'].includes(room.life))throw new YoutubeError('Clear or finish the existing event first.',409);account=null;room=null;}
 async function pastBroadcasts(){
  if(!account)return [];
  const linked=account,replays=[];let pageToken='';
  for(let i=0;i<4;i++){
   const p=await api('liveBroadcasts',{part:'snippet,status,contentDetails',mine:'true',maxResults:'50',...(pageToken?{pageToken}:{})});
   if(account!==linked)return [];
   for(const b of p.items||[]){
    const snippet=b.snippet||{}, endedAt=snippet.actualEndTime||'';
    if(!videoId(b.id)||!Number.isFinite(Date.parse(endedAt))||snippet.channelId!==linked.channelId||
       b.status?.lifeCycleStatus!=='complete'||b.status?.privacyStatus!=='unlisted'||b.contentDetails?.enableEmbed!==true||
       !snippet.description?.trimEnd().endsWith(replayFooter))continue;
    if(!replays.some(x=>x.video===b.id))replays.push({video:b.id,title:String(snippet.title||'Streamspace replay').slice(0,100),endedAt});
   }
   pageToken=p.nextPageToken;if(!pageToken)break;
  }
  return replays.sort((a,b)=>Date.parse(b.endedAt)-Date.parse(a.endedAt)).slice(0,100);
 }
 return {configured,begin,finish,info,prepare,lifecycle,end,clear,disconnect,pastBroadcasts};
}
