# Hedgerow — Phase 1 networking proof-of-concept

The TV is the board and phones are the controllers. This phase only checks that the networking works on Fire TV. There is no game logic yet.

| File | Runs on | What it does |
|---|---|---|
| `host.html` | TV (Silk on Fire TV) | Opens a PeerJS room and shows a 4-letter code, a QR code and the players in the lobby. Names bounce when players wave. |
| `play.html` | Phone | Lets a player join by QR or code and enter a name. Has a big **Wave** button and a connection status line. |
| `dev.html` | Desktop | Puts the TV and 2 phones on one page so you can test everything at once. |
| `common.js` / `common.css` | both | Shared settings and styling. |

There's no build step. Everything is plain HTML/CSS/JS. PeerJS, `qrcode-generator` and the Fredoka font load from CDNs.

## How it works

- The TV registers as peer `hedgerow-poc-v1-<CODE>` on the free public PeerJS signaling server. Phones connect straight to it over a WebRTC data channel, so taps don't go through any server.
- **Rejoin by name:** if a phone refreshes, it reconnects using the same name and gets its old seat back. Names are not case-sensitive. The phone keeps its name in `sessionStorage`, so after a refresh it rejoins on its own. If the tab is closed, typing the same name again also gets the seat back.
- **Heartbeat:** each phone pings every 2 s. If the TV hears nothing for about 6.5 s, it greys that player out as "Reconnecting…" but keeps their seat. Phones also reconnect on their own when the TV stops answering or when the phone wakes up.
- **2–4 players:** a 5th player gets "room full". The exception is when someone has gone quiet: then the newcomer takes the seat of the player who has been gone longest.
- **TV refresh:** the TV reuses its room code, so phones reconnect without scanning again.
- **Latency check:** the phone shows its live round-trip time ("Connected · 45 ms round trip") and how many waves the TV has received.

## Test locally (dev mode)

WebRTC needs `http://localhost` or HTTPS. Opening the file directly (`file://`) won't work, so serve the folder:

```powershell
npx --yes http-server -p 8080 -c-1
```

Then open **http://localhost:8080/dev.html**. You get a TV pane and two phone panes (Fern and Bramble) in the same room. Click **Wave** in a phone pane and watch the name bounce on the TV. Refresh a phone pane to test rejoining.

To use real tabs instead, click **Open as separate tabs instead**. You may need to allow pop-ups for localhost. You can also open these yourself:

- `http://localhost:8080/host.html?room=TEST`
- `http://localhost:8080/play.html?room=TEST&name=Fern`
- `http://localhost:8080/play.html?room=TEST&name=Bramble`

To test real phones against your laptop on the same Wi-Fi, you need HTTPS. The easiest way is to deploy to GitHub Pages (below).

## Deploy to GitHub Pages

1. Create a new **public** repository on GitHub, for example `hedgerow`.
2. Push these files to the root of the `main` branch:
   ```powershell
   git init
   ```
   ```powershell
   git add .
   ```
   ```powershell
   git commit -m "Hedgerow phase 1 networking PoC"
   ```
   ```powershell
   git branch -M main
   ```
   ```powershell
   git remote add origin https://github.com/<you>/hedgerow.git
   ```
   ```powershell
   git push -u origin main
   ```
3. On GitHub, go to **Settings → Pages**. Under **Build and deployment**, choose **Source: Deploy from a branch**, **Branch: `main`**, folder **`/ (root)`**, then click **Save**.
4. Wait about a minute. The site goes live at `https://<you>.github.io/hedgerow/`. The pages are:
   - TV: `https://<you>.github.io/hedgerow/host.html`
   - Phones: they scan the QR code, which points to `…/play.html?room=CODE`
   - Dev: `https://<you>.github.io/hedgerow/dev.html`

GitHub Pages serves over HTTPS, which phones need for WebRTC.

## Open and bookmark on Fire TV

1. On the Fire TV home screen, open **Find → Search** and install **Amazon Silk Browser** if you don't have it.
2. Open Silk and select the address bar. Type the host URL with the on-screen keyboard:
   `<you>.github.io/hedgerow/host.html`
   Tip: install the **Fire TV app** on your phone and use its keyboard to type, which is much faster.
3. Once the page loads, press the remote's **Menu** button (☰) and choose **Add Bookmark**. You can also use the bookmark/star option in Silk's menu. Next time, open Silk, then **Bookmarks**, then **Hedgerow**.
4. Some Silk versions let you pin a bookmark to the Fire TV home screen. Look for **Add to Home** in the bookmark's options.
5. For full screen, open Silk's menu and turn on **Full Screen** if your version has it. The layout fits Silk's ~960×540 viewport with a 5% TV-safe margin.
6. The **Start** button gets focus automatically. Press the remote's center/OK button to start. It only works once 2 or more phones are connected. Until then it gives a little shake.

## Done-when check

1. Open `host.html` on the Fire TV.
2. Scan the QR code with two phones, enter a name on each and tap **Join**. Both names should appear on the TV.
3. Tap **Wave** on each phone. That player's name should bounce on the TV within about 1 second. On Wi-Fi it's usually well under 200 ms. The round-trip time on each phone is a rough measure.
4. Refresh one phone. It should rejoin the same seat without asking for its name again.

## Troubleshooting

- **"Room not found" on the phone:** the TV page isn't open, or it's still claiming its code. The phone keeps retrying by itself.
- **Phones connect, but taps never arrive / it gets stuck on "Connecting…":** some networks block direct peer-to-peer traffic, such as guest Wi-Fi with client isolation or strict corporate networks. Put the TV and phones on the same normal home network. PeerJS's default setup includes a public TURN relay as a fallback, but that relay is best-effort.
- **The public PeerJS server is down or slow:** you can self-host `peerjs-server` later and pass `{ host, port, path }` to `new Peer(...)` in both pages.
