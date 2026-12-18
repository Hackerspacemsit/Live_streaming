import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import {createYoutube} from './youtube.mjs';

const origin='https://workshop.example';
const video='TeStVid_123', stream='stream-internal', secret='server-only-stream-key';
function fixture({failBindOnce=false,privacy='unlisted',wanted='UCfixture',past=[]}={}){
 const calls=[];let now=Date.now(),life='ready',binds=0;
 const authStatus=()=>({privacyStatus:privacy,lifeCycleStatus:life});
 const fetcher=async(raw,opts)=>{
  const url=new URL(raw);const b=opts.body instanceof URLSearchParams?Object.fromEntries(opts.body):opts.body?JSON.parse(opts.body):{};
  calls.push({url,method:opts.method,body:b,authorization:opts.headers?.Authorization});
  const ok=x=>Response.json(x);
  if(url.hostname==='oauth2.googleapis.com')return ok({access_token:b.grant_type==='refresh_token'?'next-access':'fixture-access',refresh_token:'fixture-refresh',expires_in:3600});
  switch(url.pathname){
   case '/youtube/v3/channels':return ok({items:[{id:'UCfixture',snippet:{title:'Workshop Team'}}]});
   case '/youtube/v3/liveStreams':return ok({id:stream,cdn:{ingestionInfo:{streamName:secret}}});
   case '/youtube/v3/liveBroadcasts':if(url.searchParams.get('mine'))return ok({items:past});return ok(opts.method==='POST'?{id:video,status:authStatus()}:{items:[{id:video,status:authStatus()}]});
   case '/youtube/v3/liveBroadcasts/bind':if(failBindOnce&&!binds++)return Response.json({error:{errors:[{reason:'backendError'}]}},{status:500});return ok({id:video,status:authStatus(),contentDetails:{boundStreamId:stream}});
   case '/youtube/v3/liveBroadcasts/transition':life='complete';return ok({id:video,status:authStatus()});
   default:throw Error('Unexpected API call '+url.pathname);
  }
 };
 const youtube=createYoutube({origin,clientId:'test-client-id',clientSecret:'test-client-secret',expectedChannel:wanted,fetcher,now:()=>now});
 const connect=async(change={})=>{const {url,browser}=youtube.begin();return youtube.finish({state:new URL(url).searchParams.get('state'),browser,code:'fixture-code',...change});};
 return {youtube,calls,connect,setLife:x=>{life=x},advance:ms=>{now+=ms}};
}
test('Google authorization requires the right browser and single-use state; tokens stay out of public info',async()=>{
 const {youtube,calls}=fixture();const {url,browser}=youtube.begin(), parsed=new URL(url);
 assert.equal(parsed.origin,'https://accounts.google.com');
 assert.equal(parsed.searchParams.get('redirect_uri'),origin+'/youtube/callback');
 assert.equal(parsed.searchParams.get('code_challenge_method'),'S256');
 const callback={state:parsed.searchParams.get('state'),code:'fixture-code',browser};
 assert.equal(await youtube.finish({...callback,browser:'other'}),'invalid');assert.equal(calls.length,0);
 assert.equal(await youtube.finish(callback),'connected');
 const verifier=calls[0].body.code_verifier;
 assert.equal(createHash('sha256').update(verifier).digest('base64url'),parsed.searchParams.get('code_challenge'));
 assert.equal(await youtube.finish(callback),'invalid');
 assert.equal(youtube.info().channel,'Workshop Team');
 assert(!JSON.stringify(youtube.info()).includes('fixture-access'));
});
test('rejects the wrong channel and expired authorization',async()=>{
 const wrong=fixture({wanted:'UCwrong'});assert.equal(await wrong.connect(),'wrong-channel');assert.equal(wrong.youtube.info().channel,null);
 const f=fixture(),{url,browser}=f.youtube.begin();f.advance(601000);
 assert.equal(await f.youtube.finish({state:new URL(url).searchParams.get('state'),browser,code:'fixture-code'}),'invalid');
 assert.equal(f.calls.length,0);
});
test('creates and binds an unlisted event, reuses it after bind retry, confirms live and ended',async()=>{
 const {youtube,connect,calls,setLife,advance}=fixture({failBindOnce:true});assert.equal(await connect(),'connected');
 await assert.rejects(youtube.prepare('Git workshop','event details',false));
 assert.deepEqual(await youtube.prepare('Git workshop','event details',false),{video,key:secret});
 const inserts=calls.filter(c=>c.method==='POST'&&c.url.pathname==='/youtube/v3/liveBroadcasts');
 assert.equal(inserts.length,1);assert.equal(inserts[0].body.status.privacyStatus,'unlisted');assert.equal(inserts[0].body.status.selfDeclaredMadeForKids,false);
 assert.equal(inserts[0].body.contentDetails.latencyPreference,'ultraLow');
 assert(!Object.hasOwn(inserts[0].body.contentDetails,'enableLowLatency'));
 assert.equal(inserts[0].body.contentDetails.enableAutoStart,true);assert.equal(inserts[0].body.contentDetails.enableAutoStop,true);
 assert(!JSON.stringify(youtube.info()).includes(secret));
 await assert.rejects(youtube.prepare('Different event','',false),/already prepared/);
 assert.equal(await youtube.lifecycle(video),'ready');setLife('live');
 advance(3650000);assert.equal(await youtube.lifecycle(video),'live');
 assert(calls.some(c=>c.body.grant_type==='refresh_token'));
 assert.equal(await youtube.end(video),true);assert.equal(youtube.info().life,'complete');
 youtube.disconnect();assert.equal(youtube.info().channel,null);
});
test('never returns a relay key if YouTube confirms a public broadcast', async()=>{
 const {connect,youtube}=fixture({privacy:'public'});await connect();
 await assert.rejects(youtube.prepare('Git workshop','',false),/did not confirm an unlisted/);
});
test('clear is not a deletion and cannot clear a live broadcast',async()=>{
 const {connect,youtube,setLife,calls}=fixture();await connect();await youtube.prepare('Git workshop','',false);
 setLife('live');await assert.rejects(youtube.clear(),/End the current/);setLife('ready');await youtube.clear();
 assert.equal(youtube.info().broadcast,null);assert(!calls.some(x=>x.method==='DELETE'));
});

test('past streams include only completed, embeddable, opted-in unlisted events from the connected channel',async()=>{
 const endedAt='2026-12-18T14:00:00.000Z';
 const broadcast={id:'TeStVid_123',snippet:{title:'Git workshop',channelId:'UCfixture',actualEndTime:endedAt,description:'Workshop\n\nListed in Streamspace Past Streams.'},status:{privacyStatus:'unlisted',lifeCycleStatus:'complete'},contentDetails:{enableEmbed:true}};
 const f=fixture({past:[
  broadcast,{...broadcast,id:'Missing_123',snippet:{...broadcast.snippet,description:'No opt-in'}},
  {...broadcast,id:'Private_123',status:{...broadcast.status,privacyStatus:'private'}},
  {...broadcast,id:'Pending_123',status:{...broadcast.status,lifeCycleStatus:'live'}},
  {...broadcast,id:'Foreign_123',snippet:{...broadcast.snippet,channelId:'UCother'}},
  {...broadcast,id:'NoFrame_123',contentDetails:{enableEmbed:false}}
 ]});
 assert.deepEqual(await f.youtube.pastBroadcasts(),[]);
 assert.equal(await f.connect(),'connected');
 assert.deepEqual(await f.youtube.pastBroadcasts(),[{video:broadcast.id,title:'Git workshop',endedAt}]);
 await f.youtube.prepare('New workshop','Details',false,true);
 const create=f.calls.find(c=>c.method==='POST'&&c.url.pathname.endsWith('/liveBroadcasts'));
 assert.match(create.body.snippet.description,/Listed in Streamspace Past Streams\.$/);
});

test('forwards the chosen YouTube latency and does not silently reuse an event with another latency',async()=>{
 const f=fixture();assert.equal(await f.connect(),'connected');
 await f.youtube.prepare('Interactive demo','',false,false,'low');
 assert.equal(f.calls.find(c=>c.method==='POST'&&c.url.pathname.endsWith('/liveBroadcasts')).body.contentDetails.latencyPreference,'low');
 await assert.rejects(f.youtube.prepare('Interactive demo','',false,false,'normal'),/already prepared/);
});
