import React from 'react';
import Artwork from '../components/Artwork';

export default function Room(){return <>

<div className="eyebrow">STREAMSPACE LIVE <span id="roomstate" role="status">Connecting</span></div><h1><span id="roomTitle">Live room</span><span className="accent">.</span></h1><p className="lead">Watch the stream, ask questions, and join live polls.</p>
<div className="layout">
<section className="stage" aria-label="Live video"><div id="player"><div className="room-art" aria-hidden="true"><Artwork variant="code"/></div><div id="waiting"><strong>The stream hasn’t started.</strong><br />You can stay here and use live chat.</div></div>
<footer><button type="button" className="secondary" id="copyRoom">Copy viewer link</button><a id="yt" target="_blank" rel="noopener" hidden>Open on YouTube ↗</a><span id="viewers">0 connected tabs</span></footer>
<div id="studio" hidden><h2>Presenter studio</h2><p>Use desktop Chrome or Edge. Select the tab or window you want to share, not a tab playing this stream.</p>
<label>Host passphrase<input id="host" type="password" autoComplete="off" /></label>
<div className="row"><button type="button" id="checkYoutube" className="secondary">Check YouTube connection</button><button type="button" id="connectYoutube">Connect YouTube</button><button type="button" id="disconnectYoutube" className="secondary" hidden>Disconnect</button></div>
<p id="youtubeStatus" role="status">Connect your YouTube channel once for this server session.</p>
<div id="oauthLink" hidden><a id="authLink" target="_blank" rel="noopener">Continue to Google ↗</a><p>Come back to this tab and click <strong>Check YouTube connection</strong> after consent.</p></div>
<form id="broadcast"><label>Broadcast mode<select id="mode"><option value="auto">Create an unlisted YouTube event</option><option value="manual">Use an existing event / local rehearsal</option></select></label>
<label>Event title<input id="eventTitle" maxLength="100" placeholder="e.g. Git Ke Daku · Git &amp; GitHub Workshop" /></label><div id="autoFields"><label>Description<textarea id="eventDescription" maxLength="1000" rows="2"></textarea></label>
<label>YouTube audience setting<select id="kids"><option value="">Choose an audience setting</option><option value="no">No, it’s not made for kids</option><option value="yes">Yes, it’s made for kids</option></select></label>
<button type="button" className="secondary" id="clearYoutube">Clear prepared event from this site</button></div>
<label id="manualFields" hidden>YouTube video ID or link<input id="video" placeholder="11-character video ID (blank for local rehearsal)" /></label>
<label className="check"><input id="cam" type="checkbox" defaultChecked /> Camera overlay</label><label className="check"><input id="shareaudio" type="checkbox" /> Request shared-tab audio (optional)</label>
<div className="row"><button id="start">Start stream</button><button type="button" id="confirm" disabled>Mark live after Studio confirms</button><button type="button" className="secondary" id="stop" disabled>Stop capture</button></div></form>
<p id="studioStatus" role="status"></p><button type="button" id="recheckEnd" className="secondary" hidden>Check whether YouTube ended</button><canvas id="preview" width="960" height="540" hidden aria-label="Your stream preview"></canvas>
<details><summary>Moderate chat, pin a message or run a poll</summary><button type="button" id="toggleChat" className="secondary">Pause chat</button><form id="pin"><label>Pinned message<input maxLength="280" id="pinText" placeholder="Leave blank to clear" /></label><button>Save pin</button></form>
<form id="makePoll"><label>Poll question<input maxLength="140" id="pollQuestion" required /></label><label>Answers (one per line, 2–4)<textarea id="pollOptions" rows="3" required></textarea></label><div className="row"><button>Open poll</button><button type="button" id="closePoll" className="secondary">Close poll</button></div></form></details></div></section>
<aside className="chat"><h2>Live chat</h2><p id="pinCard" hidden></p><div id="pollCard" hidden></div><ul id="messages" aria-label="Recent messages"></ul><form id="chat"><label htmlFor="name">Display name</label><input id="name" required maxLength="28" autoComplete="nickname" /><label htmlFor="chatText">Message</label><div className="row"><input id="chatText" required maxLength="280" /><button>Send</button></div></form><p id="messageStatus" role="status"></p></aside>
</div>
</>;}
