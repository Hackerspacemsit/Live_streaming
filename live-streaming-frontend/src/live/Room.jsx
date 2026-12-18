import React, {useState} from 'react';
import {AudioLines, BarChart3, Camera, Compass, Expand, Eye, MessageCircle, Play, Radio, Share2, X} from 'lucide-react';
import Artwork from '../components/Artwork';
import {presets} from './presets.mjs';

export default function Room({studio,watching,title,status,search,video}){
 const [tab,setTab]=useState('About the stream');
 const hasEvent=['live','sending','ending','test'].includes(status);
 const match=title.toLowerCase().includes(search.trim().toLowerCase());
 const browse=hasEvent&&match;
 return <>
 <div className="page-heading" hidden={watching}><div><span className="eyebrow"><span className="tiny-dot"/>{studio?'CREATOR STUDIO':'THE COMMUNITY IS LIVE'}</span><h1>{studio?'Set up your live stream':'Good ideas happen live.'}</h1><p>{studio?'Configure your broadcast, test your media, and connect with the community.':'Find your people. Learn something new. Be part of the moment.'}</p></div>{studio?<a className="follow-button" href="/">← Back to explore</a>:<span className="online-pill"><span className="tiny-dot"/>{status==='live'?'1 stream live':'No streams live'}</span>}</div>
 {watching&&<a className="follow-button watch-back" href="/">← Back to Explore</a>}
 <div id="studio" className="studio-board" hidden={!studio}>
  <div className="studio-settings">
<h2>Stream Details</h2><p>Use desktop Chrome or Edge. Select the tab or window you want to share, not a tab playing this stream.</p>

<div className="row"><button type="button" id="checkYoutube" className="secondary">Check YouTube connection</button><button type="button" id="connectYoutube">Connect YouTube</button><button type="button" id="disconnectYoutube" className="secondary" hidden>Disconnect</button></div>
<p id="youtubeStatus" role="status">Connect your YouTube channel once for this server session.</p>
<div id="oauthLink" hidden><a id="authLink" target="_blank" rel="noopener">Continue to Google ↗</a><p>Come back to this tab and click <strong>Check YouTube connection</strong> after consent.</p></div>
<form id="broadcast"><label>Broadcast mode<select id="mode"><option value="auto">Create an unlisted YouTube event</option><option value="manual">Use an existing event / local rehearsal</option></select></label>
<label>Event title<input id="eventTitle" maxLength="100" placeholder="e.g. Git Ke Daku · Git &amp; GitHub Workshop" /></label><div id="autoFields"><label>Description<textarea id="eventDescription" maxLength="1000" rows="2"></textarea></label>
<label>YouTube audience setting<select id="kids"><option value="">Choose an audience setting</option><option value="no">No, it’s not made for kids</option><option value="yes">Yes, it’s made for kids</option></select></label>
<label className="check"><input id="listReplay" type="checkbox" /> List this unlisted replay in Past streams after the workshop</label><button type="button" className="secondary" id="clearYoutube">Clear prepared event from this site</button></div>
<label id="manualFields" hidden>YouTube video ID or link<input id="video" placeholder="11-character video ID (blank for local rehearsal)" /></label>
<div className="stream-quality"><label>Stream quality<select id="quality">{Object.entries(presets).map(([key,p])=><option key={key} value={key}>{p.label}</option>)}</select></label><label id="latencyField">Video delay (new YouTube events)<select id="latency" defaultValue="ultraLow"><option value="ultraLow">Ultra low · interactive</option><option value="low">Low · balanced</option><option value="normal">Normal · most buffering</option></select></label></div>
<p className="quality-note" id="qualityNote">Economy is the safest starting point on Render Free.</p>
<label className="check"><input id="cam"  type="checkbox" defaultChecked /> Camera overlay</label><label className="check"><input id="shareaudio" type="checkbox" /> Request shared-tab audio (optional)</label>
<div className="row"><button id="start">Start stream</button><button type="button" id="confirm" disabled>Mark live after Studio confirms</button><button type="button" className="secondary" id="stop" disabled>Stop capture</button></div></form>
<p id="studioStatus" role="status"></p><button type="button" id="recheckEnd" className="secondary" hidden>Check whether YouTube ended</button>

  </div>
  <div className="studio-monitor"><div className="section-heading"><h2>Broadcast Monitor</h2><span id="monitorStatus">OFFLINE</span></div>
   <div className="monitor-frame"><div id="monitorWaiting"><Camera size={23}/><p>Waiting for camera preview</p></div><video id="localCamera" autoPlay muted playsInline hidden/><canvas id="preview" width="960" height="540" hidden aria-label="Your stream preview"/></div>
   <button type="button" className="secondary" id="previewCam"><Camera size={14}/> Preview camera</button>
   <details className="moderate-tools" id="coPanel">
    <summary>Co-presenter</summary>
    <p>Invite one person to speak and share their screen. Use headphones. Making a new link removes any current co-presenter.</p>
    <div className="row"><button type="button" id="coAdd">Add co-presenter</button><button type="button" id="coRemove" className="secondary" hidden>Remove co-presenter</button><button type="button" id="coListen" className="secondary" hidden>Enable call audio</button></div>
    <div className="row" id="coLinkRow" hidden><input id="coInviteLink" aria-label="Private co-presenter invite" readOnly/><button type="button" id="coCopy" className="secondary">Copy invite</button></div>
    <p id="coStatus" role="status">No co-presenter connected.</p>
    <video id="coScreen" className="co-video" autoPlay muted playsInline hidden/><audio id="coSpeaker" autoPlay/>
    <label className="check"><input type="checkbox" id="coShow"/> Put co-presenter’s shared screen on air</label>
    <label className="check"><input type="checkbox" id="coMute"/> Mute co-presenter’s microphone</label>
   </details>
   <details className="moderate-tools"><summary>Moderate chat, pin a message or run a poll</summary>
    <div className="row"><button type="button" id="toggleChat" className="secondary">Pause chat</button><button type="button" id="showPoll" className="secondary"><BarChart3 size={14}/> Create poll</button><button type="button" id="closePoll" className="secondary">Close live poll</button></div>
    <form id="pin"><label>Pinned message<input maxLength="280" id="pinText" placeholder="Leave blank to clear"/></label><button>Save pin</button></form>
   </details>
  </div>
 </div>
 <div className="section-heading featured-heading" id="spotlight" hidden={studio||watching}><h2><span className="accent-star">✦</span> In the spotlight</h2><span>GOOD COMPANY, GREAT IDEAS</span></div>
 <section className={'watch-layout'+(studio?' studio-chat':'')} aria-label="Featured stream and chat">
  <div className="stream-main" hidden={studio}>
   <div className="video-preview live-preview" id="stage">
    <div id="player" hidden></div>
    <div id="waiting"><Artwork/><div className="video-overlay"><span className="preview-kicker">PULL UP A CHAIR</span><h2 id="waitingTitle">The stream hasn’t started yet.</h2><a href="#live-chat" className="watch-button"><Play size={15} fill="currentColor"/> Join the chat</a><span className="preview-caption">Live video will appear here when the presenter starts.</span></div></div>
    <div className="video-top"><span className="live-badge"><i/><span id="roomstate" role="status">Connecting</span></span>{watching?<button type="button" id="expandStage" className="stage-expand" aria-label="Fullscreen video"><Expand size={16}/></button>:<a href="/watch" className="stage-expand" aria-label="Open full watch page" title="Open full watch page"><Expand size={16}/></a>}</div>
    <div className="video-bottom"><span><Eye size={14}/><span id="viewers">0 connected tabs</span></span><span><AudioLines size={14}/> Streamspace</span></div>
   </div>
   <div className="stream-info">
    <div className="stream-title-row"><span className="avatar avatar-amber">SS</span><div><h2 id="roomTitle">Live room</h2><p>Streamspace <span className="verified">✦</span><span className="info-dot">·</span> Workshop room</p></div></div>
    <div className="stream-actions"><button type="button" className="share-button" id="copyRoom" aria-label="Copy viewer link"><Share2 size={17}/></button></div>
   </div>
  </div>
  <aside className="chat-panel live-chat-panel" id="live-chat">
   <div className="chat-heading"><h3><MessageCircle size={16}/> Live chat</h3><span className="chat-state" id="chatState">Connecting</span></div>
   <div className="chat-messages"><p className="chat-welcome">✦ Welcome in! Be kind, stay curious, and enjoy the session.</p><p id="pinCard" hidden></p><div id="pollCard" hidden></div><ul id="messages" aria-label="Recent messages"></ul></div>
   <form className="chat-form" id="chat"><label htmlFor="name">Display name</label><input id="name" required maxLength="28" autoComplete="nickname" placeholder="Your name"/><label htmlFor="chatText">Message</label><div className="row"><input id="chatText" required maxLength="280" placeholder="Say something nice…"/><button type="submit" className="primary-button">Send</button></div><div className="chat-form-bottom"><div className="reaction-tray" aria-label="Send a reaction">{['❤️','👏','🔥','🎉'].map(em=> <button type="button" className="reaction-button" key={em} data-reaction={em} aria-label={'React '+em}>{em}</button>)}</div></div></form>
   <div id="reactionBurst" aria-hidden="true"></div><p id="messageStatus" className="chat-status" role="status"></p>
  </aside>
 </section>
 <section className="about-stream" hidden={studio}><div className="stream-tabs" role="tablist" aria-label="Stream details">{['About the stream','Community guidelines'].map(t=><button key={t} type="button" role="tab" aria-selected={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</div><div role="tabpanel"><p>{tab==='About the stream'?'A place for live workshops and conversations. Join the chat, vote in polls, and ask the presenter questions.':'Be kind and respectful. Stay on topic, welcome new people, and keep personal information private.'}</p></div></section>
 <section className="browse-section" id="browse" hidden={studio||watching}><div className="section-heading"><h2><Radio size={18}/> More moments to join</h2><span className="stream-total">{browse?'1 stream':'0 streams'}</span></div>
 {browse?<div className="stream-grid"><a className="stream-card" href="/watch"><div className="card-cover"><Artwork/><span className="live-badge">{status==='ended'?'REPLAY':status==='live'?'LIVE':'ROOM'}</span></div><div className="card-content"><span className="avatar avatar-amber">SS</span><div><h3>{title}</h3><p>Streamspace</p></div></div></a></div>:<div className="empty-state"><Compass size={25}/><h3>{search?'No streams match your search.':'No other streams right now.'}</h3><p>The live room will appear here when a session starts.</p></div>}</section>
 <dialog id="pollDialog" className="poll-dialog" aria-labelledby="pollHeading"><form id="makePoll"><div className="section-heading"><h2 id="pollHeading"><BarChart3 size={17}/> Create Quick Stream Poll</h2><button type="button" id="dismissPoll" className="icon-button" aria-label="Close dialog"><X size={16}/></button></div><label>Poll question<input id="pollQuestion" required maxLength="140" placeholder="Which topic should we cover next?"/></label><p className="field-label">OPTIONS (MINIMUM 2)</p><div id="pollOptions"><input aria-label="Option 1" placeholder="Option 1" required maxLength="60"/><input aria-label="Option 2" placeholder="Option 2" required maxLength="60"/></div><button type="button" className="secondary" id="addPollOption">+ Add option</button><p id="pollError" role="status"></p><div className="poll-actions"><button type="button" className="secondary" id="cancelPoll">Cancel</button><button type="submit" className="primary-button">Pin &amp; launch poll</button></div></form></dialog>
 </>;
}
