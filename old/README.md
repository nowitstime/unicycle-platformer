# Unicycle platformer prototype

Play: https://nowitstime.github.io/unicycle-platformer/ (open in Chrome on a phone and allow motion)

Plain JavaScript modules + Three.js 0.180 from a CDN. No build step.
- `js/tuning.js` every feel number. `js/level.js` the course (pen: road, turn, gap, rock, pad, star). `js/sim.js` rules and physics at 240 steps/s, no graphics.
- `js/input.js` control schemes (add new ones to SCHEMES). `js/world.js` meshes and colours. `js/audio.js` sounds. `js/main.js` loop, camera, menus.
- `js/clock.js` decides when frames are drawn. Chrome on Android runs a page's main thread at 60 even on a 120 Hz screen, so a worker does the ticking and the canvas is handed over (OffscreenCanvas). Never draw from the page's own requestAnimationFrame: those frames are held to 60. Add `?clock=page` to the address to compare with the old way. The counter in the corner names what holds the frame rate back.
- `npm test` rides the course with a scripted rider. Run it after changing the course or tuning.
- Every push to `main` publishes the site through `.github/workflows/pages.yml`. `tools/build-site.mjs` prepares the files; run `node tools/build-site.mjs` to try it locally.
- `js/openforest.js` the exploration level: map lists at the top (path, hills, water, flats), stars and jumps in buildOpenForest(), and its own rules (OpenSim: flags in any order, respawn near the fall). `LEVELS` in `js/main.js` lists the levels.
- `node test/open.mjs [star name]` rides to every star in the open forest. Run it after changing tuning or the map.
- `js/bigtree.js` Big tree valley, the second exploration level, built for speed. Map lists at the top use [angle, distance from the tree, height]. `node test/bigtree.mjs [star name]` rides to every star.
- `js/canyon.js` Echo canyon, the third level. A pale slab always means "bounce here" and is used for nothing else, and each move has a place only it is good for. Every flag is a run-up with its own speed: falling or tapping Retry goes back there (`retry()` in CanyonSim). The map lists are at the top. `node test/canyon.mjs [star name] [trace]` rides every line, and also checks that the wrong move misses, that nobody gets up the mesa's sides, and that Retry returns to the line just missed.

## Two toys (`new/`)
Play: https://nowitstime.github.io/unicycle-platformer/new/. A fresh start on what is fun: no levels, one core idea each, compared by feel. The first game is untouched; `new/` only borrows its clock, tilt input, sounds and rider from `js/`.
- `new/js/sim.js` the riding rules of both. Carve: leaning winds you up, swinging to the other side releases it as speed, a tap spends it on height, and a lean held too long (or too slow) throws you. Dunes: hold to be heavy, let go to be light, land on downslopes. Tilting forward does nothing.
- `new/js/land.js` the endless land as a height function, plus trees, rocks and coins. `new/js/view.js` draws it. `new/js/tuning.js` every feel number.
- `node new/test/ride.mjs` checks with scripted riders that skill beats laziness. It can't tell whether it is fun.
