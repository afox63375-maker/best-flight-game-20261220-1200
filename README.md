[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/afox63375-maker/best-flight-game-20261220-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/afox63375-maker/best-flight-game-20261220-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

# LAGOON POST — Seaplane Mail Run of the Coral Atolls

Eight villages. One mail pouch. Six minutes before the tide turns.

**Lagoon Post** is a complete midday seaplane flight game in the browser.
You fly the red-and-white post plane over the Coral Atolls — twelve named
sand cays ringed by turquoise reef shallows, palm groves, stilt huts and
sailboats — threading eight glowing delivery rings in order, then bringing
her down gently on her floats in the buoyed Home Lagoon lane, heading west,
for a pilot grade from C to S.

![Lagoon Post chase view over the Coral Atolls at midday](screenshots/1-cover.jpg)

## The sortie

- **Flight model** — thrust, drag and gravity along the flight path,
  bank-to-turn with rudder, a real stall when you get slow and nose-high,
  boost and air brake, planing take-off from the water, hull damage from
  hard splashdowns, and beaching if you try to land on a sand cay.
- **Mission** — eight delivery gates in order (Turtle Gate to Reef Gate),
  each scored by how close to the centre you thread it, a village fuel
  top-up per delivery, a six-minute tide clock, and a final westbound
  splashdown inside the buoy lane to win.
- **Cockpit** — compass tape with target diamond, delivery ledger with
  gate pips, atoll minimap with route and aircraft arrow, and a lit
  instrument panel: airspeed, altitude, attitude ball, climb rate,
  heading, throttle, fuel and hull bars, plus STALL / FUEL LOW /
  ENGINE OUT / HULL warnings and an off-screen target arrow.
- **World** — software-3D heightfield lagoon rendered on canvas: deep
  ocean, turquoise shallows, coral reef aprons, sand, grass and scrub,
  hundreds of palms, huts, sailboats, lane buoys, drifting trade-wind
  clouds and a big chase-view seaplane with floats, spinning prop and
  nav lights. Title briefing over a live autopilot backdrop, pause, and
  win/loss debriefs with grade and sortie statistics.
- **Sound** — procedural WebAudio, no audio files: engine hum tracking
  the throttle, wind rush tracking airspeed, delivery chime, stall
  buzzer, splash thump and a harbour fanfare. M mutes.

## Controls

| Input | Action |
|---|---|
| W/S or ↑/↓ | pitch |
| A/D or ←/→ | bank to turn |
| Shift / Ctrl | throttle up / down |
| Space | boost |
| B | air brake |
| Q / E | rudder |
| Mouse drag | steer |
| Mouse wheel | throttle |
| P | pause |
| M | mute |
| R | restart |

## Running it

The game is static and offline: open `game/index.html` in a desktop
browser, or serve the folder. The entry program `main.ts` (Node standard
library only) copies `game/` and `screenshots/` to the output directory
(`MAKEFUN_OUTPUT_DIR` locally) and writes `dossier.json` with the vendored
make.fun library in `vendor/`.

## Source layout

- `game/src/atoll-world.js` — cays, heightfield, gates, lane, decorations
- `game/src/seaplane-flight.js` — flight model and mission rules (pure)
- `game/src/lagoon-renderer.js` — software-3D chase view and seaplane
- `game/src/cockpit-hud.js` — compass, ledger, minimap, instruments
- `game/src/mission-screens.js` — title, pause and debrief screens
- `game/src/pilot-input.js` — keyboard and mouse controls
- `game/src/engine-audio.js` — procedural WebAudio sound
- `game/src/main.js` — entrypoint wiring it all together

MIT licensed; see `LICENSE`.
