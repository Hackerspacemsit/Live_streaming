import http from 'node:http';
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {extname} from 'node:path';
import {spawn} from 'node:child_process';
import {WebSocketServer} from 'ws';
import {setupCoPresenter} from './copresenter.mjs';
import {presets,validQuality} from './live-streaming-frontend/src/live/presets.mjs';
import {createYoutube,YoutubeError} from './youtube.mjs';

const port=Number(process.env.PORT||3000), origin=process.env.APP_ORIGIN||process.env.RENDER_EXTERNAL_URL||'http://localhost:'+port;
const pass=process.env.HOST_TOKEN||'', key=process.env.YOUTUBE_STREAM_KEY||'';
const dry=process.env.LOCAL_DRY_RUN==='1' && new URL(origin).hostname==='localhost';
const secure=origin.startsWith('https:');
if(pass.length<24) throw Error('Set HOST_TOKEN to a random secret of at least 24 characters.');
const manual=/^[A-Za-z0-9_-]{8,128}$/.test(key);
const youtube=createYoutube({origin,clientId:process.env.GOOGLE_CLIENT_ID,clientSecret:process.env.GOOGLE_CLIENT_SECRET,expectedChannel:process.env.YOUTUBE_CHANNEL_ID});
if(!dry&&!secure)throw Error('Set APP_ORIGIN to the deployed HTTPS origin.');
if(!dry&&!manual&&!youtube.configured)throw Error('Configure Google OAuth or a manual YOUTUBE_STREAM_KEY.');
const ytCookie=req=>/(?:^|;\s*)yt_state=([A-Za-z0-9_-]+)(?:;|$)/.exec(req.headers.cookie||'')?.[1];
const flowCookie=(v,age)=>'yt_state='+v+'; Path=/youtube/callback; HttpOnly; SameSite=Lax; Max-Age='+age+(secure?'; Secure':'');
const dist=new URL('./live-streaming-frontend/dist/',import.meta.url);
const mime={'.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const assets=new Map([['/',[readFileSync(new URL('index.html',dist)),'text/html; charset=utf-8']]]);
for(const file of ['favicon.svg',...readdirSync(new URL('assets/',dist)).map(name=>'assets/'+name)]){
 const type=mime[extname(file)];
 if(type) assets.set('/'+file,[readFileSync(new URL(file,dist)),type]);
}
const id=()=>randomBytes(18).toString('hex');
let video='', status='waiting', pinned='', poll=null, messages=[], relay=null, lastPush=0, dryFrames=0, preparing=false, tracking=null, roomTitle='Live room', chatOpen=true;
const AUDIENCE_LIMIT=80, PRESENTER_CONNECTIONS=2;
const clients=new Set(), guests=new Map(), tickets=new Map(), sessions=new Map();
const viewers=()=>[...clients].filter(c=>!c.presenter).length;
const cookieVal=(req,name)=>new RegExp('(?:^|;\\s*)'+name+'=([a-f0-9]{36})(?:;|$)').exec(req.headers.cookie||'')?.[1];
const sessionCookie=(value,age)=>'ss_presenter='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(secure?'; Secure':'');
const hostSession=req=>{const token=cookieVal(req,'ss_presenter');return (sessions.get(token)||0)>Date.now()?token:null;};
const hashed=v=>createHash('sha256').update(v).digest();
const passHash=hashed(pass);
let loginFailures=0, loginWindow=0, archive={channel:null,expires:0,replays:[],pending:null};
async function pastStreams(){
 const channel=youtube.info().channelId;
 if(!channel)return [];
 if(archive.channel!==channel)archive={channel,expires:0,replays:[],pending:null};
 const cache=archive;
 if(cache.pending)return cache.pending;
 if(cache.expires>Date.now())return cache.replays;
 cache.pending=youtube.pastBroadcasts().then(data=>{
  if(youtube.info().channelId!==channel||archive!==cache)return [];
  cache.replays=data;cache.expires=Date.now()+60000;return data;
 }).catch(()=>{cache.expires=Date.now()+10000;cache.replays=[];return []}).finally(()=>{cache.pending=null});
 return cache.pending;
}

const clean=(x,n)=>typeof x==='string'?x.trim().slice(0,n):'';
const snap=(guest)=>({video,status,pinned,title:roomTitle,chatOpen,viewers:viewers(),limit:AUDIENCE_LIMIT,messages,poll:poll&&{id:poll.id,question:poll.question,options:poll.options,counts:poll.counts,open:poll.open,voted:poll.votes.has(guest)}});
const publish=()=>{const payload=new Map();for(const c of clients){if(c.res.writableLength>128000){c.res.end();continue} const voted=!!poll?.votes.has(c.guest);if(!payload.has(voted))payload.set(voted,'data: '+JSON.stringify(snap(c.guest))+'\n\n');c.res.write(payload.get(voted));}};
const publishChat=message=>{
 const packet='event: chat\ndata: '+JSON.stringify(message)+'\n\n';
 for(const c of clients){if(c.res.writableLength>128000)c.res.end();else c.res.write(packet);}
};
let updateTimer; const update=()=>{if(updateTimer)return;updateTimer=setTimeout(()=>{updateTimer=null;publish()},120);};
const cookie=req=>cookieVal(req,'workshop');
const guestFor=(req,res)=>{
 const now=Date.now();let g=cookie(req);
 if(guests.has(g)){guests.get(g).seen=now;return g;}
 const occupied=new Set([...clients].map(c=>c.guest));
 for(const [known,data] of guests)if(data.seen<now-14400000&&!occupied.has(known))guests.delete(known);
 if(guests.size>=2000)return '';
 g=id();guests.set(g,{seen:now,action:0});
 res.setHeader('Set-Cookie','workshop='+g+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=14400'+(secure?'; Secure':''));
 return g;
};
const json=(res,code,data)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
async function body(req){let size=0;const parts=[];for await (const p of req){if((size+=p.length)>4096)throw Error('Request too large');parts.push(p)}const b=JSON.parse(Buffer.concat(parts).toString()||'{}');if(!b||typeof b!=='object'||Array.isArray(b))throw Error();return b}
const server=http.createServer(async(req,res)=>{
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; media-src 'self' blob:; connect-src 'self' "+origin.replace(/^http/,'ws')+"; frame-src https://www.youtube.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
 const path=(req.url||'/').split('?')[0];
 if(req.method==='GET'&&path==='/youtube/callback'){
  const u=new URL(req.url,origin);
  const browser=ytCookie(req);
  const result=await youtube.finish({browser,state:u.searchParams.get('state'),code:u.searchParams.get('code'),error:u.searchParams.get('error')});
  res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Cache-Control','no-store');
  if(result!=='invalid')res.setHeader('Set-Cookie',flowCookie('',0));
  res.writeHead(303,{Location:'/?studio=1&connection='+result});return res.end();
 }
 if(req.method==='GET'&&(assets.has(path)||['/watch','/past','/login','/co-present'].includes(path))){const [data,type]=assets.get(path)||assets.get('/');res.writeHead(200,{'Content-Type':type});return res.end(data)}
 if(req.method==='GET'&&path==='/health')return json(res,200,{ok:true,dryRun:dry,...(dry?{decodedFrames:dryFrames}:{})});
 if(req.method==='GET'&&path==='/api/state'){const g=guestFor(req,res);return g?json(res,200,snap(g)):json(res,503,{error:'Room guest limit reached'})}
 if(req.method==='GET'&&path==='/api/session')return json(res,200,{presenter:Boolean(hostSession(req))});
 if(req.method==='GET'&&path==='/api/replays')return json(res,200,{replays:await pastStreams()});
 if(req.method==='GET'&&path==='/api/events'){
  const g=cookie(req);
  const presenter=hostSession(req);
  if(!guests.has(g))return json(res,403,{error:'Join the room first'});
  if(presenter?[...clients].filter(c=>c.presenter).length>=PRESENTER_CONNECTIONS:viewers()>=AUDIENCE_LIMIT)return json(res,429,{error:'The live room is full'});
  const c={res,guest:g,presenter};clients.add(c);
  res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no'});
  res.write('data: '+JSON.stringify(snap(g))+'\n\n');update();
  const timer=setInterval(()=>{if(c.presenter&&!hostSession(req))return res.end();const g=guests.get(c.guest);if(g)g.seen=Date.now();res.write(': heartbeat\n\n');},15000);
  res.on('close',()=>{clearInterval(timer);clients.delete(c);update()});return;
 }
 if(req.method!=='POST'||!path.startsWith('/api/'))return json(res,404,{error:'Not found'});
 if(req.headers.origin!==origin||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return json(res,403,{error:'Wrong origin or content type'});
 const token=hostSession(req), host=Boolean(token), hostOnly=path.startsWith('/api/host/');
 try{
  if(path==='/api/auth/login'){
   const now=Date.now();
   if(now>=loginWindow){loginFailures=0;loginWindow=now+60000;}
   if(loginFailures>=12)return json(res,429,{error:'Too many attempts. Wait a minute and try again.'});
   const b=await body(req);
   if(typeof b.passphrase!=='string'||!timingSafeEqual(hashed(b.passphrase.trim()),passHash)){
    loginFailures++;return json(res,401,{error:'Incorrect presenter passphrase.'});
   }
   for(const [k,expiry] of sessions)if(expiry<=now)sessions.delete(k);
   if(token)sessions.delete(token);
   if(sessions.size>=16)return json(res,429,{error:'Too many presenter sessions. Sign out of another device.'});
   const session=id();sessions.set(session,now+12*3600000);
   res.setHeader('Set-Cookie',sessionCookie(session,43200));
   return json(res,200,{presenter:true});
  }
  if(path==='/api/auth/logout'){
   if(token){coPresenter.revoke(token);sessions.delete(token);for(const c of clients)if(c.presenter===token)c.res.end();}
   res.setHeader('Set-Cookie',sessionCookie('',0));return json(res,200,{presenter:false});
  }
  const g=cookie(req), guest=guests.get(g);
  if(hostOnly&&!host || !hostOnly&&!guest)return json(res,403,{error:hostOnly?'Sign in as presenter first.':'Join the room first.'});
  if(!hostOnly&&Date.now()-guest.action<700)return json(res,429,{error:'Slow down for a moment'});
  if(!hostOnly)guest.action=guest.seen=Date.now();
  const b=await body(req);
  switch(path){
   case '/api/host/youtube-info': return json(res,200,{...youtube.info(),manual,dry});
   case '/api/host/youtube-connect': {
    if(relay||preparing||tracking)return json(res,409,{error:'Stop the ongoing broadcast first.'});
    const {url,browser}=youtube.begin();res.setHeader('Set-Cookie',flowCookie(browser,600));return json(res,200,{url});
   }
   case '/api/host/youtube-disconnect': if(relay||preparing||tracking)return json(res,409,{error:'Stop the ongoing broadcast first.'});youtube.disconnect();archive={channel:null,expires:0,replays:[],pending:null};return json(res,200,{ok:true});
   case '/api/host/youtube-clear': if(relay||preparing||tracking)return json(res,409,{error:'Stop the ongoing broadcast first.'});await youtube.clear();tickets.clear();return json(res,200,{ok:true});
   case '/api/host/recheck':
    if(relay||preparing||tracking||!['needs-studio','interrupted','encoder-error','ending'].includes(status)||youtube.info().broadcast!==video)return json(res,409,{error:'No stopped YouTube event to recheck.'});
    {const life=await youtube.lifecycle(video);if(life!=='complete')return json(res,409,{error:'YouTube has not confirmed the end. Check Live Control Room.'});status='ended';archive.expires=0;update();return json(res,200,{ok:true});}
   case '/api/host/ticket': {
    const quality=b.quality??'economy', latency=b.latency??'ultraLow';
    if(!validQuality(quality)||!['normal','low','ultraLow'].includes(latency))return json(res,400,{error:'Invalid quality or latency preset.'});
    if(relay||preparing||tracking)return json(res,409,{error:'A presenter is already starting or finishing a broadcast.'});
    for(const [t,obj] of tickets)if(obj.expires<Date.now())tickets.delete(t);
    if(tickets.size)return json(res,429,{error:'A start is already pending. Retry after 30 seconds.'});
    let v=clean(b.video,80), streamKey=key;
    const auto=!dry&&b.mode==='auto', title=clean(b.title,100)||'Live room';
    if(auto){
     if(!clean(b.title,100))return json(res,400,{error:'Enter an event title.'});
     if(!['yes','no'].includes(b.kids))return json(res,400,{error:'Select the made-for-kids setting for this event.'});
     preparing=true;
     try{const prepared=await youtube.prepare(title,clean(b.description,1000),b.kids==='yes',b.listReplay===true,latency);v=prepared.video;streamKey=prepared.key;}
     finally{preparing=false;}
    }else if(!dry&&(!manual||!/^[\w-]{11}$/.test(v)))return json(res,400,{error:'Manual mode needs a server stream key and an 11-character video ID.'});
    const ticket=id();tickets.set(ticket,{session:token,video:v,streamKey,auto,title,quality,expires:Date.now()+30000});return json(res,200,{ticket,dry,auto,video:v});
   }
   case '/api/host/status': if(b.action==='end'){if(relay)relay.finish('ended');else status='ended'}else if(b.action==='live'&&status==='sending'&&!dry&&!relay?.auto){status='live'}else return json(res,409,{error:'Start sending video first'});break;
   case '/api/host/remove': messages=messages.filter(m=>m.id!==b.id);break;
   case '/api/host/chat-mode': if(typeof b.open!=='boolean')return json(res,400,{error:'Choose open or paused.'});chatOpen=b.open;break;
   case '/api/host/pin': pinned=clean(b.text,280);break;
   case '/api/host/poll': {
    const q=clean(b.question,140), opts=Array.isArray(b.options)?b.options.slice(0,4).map(x=>clean(x,65)).filter(Boolean):[];
    if(!q||opts.length<2||new Set(opts).size!==opts.length)return json(res,400,{error:'Enter a question and 2–4 different options'});
    poll={id:id(),question:q,options:opts,counts:opts.map(()=>0),votes:new Set(),open:true};break;
   }
   case '/api/host/close': if(poll)poll.open=false;break;
   case '/api/chat': {
    if(!chatOpen&&!host)return json(res,409,{error:'The presenter paused chat.'});
    const name=host?'Host':clean(b.name,28), text=clean(b.text,280);
    if(!name||!text)return json(res,400,{error:'Enter your name and message'});
    const message={id:id(),name,text,host};messages.push(message);messages=messages.slice(-50);publishChat(message);return json(res,200,{ok:true});
   }
   case '/api/vote': {
    if(!poll?.open||b.id!==poll.id||poll.votes.has(g)||!Number.isInteger(b.option)||b.option<0||b.option>=poll.options.length)return json(res,409,{error:'Vote is not available'});
    poll.votes.add(g);poll.counts[b.option]++;break;
   }
   default:return json(res,404,{error:'Not found'});
  }
  update();return json(res,200,{ok:true});
 }catch(e){return e instanceof YoutubeError?json(res,e.status,{error:e.message}):json(res,400,{error:'Invalid request'});}
});
const coPresenter=setupCoPresenter(server,{origin,hostSession});
const wss=new WebSocketServer({noServer:true,maxPayload:2*1024*1024,perMessageDeflate:false});
server.on('upgrade',(req,socket,head)=>{
 if(req.url?.split('?')[0]==='/co-signaling')return;
 if(req.url!=='/ingest'||req.headers.origin!==origin||wss.clients.size>=3)return socket.destroy();
 const session=hostSession(req);if(!session)return socket.destroy();
 wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,session));
});
wss.on('connection',(ws,session)=>{
 let ingest=null;const startDeadline=setTimeout(()=>ws.close(1008,'Missing ticket'),5000);
 ws.on('error',()=>ingest?.finish('interrupted'));
 ws.on('close',()=>{clearTimeout(startDeadline);ingest?.finish('interrupted')});
 ws.on('message',(data,binary)=>{
  if(!ingest){
   if(binary||data.length>100)return ws.close(1008,'Invalid ticket');
   const token=data.toString();const permit=tickets.get(token);tickets.delete(token);
   if(!permit||permit.session!==session||permit.expires<Date.now()||relay||tracking)return ws.close(1008,'Invalid or expired ticket');
   clearTimeout(startDeadline);
   if(!dry && video && permit.video!==video){pinned='';poll=null;messages=[];chatOpen=true;}
   video=permit.video;roomTitle=permit.title;status=dry?'test':'sending';update();
   const p=presets[permit.quality];
   const ff=spawn('ffmpeg',['-hide_banner','-loglevel','warning','-nostdin',...(dry?['-progress','pipe:3','-stats_period','0.25']:[]),'-threads','2','-f','webm','-probesize','32768','-analyzeduration','100000','-i','pipe:0','-map','0:v:0','-map','0:a:0','-vf','fps='+p.fps+',format=yuv420p','-c:v','libx264','-threads','2','-preset','ultrafast','-tune','zerolatency','-g',String(p.fps*2),'-keyint_min',String(p.fps*2),'-sc_threshold','0','-b:v',p.kbps+'k','-maxrate',p.kbps+'k','-bufsize',p.kbps+'k','-c:a','aac','-b:a','96k','-ar','48000',...(dry?['-f','null','-']:['-f','flv','rtmps://a.rtmps.youtube.com:443/live2/'+permit.streamKey])],{stdio:['pipe','ignore','pipe',dry?'pipe':'ignore']});
   ff.stderr.resume(); // Never log encoder arguments, stream keys or media.
   if(dry){dryFrames=0;let buf='';ff.stdio[3].setEncoding('utf8');ff.stdio[3].on('data',chunk=>{buf+=chunk;const lines=buf.split('\n');buf=lines.pop();for(const line of lines)if(line.startsWith('frame='))dryFrames=Number(line.slice(6))||dryFrames;});}
   let done=false;
   function finish(reason){
    if(done)return;done=true;clearInterval(watch);clearInterval(monitor);ff.stdin.end();
    setTimeout(()=>{if(ff.exitCode===null)ff.kill('SIGKILL')},10000).unref();
    if(relay===ingest){relay=null;status=permit.auto?'ending':reason;update()}
    if(ws.readyState===1){ws.send(JSON.stringify({type:'status',status:permit.auto?'ending':reason}));ws.close()}
    if(permit.auto)monitorEnd(permit.video);
   }
   const watch=setInterval(()=>{if(Date.now()-lastPush>12000)finish('interrupted')},2000);watch.unref();
   let checking=false, failures=0, reportedLive=false;
   const check=async()=>{
    if(!permit.auto||done||checking)return;
    checking=true;
    try{
     const life=await youtube.lifecycle(permit.video);if(done)return;
     failures=0;
     if(life==='live'&&!reportedLive){reportedLive=true;status='live';update();}
     else if(life==='complete'||life==='revoked')finish('ended');
    }catch(e){if(!done&&(e.status===409||e.status===404||++failures>=3))finish('interrupted');}
    finally{checking=false;}
   };
   const monitor=setInterval(check,4000);monitor.unref();
   lastPush=Date.now();relay=ingest={ff,finish,started:lastPush,auto:permit.auto};
   ff.on('spawn',()=>{if(ws.readyState===1)ws.send('{"type":"ready"}')});
   ff.on('error',()=>finish('encoder-error'));ff.stdin.on('error',()=>finish('encoder-error'));
   ff.on('close',code=>{if(!done)finish(code===0&&dry?'ended':'encoder-error')});
   return;
  }
  if(!binary){if(data.toString()==='stop')ingest.finish('ended');else ws.close(1008,'Invalid message');return}
  if(relay!==ingest)return;
  lastPush=Date.now();
  if(ingest.ff.stdin.writableLength>1024*1024||lastPush-ingest.started>3*3600*1000)return ingest.finish('interrupted');
  ingest.ff.stdin.write(data);
 });
});
function monitorEnd(id){
 const marker={id};tracking=marker;
 void (async()=>{
  try{
   for(let i=0;i<12;i++){
    try{if(i===0?await youtube.end(id):(await youtube.lifecycle(id))==='complete'){if(tracking===marker&&video===id){status='ended';archive.expires=0;update()}return;}}
    catch(e){if(e.status===401||e.status===404||e.status===409)break;}
    await new Promise(r=>setTimeout(r,5000));
   }
   if(tracking===marker&&video===id){status='needs-studio';update();}
  }finally{if(tracking===marker)tracking=null;}
 })();
}
server.listen(port,dry?'127.0.0.1':'0.0.0.0',()=>console.log('Streamspace ready on port '+port));
