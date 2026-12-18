import React, { useEffect } from 'react';
import { AudioLines, Play, Radio } from 'lucide-react';
import Room from './live/Room';
import './live/room.css';

const studio = new URLSearchParams(location.search).has('studio');

export default function App() {
  useEffect(() => {
    import('./live/room-client.js').catch(() => {
      document.getElementById('messageStatus').textContent = 'Could not load the live controls. Try refreshing.';
    });
  }, []);
  return <div className="app-shell live-app">
    <header className="topbar">
      <a className="brand" href="/" aria-label="Streamspace home"><span className="brand-mark"><AudioLines size={23}/></span>stream<span>space</span><span className="brand-period">.</span></a>
      <nav className="top-nav" aria-label="Main navigation"><a href="/" className={!studio ? 'active' : ''}><Play size={15}/> Watch</a></nav>
      <div className="top-actions"><a className="primary-button" href="/?studio=1" aria-current={studio ? 'page' : undefined}><Radio size={16}/> Presenter studio</a></div>
    </header>
    <main className="live-content room-surface"><Room/></main>
  </div>;
}
