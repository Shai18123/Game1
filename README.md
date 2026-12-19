# Clearings

A woodland strategy game for 2–6 players, played in the browser with a 3D board. Online play uses room codes (peer-to-peer over public MQTT relays, no server needed).

## Play
Host the folder on any static host (e.g. GitHub Pages: Settings → Pages → deploy from `main`). Open the page, **Create room**, share the code or link.

**Test table:** on the start screen, tick factions and press *Open test table* to play every faction yourself with cheat tools (give cards, spawn pieces, score, items, jump turns).

Run locally: `python -m http.server 8765` in this folder, then open http://localhost:8765. Add `?p=2` to the address for a second player identity in the same browser.

## Layout
| Path | What |
|---|---|
| `js/data.js` | All names, cards, map and faction data |
| `js/rules.js` | Game rules (runs on the host) |
| `js/net.js` | Rooms and networking |
| `js/ui.js` | Screens and HUD |
| `js/board3d.js` | 3D forest board (three.js) |
| `blender/make_models.py` | Builds every model in Blender → `assets/models.glb` |

Rebuild models: `blender -b --factory-startup --python blender/make_models.py -- .`

When releasing a change, bump the `?v=` numbers (index.html, imports) and `NET_VERSION` in `js/data.js`.
