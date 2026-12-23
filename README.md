# Unicycle platformer prototype

Play: https://nowitstime.github.io/unicycle-platformer/ (open in Chrome on a phone and allow motion)

Plain JavaScript modules + Three.js 0.180 from a CDN. No build step.
- `js/tuning.js` every feel number. `js/level.js` the course (pen: road, turn, gap, rock, pad, star). `js/sim.js` rules and physics at 240 steps/s, no graphics.
- `js/input.js` control schemes (add new ones to SCHEMES). `js/world.js` meshes and colours. `js/audio.js` sounds. `js/main.js` loop, camera, menus.
- `npm test` rides the course with a scripted rider. Run it after changing the course or tuning.
- Every push to `main` publishes the site through `.github/workflows/pages.yml`. `tools/build-site.mjs` prepares the files; run `node tools/build-site.mjs` to try it locally.
- `js/openforest.js` the exploration level: map lists at the top (path, hills, water, flats), stars and jumps in buildOpenForest(), and its own rules (OpenSim: flags in any order, respawn near the fall). `LEVELS` in `js/main.js` lists the levels.
- `node test/open.mjs [star name]` rides to every star in the open forest. Run it after changing tuning or the map.
