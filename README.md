# Live Streaming Web Platform · Streamspace
A reusable single-room streaming platform. The React/Vite frontend, Streamspace identity, and artwork come from the original project. The presenter’s browser captures a screen, window, or tab, adds an optional webcam inset and mixes microphone and optional tab audio. The Node/FFmpeg backend sends one feed to YouTube; viewers use the embedded player and the site’s own chat, pins, and polls.

Based on [Rajanya-dey/Live-Streaming-Web-Platform](https://github.com/Rajanya-dey/Live-Streaming-Web-Platform) main (abd30fd). The original frontend prototype is retained in the source, not shown as fake live channels. This is a source handoff for an integration branch; it has not been pushed, deployed, or connected to a YouTube channel. Git Ke Daku is an example editable event title, not a separate platform.

## Try it locally without YouTube
Install Node.js 24 and FFmpeg, and confirm `node -v` and `ffmpeg -version`. In PowerShell, from the extracted folder:

```powershell
npm ci
npm --prefix live-streaming-frontend ci
npm run build
$env:HOST_TOKEN = node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
$env:LOCAL_DRY_RUN = '1'
$env:APP_ORIGIN = 'http://localhost:3000'
$env:HOST_TOKEN
npm start
```

Open [Presenter Studio](http://localhost:3000/?studio=1) in desktop Chrome or Edge. Sign in as presenter using the generated local passphrase, then click **Start stream**. Leave the video ID blank in local rehearsal mode. Select a demo window and allow mic/camera. Open a second browser tab at [the viewer page](http://localhost:3000/) for chat, pins, polls, pause and message removal. Preview and encode run locally; the dry run does not send media to YouTube. For macOS/Linux, export the same variables with `export`, then run `npm start`.

## When you are ready to deploy
1. In [Google Cloud Console](https://console.cloud.google.com/), enable **YouTube Data API v3**. Configure the OAuth consent screen. If the app is **External / Testing**, add the Google account that manages the workshop channel as a test user. Create an OAuth client of type **Web application**. That channel must already have YouTube live streaming enabled. First-time activation can take up to 24 hours. Wider use may require Google OAuth verification.
2. Copy the archive contents onto a new branch of the existing repository; open a PR for review. The Dockerfile is at the repository root. Create a [Render Web Service](https://dashboard.render.com/) using **Docker**, with the root directory left blank (repository root). Set the health check path to `/health`. Use Render's assigned HTTPS URL as your base URL; set `APP_ORIGIN` only if you need to override it, such as for a custom domain. No trailing slash.
3. Register the exact URL `https://<your-service>.onrender.com/youtube/callback` as an **Authorized redirect URI** on the Google OAuth client. In **Render → Environment**, set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `HOST_TOKEN` (generate a long random passphrase, minimum 24 characters). Optionally set `YOUTUBE_CHANNEL_ID` to restrict sign-in to the intended channel. Do not set `LOCAL_DRY_RUN` on Render. Do not put secrets in source control, chat or the viewer URL.
4. At `/?studio=1`, sign in using your existing host passphrase, click **Connect YouTube**, then **Continue to Google**. Authorize the channel in the new tab. Return and click **Check YouTube connection**. Confirm the channel name/ID. If the instance restarts, you’ll reconnect: OAuth tokens and current workshop state are intentionally kept in process memory.
5. Choose **Create an unlisted YouTube event**. Enter a title and set the YouTube audience option. Click **Start stream**, choose the share target, and grant microphone/camera. The app creates and binds the unlisted event, then sends the feed. It shows **Live** only after YouTube reports that state. You do not manually paste a stream key or event URL in this mode. Make sure you have consent to capture/record any other participant before sharing.
6. Open the main viewer URL on a second device. Start playback, verify the shared screen is legible, the camera inset is visible, and speech is in sync. Send a chat message, try a pin, vote and pause chat. At the end, stop capture; confirm the broadcast ends in YouTube and plays back as a recording. If the end status is unclear, use the site’s **Check whether YouTube ended** control and verify in Studio.
7. Use the optional manual fallback if automatic mode is unavailable: create an **Unlisted** broadcast in [YouTube Studio](https://studio.youtube.com/), set `YOUTUBE_STREAM_KEY` as a server secret, select **Use an existing event**, and paste the **watch link** into the site. Use YouTube Studio to confirm/go live and end the broadcast, and the pilot’s manual **Mark live** button for the room.

## Scope and checks
- `npm test` checks OAuth state and channel selection with mocked Google responses, unlisted creation, binding, retry without duplicate event creation after a failed bind, token refresh and end state. A live local smoke test exercises 60 concurrent event connections, chat, pins, polls, and FFmpeg processing of a test stream.
- This is a single reusable streaming room, not a multi-tenant service. The room caps open event connections at **80 audience tabs**, plus up to two signed-in presenter connections (only one can broadcast at a time). A guest is a browser session, not a verified attendee. Unlisted means the link is shareable, not private.
- Chat/polls/pins are not an archive. An instance restart loses that state and its YouTube connection, but doesn’t delete the YouTube recording. Clear prepared event just clears the app’s reference, not the YouTube event.
- Render Free is a rehearsal option, not a capacity guarantee. It has cold starts; encoding and one outgoing media feed still consume CPU/bandwidth. Use a test event, switch to Meet if the rehearsal fails, and don’t assume the local load test proves Render can handle a full event.
- For best results keep the presenter tab foregrounded, use headphones, and share a demo window rather than the viewer or Meet tab to avoid feedback. Shared-tab audio is optional and depends on the browser and what you share. Microphone is separate.

References: [Google web OAuth](https://developers.google.com/identity/protocols/oauth2/web-server), [YouTube broadcast lifecycle](https://developers.google.com/youtube/data/live/life-of-a-broadcast), [Render free limits](https://render.com/docs/free).

## v3
- Use the existing Render environment variables and Google OAuth callback. `HOST_TOKEN` is now entered on the presenter login screen and exchanged for a short-lived, server-side session. Guests do not see studio controls in navigation and cannot access host APIs. This is a shared presenter passphrase, not a Google account login for the audience.
- Explore stays at `/`; the player’s expand button opens `/watch`. The dedicated watch page also has a native fullscreen button. Audience limit counts 80 concurrent guest tabs connected to room updates, not individual users and not a Render capacity guarantee.
- `/past` shows completed, still-unlisted, embeddable YouTube recordings explicitly selected with **List this unlisted replay in Past streams** when starting in automatic mode. Anyone with access to the site can open those replays. Older or manual streams are not imported automatically. To remove a listed replay, remove the `Listed in Streamspace Past Streams.` line from its description or make the video private in YouTube Studio. The list refreshes from the connected channel; after a Render restart the presenter must reconnect YouTube. Local rehearsal does not publish replays.

## v4 · Co-presenting and stream quality

**Update from v3:** Extract the v4 patch over the repository root, commit the changed/new files, and deploy the existing Render service **between streams**. Keep all existing Render variables and the same Google callback. No new OAuth setup is required.

1. In **Creator Studio → Co-presenter**, select **Add co-presenter**, copy the private invite, and send it to the person who should join. A link is single-use and expires in 15 minutes. Only one co-presenter is supported. Creating another invite removes the current person.
2. They open the link in desktop Chrome/Edge and select **Join with microphone**. The host can mute/remove them. With local capture running, the host’s mic goes back to the co-presenter so they can talk without listening to the delayed stream. Both should wear headphones and mute the public player.
3. The co-presenter selects **Share screen**. The host previews it and checks **Put co-presenter’s shared screen on air** when ready. The host can switch back without stopping the stream. The co-presenter’s microphone is included unless muted; their screen/system sound is not shared. The host retains the YouTube connection, stream controls, poll and moderation permissions. The co-presenter cannot access them using an invite.
4. The browser-to-browser call uses WebRTC. If a rehearsal between two different networks cannot connect, configure TURN before the workshop with optional Render variables **CO_TURN_URL**, **CO_TURN_USERNAME**, and **CO_TURN_CREDENTIAL** from your TURN provider. Use a TURN credential scoped to this service; only authenticated hosts and users with a valid invite receive ICE credentials. Prefer expiring credentials when operating a long-running deployment. No real-workshop fallback is enabled automatically.

**Quality:** Economy (540p/24 at 1.2 Mbps), HD (720p/30 at 4 Mbps), or Full HD (1080p/30 at 10 Mbps video target). Select before starting. The selected profile changes both browser capture and FFmpeg output timing/bitrate. Full HD needs a good upload and encoder; 10 Mbps is roughly 4.5 GB per hour before overhead on the outgoing Render relay. Render Free may not keep up. Rehearse with the two presenters, and stick to Economy or HD if stable. This does not promise that YouTube will show every viewer 1080p.

**Delay:** New automatic YouTube events default to **Ultra low**. Choose Low if viewers buffer, or set latency in YouTube Studio when using an event you already created. YouTube playback still has an unavoidable delay. Streamspace sends site chat independently of video, as soon as the server accepts the message. We removed the site’s YouTube button; YouTube controls within the embedded player may still show its own branding/links.

**After ending:** Explore clears the player, old comments, pins, and polls and returns to its waiting state immediately. Opted-in recordings are still available under Past streams. The existing 80 audience-tab limit is unchanged; the call does not consume audience connections.

[YouTube live latency](https://support.google.com/youtube/answer/7444635) · [YouTube bitrate settings](https://support.google.com/youtube/answer/2853702) · [WebRTC TURN](https://webrtc.org/getting-started/turn-server) · [Render outbound bandwidth](https://render.com/docs/outbound-bandwidth)
