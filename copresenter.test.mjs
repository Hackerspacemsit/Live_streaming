import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {test} from 'node:test';
import WebSocket from 'ws';
import {setupCoPresenter} from './copresenter.mjs';
import {presets,validQuality} from './live-streaming-frontend/src/live/presets.mjs';

test('quality presets select actual dimensions, frame rates and encoder rates',()=>{
 assert.deepEqual(Object.values(presets).map(p=>[p.width,p.height,p.fps,p.kbps]),[[960,540,24,1200],[1280,720,30,4000],[1920,1080,30,10000]]);
 assert.equal(validQuality('__proto__'),false);assert.equal(validQuality('4k'),false);
});
test('co-presenter invitation is single-use, private, revocable and separate from host actions', {timeout:8000},async t=>{
 const origin='http://localhost:4328', server=createServer();
 const ctrl=setupCoPresenter(server,{origin,hostSession:req=>req.headers.cookie==='host=local'?'host-session':null,env:{}});
 server.listen(4328,'127.0.0.1');await once(server,'listening');
 const sockets=[];
 t.after(()=>{sockets.forEach(s=>s.terminate());server.close()});
 async function connect(cookie,source=origin){
  const ws=new WebSocket('ws://localhost:4328/co-signaling',{origin:source,headers:cookie?{cookie}:{}});
  const queue=[], pending=[];
  ws.on('message',d=>{const x=JSON.parse(d);if(pending.length)pending.shift()(x);else queue.push(x);});
  sockets.push(ws);await once(ws,'open');
  return {ws,send:x=>ws.send(JSON.stringify(x)),next:()=>queue.length?Promise.resolve(queue.shift()):new Promise(r=>pending.push(r))};
 }
 await assert.rejects(connect(null,'https://elsewhere.invalid'));
 const unauth=await connect();unauth.send({type:'host'});assert.equal((await unauth.next()).type,'error');
 const host=await connect('host=local');host.send({type:'host'});assert.equal((await host.next()).type,'ready');
 host.send({type:'invite'});const {code,expires}=await host.next();assert.match(code,/^[a-f0-9]{48}$/);assert(expires>Date.now());
 const denied=await connect();denied.send({type:'join',code:'0'.repeat(48)});assert.equal((await denied.next()).type,'error');
 const guest=await connect();guest.send({type:'join',code});assert.equal((await guest.next()).type,'ready');assert.deepEqual(await host.next(),{type:'joined'});
 const replay=await connect();replay.send({type:'join',code});assert.equal((await replay.next()).type,'error');
 guest.send({type:'answer',sdp:'v=0 WRONG DIRECTION'});
 guest.send({type:'offer',sdp:'v=0 TEST OFFER'});assert.deepEqual(await host.next(),{type:'offer',sdp:'v=0 TEST OFFER'});
 host.send({type:'answer',sdp:'v=0 TEST ANSWER'});assert.deepEqual(await guest.next(),{type:'answer',sdp:'v=0 TEST ANSWER'});
 guest.send({type:'screen',on:true});assert.deepEqual(await host.next(),{type:'screen',on:true});
 host.send({type:'remove'});assert.deepEqual(await guest.next(),{type:'removed'});assert.deepEqual(await host.next(),{type:'left'});assert.deepEqual(await host.next(),{type:'removed'});
 const reused=await connect();reused.send({type:'join',code});assert.equal((await reused.next()).type,'error');
 const close=once(host.ws,'close');ctrl.revoke('host-session');await close;
});
