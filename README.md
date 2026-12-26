# Unicycle

A phone game about balancing on one wheel at speed, in an open forest valley with eight stars and a hundred and fifty coins.
Play it at https://nowitstime.github.io/unicycle-platformer/ (Chrome on a phone, held upright).

- Lean the phone to steer, tip it away to push, toward you to brake. Swinging from side to side winds up speed.
- Tap to jump, hold to jump higher. Tap as you land to hop faster, best on a downslope.
- Tap in the air to flip: a front flip for distance, a backflip (leaning back) for height. Tap at a pale stone wall to kick off it.
- Going slow or taking a knock makes you wobble. Lean on and you tip over, straighten up and you save it.
- On a computer: arrow keys, space, R to retry, Escape to pause.

## Code

Plain JavaScript modules and Three.js, no build step. `npm start` serves it, `npm test` runs scripted riders.

| File | What it holds |
| --- | --- |
| `js/tuning.js` | Every number behind the feel. Most have a slider in the game: Pause, then Tune the feel |
| `js/sim.js` | The riding rules, without graphics |
| `js/level.js` | The valley: land, rocks, ramps, stars, coins, flags |
| `js/input.js` | Tilt, thumbs and keys |
| `js/draw.js`, `js/model.js`, `js/effects.js`, `js/sound.js` | The world, the rider, trail and dust, sounds made in code |
| `js/clock.js` | Drawing at 120 frames a second: never draw from the page's own requestAnimationFrame |
| `js/main.js` | Joins it all to the screen |
| `test/ride.mjs` | Wins every star the intended way and checks that the wrong move misses. Run it after changing any number or place |

Pushing to `main` tests and publishes. `old/` is the first game (`npm run test:old`) and `toys/` two riding experiments. Both are still online at those addresses.
