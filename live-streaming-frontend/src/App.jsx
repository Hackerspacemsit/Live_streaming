import React, {useEffect,useState} from 'react';
import {AudioLines, Bell, Compass, Heart, Menu, Radio, Search, Sparkles, Video, X} from 'lucide-react';
import Room from './live/Room';
import './live/room.css';

const studio = new URLSearchParams(location.search).has('studio') || location.hash === '#studio';
const following = location.hash === '#following' && !studio;
const getSaved = () => {try{return localStorage.getItem('streamspace-follow')==='1'}catch{return false}};

export default function App(){
  const [menu,setMenu]=useState(false), [saved,setSaved]=useState(getSaved), [search,setSearch]=useState(''), [info,setInfo]=useState(null);
  useEffect(()=>{
    const receive=e=>setInfo(e.detail);
    window.addEventListener('streamspace-state',receive);
    import('./live/room-client.js').catch(()=>{document.getElementById('messageStatus').textContent='Could not load the live controls. Try refreshing.'});
    return ()=>window.removeEventListener('streamspace-state',receive);
  },[]);
  const status=info?.status, live=status==='live';
  const title=info?.title || 'Live room';
  function follow(){const value=!saved;setSaved(value);try{localStorage.setItem('streamspace-follow',value?'1':'0')}catch{}}
  return <div className="app-shell live-app">
    <header className="topbar">
      <a className="brand" href="/" aria-label="Streamspace home"><span className="brand-mark"><AudioLines size={23}/></span>stream<span>space</span><span className="brand-period">.</span></a>
      <nav className="top-nav" aria-label="Main navigation"><a href="/" className={!studio&&!following?'active':''}>Explore</a><a href="/?view=following#following" className={following?'active':''}>Following</a></nav>
      <form className="search-box" onSubmit={e=>{e.preventDefault(); if(studio){location.href='/?q='+encodeURIComponent(search)+'#browse';return} document.getElementById('browse')?.scrollIntoView({behavior:'smooth'});}}><Search size={17}/><input aria-label="Search streams" value={search} placeholder="Search streams, creators…" onChange={e=>setSearch(e.target.value)}/><span>↵</span></form>
      <div className="top-actions">
        <a href="/?studio=1" className="primary-button go-live"><Radio size={16}/> Go live</a>
        <a className="icon-button notification-button" href="/#live-chat" aria-label="Open live chat"><Bell size={19}/></a>
        <a className="avatar avatar-amber account-button" href="/?view=following#following" aria-label="Open followed streams">YO</a>
        <button className="icon-button mobile-menu-button" aria-label={menu?'Close menu':'Open menu'} aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button>
      </div>
    </header>
    <aside className={'sidebar'+(menu?' sidebar-open':'')}>
      <div className="sidebar-scroll">
        <span className="nav-label">YOUR SPACE</span>
        <nav aria-label="Sidebar"><a href="/" className={!studio&&!following?'selected':''}><Compass size={19}/>Explore<span className="nav-spark">✦</span></a><a href="/?view=following#following" className={following?'selected':''}><Heart size={19}/>Following</a><a href="/?studio=1" className={studio?'selected':''}><Video size={19}/>Creator studio</a></nav>
        <div className="sidebar-divider"/><div className="sidebar-label-row"><span className="nav-label">LIVE CREATORS</span><span className="creator-count">{live?'01':'00'}</span></div>
        <div className="creator-list">{live?<a href="/#spotlight" className="creator-link"><span className="avatar avatar-cyan">SS</span><span className="creator-text"><strong>{title}</strong><small>Live on Streamspace</small></span><span className="creator-live-dot"/></a>:<p className="no-creators">No creators live yet</p>}</div>
      </div>
      <div className="sidebar-invite"><div className="invite-icon"><Sparkles size={20}/></div><h3>Your ideas.<br/>Your audience.</h3><p>Great things start with<br/>a little “Go live”.</p><a href="/?studio=1">Start creating <span>↗</span></a></div>
      <div className="sidebar-footer"><span className="tiny-dot"/>A space for the curious.<small>Made to connect. Built together.</small></div>
    </aside>
    <main className="room-surface">
      <Room studio={studio} following={following} saved={saved} onFollow={follow} title={title} status={status||'waiting'} search={search||new URLSearchParams(location.search).get('q')||''} video={info?.video}/>
      <footer className="page-footer"><span>Not just a stream. A shared moment.</span><span>streamspace<span className="brand-period">.</span></span></footer>
    </main>
  </div>;
}
