import React, {useEffect,useState} from 'react';
import {AudioLines, Bell, Clock, Compass, LockKeyhole, Menu, Play, Radio, Search, Sparkles, Video, X} from 'lucide-react';
import Artwork from './components/Artwork';
import Room from './live/Room';
import {initCoGuest} from './live/co-client';
import './live/room.css';

const params=new URLSearchParams(location.search);
const studioRequested=params.has('studio')||location.hash==='#studio';
const past=location.pathname==='/past'||location.hash==='#following';
const watching=location.pathname==='/watch';
const replayId=watching?params.get('replay'):null;
const loginPage=location.pathname==='/login';
const guestRemembered=()=>{try{return sessionStorage.getItem('streamspace-guest')==='1'}catch{return false;}};
const rememberGuest=()=>{try{sessionStorage.setItem('streamspace-guest','1')}catch{}};
const API=async (path,data)=>{
 const response=await fetch(path,data===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const out=await response.json();if(!response.ok)throw Error(out.error||'Could not connect. Try again.');return out;
};

function Login({showStudio,error,onEnterGuest}){
 const [notice,setNotice]=useState(error||''),[pending,setPending]=useState(false);
 async function signIn(e){
  e.preventDefault();const field=e.currentTarget.elements.passphrase;
  setPending(true);setNotice('');
  try{await API('/api/auth/login',{passphrase:field.value});field.value='';location.replace('/?studio=1');}
  catch(err){setNotice(err.message);setPending(false);}
 }
 return <div className="entry-shell">
  <a className="brand entry-brand" href="/"><span className="brand-mark"><AudioLines size={23}/></span>stream<span>space</span><span className="brand-period">.</span></a>
  <div className="entry-grid"><section className="entry-art"><Artwork/><div className="entry-art-copy"><span className="eyebrow">A SPACE FOR THE CURIOUS</span><h1>Good ideas happen live.</h1><p>Watch workshops, ask questions, and learn together.</p></div></section>
  <section className="entry-card"><span className="eyebrow"><span className="tiny-dot"/>JOIN STREAMSPACE</span><h2>{showStudio?'Presenter sign in':'Welcome to Streamspace'}</h2>
   <button className="primary-button entry-guest" onClick={onEnterGuest}><Play size={15}/> Continue as guest</button><p>No account needed to watch, chat, or vote.</p>
   <form onSubmit={signIn} method="post"><h3><LockKeyhole size={16}/> Presenter sign in</h3><label htmlFor="passphrase">Host passphrase</label><input id="passphrase" name="passphrase" type="password" autoComplete="current-password" required maxLength={256} placeholder="Enter your private passphrase"/>
    <button className="secondary" type="submit" disabled={pending}>{pending?'Signing in…':'Sign in as presenter'}</button><p className="entry-error" role="alert">{notice}</p>
   </form>
  </section></div>
 </div>;
}

function Archive({replayId,query}){
 const [state,setState]=useState({pending:true,replays:[],error:false});
 useEffect(()=>{let active=true;API('/api/replays').then(data=>{if(active)setState({pending:false,replays:data.replays||[],error:false})}).catch(()=>{if(active)setState({pending:false,replays:[],error:true})});return()=>{active=false}},[]);
 if(replayId){
  const replay=state.replays.find(r=>r.video===replayId);
  return <><a className="follow-button" href="/past">← Past streams</a><div className="page-heading archive-heading"><div><span className="eyebrow">STREAMSPACE REPLAY</span><h1>{replay?.title||'Watch replay'}</h1></div></div>
   {replay?<><div className="archive-player"><iframe title={replay.title} src={'https://www.youtube.com/embed/'+replay.video} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen/></div><p className="archive-date">Recorded {new Date(replay.endedAt).toLocaleDateString()}</p></>:<div className="empty-state">{state.pending?'Loading replay…':'This replay isn’t available.'}</div>}
  </>;
 }
 const replays=state.replays.filter(r=>r.title.toLowerCase().includes(query.trim().toLowerCase()));
 return <><div className="page-heading"><div><span className="eyebrow"><span className="tiny-dot"/>THE STREAMSPACE ARCHIVE</span><h1>Past streams</h1><p>Watch recordings the presenter has chosen to share.</p></div></div>
 <div className="section-heading"><h2><Clock size={17}/> Recent replays</h2><span className="stream-total">{replays.length} {replays.length===1?'replay':'replays'}</span></div>
 {replays.length?<div className="stream-grid">{replays.map(r=><a className="stream-card" key={r.video} href={'/watch?replay='+encodeURIComponent(r.video)}><div className="card-cover"><Artwork/><span className="live-badge">REPLAY</span></div><div className="card-content"><span className="avatar avatar-amber">SS</span><div><h3>{r.title}</h3><p>{new Date(r.endedAt).toLocaleDateString()}</p></div></div></a>)}</div>:<div className="empty-state"><Clock size={25}/><h3>{state.pending?'Loading past streams…':state.error?'Couldn’t load replays.':query?'No replays match that search.':'No past streams yet.'}</h3><p>Completed streams appear here when their replays are shared.</p><a href="/">Back to Explore ↗</a></div>}</>;
}

function CoGuestPage(){
 useEffect(()=>{
  const code=location.hash.slice(1), nodes=Object.fromEntries(['join','mute','share','leave','monitor','status','video'].map(id=>[id,document.getElementById('call-'+id)]));
  initCoGuest({code,nodes});
 },[]);
 return <main className="entry-shell"><section className="entry-card co-guest"><span className="eyebrow">STREAMSPACE · CO-PRESENTER</span><h1>Join your host</h1><p>Use headphones and desktop Chrome or Edge. Your microphone is heard by the host and included while the host is broadcasting. The host controls when your shared screen goes on air.</p>
  <div className="row"><button id="call-join">Join with microphone</button><button className="secondary" id="call-mute" disabled>Mute microphone</button><button className="secondary" id="call-share" disabled>Share screen</button><button className="secondary" id="call-leave" disabled>Leave</button></div>
  <p id="call-status" role="status">Only join if you intend to speak on the workshop stream.</p><video id="call-video" className="co-video" autoPlay muted playsInline hidden/><audio id="call-monitor" autoPlay controls aria-label="Host audio"/>
 </section></main>;
}
export default function App(){return location.pathname==='/co-present'?<CoGuestPage/>:<MainApp/>;}
function MainApp(){
 const [menu,setMenu]=useState(false),[access,setAccess]=useState('checking'),[error,setError]=useState(''),[search,setSearch]=useState(params.get('q')||''),[info,setInfo]=useState(null);
 useEffect(()=>{let active=true;API('/api/session').then(s=>{if(active)setAccess(s.presenter?'presenter':'viewer')}).catch(()=>{if(active){setAccess('viewer');setError('Couldn’t verify your session. Try again if you’re presenting.')}});return()=>{active=false}},[]);
 const [guest,setGuest]=useState(guestRemembered);
 const presenter=access==='presenter', studio=studioRequested&&presenter;
 const gate=(studioRequested&&!presenter)||loginPage||(!presenter&&!guest);
 const roomActive=access!=='checking'&&!gate&&!past&&!replayId;
 useEffect(()=>{
  if(!roomActive)return;
  const receive=e=>setInfo(e.detail);
  window.addEventListener('streamspace-state',receive);
  import('./live/room-client.js').catch(()=>{const node=document.getElementById('messageStatus');if(node)node.textContent='Could not load the live controls. Try refreshing.'});
  return ()=>window.removeEventListener('streamspace-state',receive);
 },[roomActive]);
 const status=info?.status, live=status==='live',title=info?.title||'Live room';
 function enterGuest(){rememberGuest();if(studioRequested||loginPage)location.replace('/');else setGuest(true);}
 async function logOut(){try{await API('/api/auth/logout',{});location.replace('/login')}catch(e){setError(e.message)}}
 if(access==='checking')return <div className="entry-shell"><div className="entry-card" role="status">Opening Streamspace…</div></div>;
 if(gate)return <Login showStudio={studioRequested} error={error} onEnterGuest={enterGuest}/>;
 return <div className="app-shell live-app">
  <header className="topbar">
   <a className="brand" href="/" aria-label="Streamspace home"><span className="brand-mark"><AudioLines size={23}/></span>stream<span>space</span><span className="brand-period">.</span></a>
   <nav className="top-nav" aria-label="Main navigation"><a href="/" className={!studio&&!past&&!watching?'active':''}>Explore</a><a href="/past" className={past?'active':''}>Past streams</a></nav>
   <form className="search-box" onSubmit={e=>{e.preventDefault();if(studio||watching){location.href='/?q='+encodeURIComponent(search)+'#browse';return}if(!past)document.getElementById('browse')?.scrollIntoView({behavior:'smooth'})}}><Search size={17}/><input aria-label="Search streams" value={search} placeholder="Search streams…" onChange={e=>setSearch(e.target.value)}/><span>↵</span></form>
   <div className="top-actions">{presenter?<><a href="/?studio=1" className="primary-button go-live"><Radio size={16}/> Go live</a><button type="button" className="venue-link" onClick={logOut}>Sign out</button></>:<a className="venue-link" href="/login">Presenter login</a>}
    <a className="icon-button notification-button" href="/watch#live-chat" aria-label="Open live chat"><Bell size={19}/></a>
    <button className="icon-button mobile-menu-button" aria-label={menu?'Close menu':'Open menu'} aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button>
   </div>
  </header>
  <aside className={'sidebar'+(menu?' sidebar-open':'')}>
   <div className="sidebar-scroll"><span className="nav-label">YOUR SPACE</span><nav aria-label="Sidebar">
    <a href="/" className={!studio&&!past&&!watching?'selected':''}><Compass size={19}/>Explore<span className="nav-spark">✦</span></a><a href="/past" className={past?'selected':''}><Clock size={19}/>Past streams</a>
    {presenter&&<a href="/?studio=1" className={studio?'selected':''}><Video size={19}/>Creator studio</a>}
   </nav><div className="sidebar-divider"/><div className="sidebar-label-row"><span className="nav-label">LIVE CREATORS</span><span className="creator-count">{live?'01':'00'}</span></div><div className="creator-list">{live?<a href="/watch" className="creator-link"><span className="avatar avatar-cyan">SS</span><span className="creator-text"><strong>{title}</strong><small>Live on Streamspace</small></span><span className="creator-live-dot"/></a>:<p className="no-creators">No creators live yet</p>}</div></div>
   <div className="sidebar-invite"><div className="invite-icon"><Sparkles size={20}/></div><h3>Your ideas.<br/>Your audience.</h3><p>{presenter?'Great things start with a little “Go live”.':'Catch up on workshops and live discussions.'}</p><a href={presenter?'/?studio=1':'/past'}>{presenter?'Start creating':'Watch past streams'} <span>↗</span></a></div>
   <div className="sidebar-footer"><span className="tiny-dot"/>A space for the curious.<small>Made to connect. Built together.</small></div>
  </aside>
  <main className={'room-surface'+(watching?' watch-page':'')}>{error&&<p role="alert">{error}</p>}
   {past||replayId?<Archive replayId={replayId} query={search}/>:<Room studio={studio} watching={watching} title={title} status={status||'waiting'} search={search} video={info?.video}/>}
   <footer className="page-footer"><span>Not just a stream. A shared moment.</span><span>streamspace<span className="brand-period">.</span></span></footer>
  </main>
 </div>;
}
