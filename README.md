# Hedgerow

A cozy card-drafting game for 2–4 players. The TV is the board and phones are the controllers. Over three seasons, everyone grows a 3×4 garden one card at a time. Picks are secret, and they're all revealed on the TV at once.

Live: **https://jgam33.github.io/hedgerow/host.html** (open on the TV)

## How to play

- **3 seasons** (Spring, Summer, Autumn), **4 picks** each. That fills all 12 plots.
- At the start of each season, everyone is dealt 5 cards.
- Each pick, choose 1 card and an empty plot on your phone, then **Lock In**. You can change your pick freely until you lock it. There are no timers.
- When everyone has locked in, the TV reveals all picks at once. Then hands **pass left**. The last card of each season is discarded.
- Each season shows one **Season Goal** on the TV, picked at random from 8. The best garden wins a ribbon: first prize, plus second prize with 3 or more players.
- Highest total at the **Harvest Festival** wins. **Rematch** keeps the same players.

| Card | Rule |
|---|---|
| Flowers (Rose, Buttercup, Bluebell, Lavender) | Sets of different flowers score 1 / 3 / 6 / 10 |
| Beehive | +2 per flower next to it |
| Veggie Patch | Veggies in a straight line (row or column) score 1 / 3 / 6 / 10 by length |
| Birdbath | +3 if it's the only birdbath in its row |
| Hedgehog | +4 on an edge plot with no beehive next to it |
| Mushroom Ring | Copies the best card next to it (not flowers, veggies or other mushrooms) |
| Strawberry / Sunflower / Pumpkin | +5 if planted in Spring / Summer / Autumn, +1 otherwise |
| Lantern | +1 per card next to it |

"Next to" means up, down, left or right. Your phone shows what each empty plot would score for the card you've selected.

## Files

| File | What it is |
|---|---|
| `host.html` / `host.js` / `host.css` | TV. Owns the room and the game (authoritative). |
| `play.html` / `play.js` / `play.css` | Phone controller. Sends intents only: pick, undo, lock, host commands. |
| `rules.js` | All game rules, scoring, goals, game flow and bots. Shared by the TV, phones, tests and simulator. |
| `art.js` | Storybook card illustrations as inline SVG symbols, in layers so parts can move. |
| `scene.js` | The illustrated garden behind the boards (sky, hills, cottage, fence, hedge, foreground flowers) and the day cycle. |
| `ambient.js` / `ambient.css` | Garden life: critters, drifting particles, sky and grass, card idle animations, season sweeps, festival dressing, and the Auto/Full/Lite quality tier. |
| `sound.js` | Soft Web Audio sound effects and the TV's ambient loop, with mute. |
| `common.js` / `common.css` | Shared settings and styling. |
| `dev.html` | Dev mode: the TV and 2 phones on one page. |
| `tools/art.html` | Dev gallery of every card; click one to play its idle animation. |
| `tests/rules.test.js` | Scoring and rules unit tests. |
| `tools/sim.js` | Headless bot playtest and balance report. |

There's no build step. PeerJS, `qrcode-generator` and the fonts load from CDNs.

## Controls

- **TV remote:** OK presses the focused button: Start, Next, Skip, Next season, Harvest Festival or Rematch. D-pad left and right move between buttons. ♪ toggles sound.
- **Host phone:** the first person to join is the host. Their phone also gets Start, Next/Skip, Next season and Rematch, so the remote is optional.
- **Effects (✦ button on the TV):** cycles Auto → Full → Lite. Auto starts in Full and watches the frame rate. If it stays under 28 fps, Auto drops to Lite (roughly the Phase 3 level of life: fewer critters, no bird, rabbit or butterfly pairs, no parallax or sun dapples, smaller festival). For testing, `host.html?fx=lite` or `?fx=full` forces a tier.
- **Sound:** the TV plays a quiet ambient loop after the first button press. Phones play small effects. Each device has its own mute button.

## How the animation stays light on Fire TV

- Only `transform` and `opacity` ever animate. There are no animated filters, shadows or layout changes.
- Critters move with one shared animation loop. Wings, particles, grass and clouds are small CSS loops.
- Critters fly behind the boards on paths through the margins, so they never cover text or scores.
- Static scenery is a single drawing; only the foreground frame drifts. Wings flap on their own tiny layers so critters never repaint.
- A scheduler wakes only a few cards at a time; festival fireworks and confetti are created only when they fire.
- Ambient life pauses during reveals, season tallies and the festival count-up.

## Reliability

- **TV refresh:** the game is saved in the TV browser's storage after every change. Refreshing the TV, or closing and reopening it within 12 hours, resumes the same game with the same room code.
- **Fresh room:** open `host.html?new=1`.
- **Phone refresh or drop:** the phone rejoins by name and gets back its hand, garden and pending pick.
- **Missing player:** if a player disconnects during picks, the game waits for them. It never auto-plays for them. The TV shows who's missing and the room code to rejoin with.
- **Late arrivals:** new names can't join mid-game. Existing players can rejoin with their name.

## Testing

Serve the folder locally. WebRTC needs `localhost` or HTTPS.

```powershell
npx --yes http-server -p 8080 -c-1
```

- **Dev mode:** http://localhost:8080/dev.html shows the TV plus two phones (Fern and Bramble). The TV lobby in dev mode has **+ Random bot** and **+ Greedy bot** buttons. "TV + 2 bots + 1 phone" sets that up for you.
- **Unit tests:** 114 tests cover every card rule, all 8 goals, ties and the game flow.
  ```powershell
  node tests/rules.test.js
  ```
- **Balance simulator:** plays 900 headless bot games and prints average scores per strategy, win rates, points per card type, and each strategy against three greedy bots. `--deck '{"veggie":12}'` tries other deck mixes.
  ```powershell
  node tools/sim.js 300
  ```

### Balance (latest run, `tools/last-balance-run.txt`)

The deck has 60 cards: 16 flowers (4 of each colour), 11 Veggie Patches, 5 each of Beehive, Birdbath, Hedgehog and Lantern, 4 Mushroom Rings, and 3 each of Strawberry, Sunflower and Pumpkin. Across 900 bot games there were no errors or stalls. Against three greedy bots, each focused strategy wins 10–32% (a fair share is 25%) and ends within about 3 points of the table average. No strategy beats balanced play by more than about 1 point.

## Deploy to GitHub Pages

The site is already live from `main` / root of `jgam33/hedgerow`. To redeploy, push to `main`; GitHub Pages rebuilds in about a minute.

## Open and bookmark on Fire TV

1. Install **Amazon Silk Browser** from the Fire TV app store if you don't have it.
2. Open Silk and go to `jgam33.github.io/hedgerow/host.html`. The Fire TV phone app's keyboard makes typing much easier.
3. Press the remote's **Menu** (☰) button and choose **Add Bookmark**. Next time, open Silk, then Bookmarks, then Hedgerow.
4. If your Silk version has **Full Screen** in its menu, turn it on. The layout fits Silk's ~960×540 viewport with a TV-safe margin.

## Troubleshooting

- **"Room not found" on a phone:** the TV page isn't open yet. The phone keeps retrying by itself.
- **Stuck on "Connecting…":** put the TV and phones on the same normal home Wi-Fi. Guest networks often block device-to-device traffic.
- **Want to start over:** open `host.html?new=1` on the TV.
