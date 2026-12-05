# TIDEBORNE ATLAS — Ride the Comet Currents

[![make.fun competition](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/muhammadaldy198/tideborne-atlas-1410/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/muhammadaldy198/tideborne-atlas-1410/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

Comet tails are living currents, and your survey ship sails them. **TIDEBORNE ATLAS** is a complete, original space exploration game: ride, cross, or fight luminous tide-ribbons through **36 worlds, 144 landing sites, 72 discoveries, 12 comet storms, 8 harbors and 24 shipwright refits** — recover **12 tide charts** and light **8 harbor lamps** within **60 days**.

![Cover — riding a comet current past ringed Vesperine](screenshots/01-cover.png)
![Star atlas — forecasting a route down fair tides](screenshots/02-atlas.png)
![Rover survey — glass gardens and tide ruins](screenshots/03-surface.png)
![Harbor — refits, contracts and the discovery codex](screenshots/04-harbor.png)

## The core decision

Every route is a choice about the tide:

- **Ride** a comet current with its chevrons — free speed, thrifty fuel, leagues logged toward contracts.
- **Cross** it fast and the shear tears your hull; cross slow, or brake first.
- **Fight** it and every league costs double fuel.

The star atlas forecasts each route before you commit: distance, fuel, days, how much of the line runs with a fair tide, and whether a storm sits on it. Scanning reveals sites, hazards, tide charts and shortcut currents. Gravity wells bend your drift around huge banded planets; storms shove and scour.

## Play

Open `game/index.html` in a desktop browser — static files, fully offline, no network requests. Or serve the folder with any static HTTP server.

- **WASD / arrows** thrust (drift is real) · **hold mouse** to steer · **Space** brake · **wheel** zoom
- **Q** scan · **E** land / dock / survey · **Tab** star atlas (click a world to forecast) · **G** autopilot
- On the surface: **A/D** drive the rover, **W** hop, **E** survey each labelled site
- **P** pause · **H** help · **M** sound · **F5/F9** save/load

Resources are fuel, days, hull, crew morale and salvage. Harbors trade salvage for fuel, repairs, lamp-lighting and 24 refits across eight lines (comet sails, tanks, engines, hull, scanner, rover, crew, chart room) — every refit changes a real number in the simulation. A contract board pays for scans, charts, current-riding and far reaches. Sound is fully synthesized: a harbor-hymn pad, scan pings, discovery chimes and docking bells.

## Layout

- `game/index.html` + `game/style.css` — the engraved-atlas HUD (ink navy, ivory, copper, luminous teal)
- `game/src/catalog.js` — 36 worlds, 144 sites, 72 discoveries, 12 storms, 24 refits, contracts
- `game/src/currents.js` — comet-current geometry, ride/cross/fight, route forecasts
- `game/src/state.js` — voyage resources, log, refit modifiers, win/lose, save/load
- `game/src/render-space.js` — planets, current ribbons, storms, ship, atlas, harbor
- `game/src/render-surface.js` — rover terrain, survey sites, landing beacon
- `game/src/panels.js` — resource chips, objective, forecast/refit/codex cards, discovery log
- `game/src/audio.js` — synthesized WebAudio sound, no audio files
- `game/src/main.js` — flight physics, actions, input, game loop
- `main.ts` — copies `game/` and `screenshots/` to `MAKEFUN_OUTPUT_DIR` (or `/output`) and writes `dossier.json` via `buildDossier` from `vendor/makefun-game.ts`

## License

MIT — see [LICENSE](LICENSE).
