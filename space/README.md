# Pocket Space Program

A free, **zero-ads, zero-microtransactions** 2D pixel-art space agency management game built as a static Web App & installable mobile PWA.

## Highlights
- **No wait-walls, no ads, no premium currency**: control pacing yourself with **Pause, 1x, 5x, and 20x Time Warp** (plus safe gentle offline idle catch-up that pauses automatically if an outpost runs low on life support).
- **2D Pixel-Art Surface & Orbital Map**: animated facilities, rockets lifting off and landing with exhaust particles, walking astronauts, driving rovers, orbiting satellites, and a Solar System flight-transfer map.
- **Real Delta-V & Payload Planning**: Tsiolkovsky rocket equation with Auto-Fill propellant helper, reusable booster landings & refurbishment, and one-way vs round-trip indicators.
- **Outposts & Local ISRU**: establish colonies on **Moon, Phobos, Mars, Venus, and Ceres**. Mine ores, smelt alloys, build habitats & solar/fission power, and turn Water Ice into local rocket propellant (Sabatier Plant) and Life Support (Hydroponics).
- **Tech Tree, Crew, Expeditions & Automated Routes**: 16 tech nodes across 4 branches, recruitable astronauts with roles (`Pilot`, `Engineer`, `Scientist`, `Miner`), orbital surface scans + rover expeditions, milestone & commercial contracts, and automated supply/export routes.

## Run Locally
Because the app uses standard ES modules, serve it over HTTP rather than opening `index.html` directly via `file://`:

```powershell
py -m http.server 8123 --directory "d:\General\pocket-space-program"
```

Then open `http://localhost:8123/` in your browser (or your PC's LAN IP on your phone on the same Wi-Fi).

## Deploy to Your Website
Every link in this project is **relative (`./...`)**, so you can upload the entire `pocket-space-program` folder to **any** web host or subpath (e.g., `https://yoursite.com/space-program/`), GitHub Pages, Netlify, or Cloudflare Pages with zero build step.

On mobile (iOS Safari or Android Chrome), tap **Share → Add to Home Screen** (or **Install App**) to play full-screen like a native app.

## Automated Verification Suite
Open `http://localhost:8123/tests/verify.html` to run the end-to-end simulation & physics test suite directly in the browser.
