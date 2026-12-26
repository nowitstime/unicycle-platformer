// Every number that decides how the game feels. The Tune panel changes the ones it lists.
export const TUNE = {
  // tilt
  steerDeg: 28, fwdDeg: 20, deadzone: 0.03, neutral: 0.18, smooth: 0.03, invertSteer: false, invertFwd: false,

  // rolling
  gravity: 24,
  cruise: 8,           // phone level: you roll at least this fast
  push: 5.6,           // strongest push from tilting forward
  pushTop: 21,         // pushing alone gets you this fast on the flat. Everything above is won
  brake: 15,
  drag: 0.0022, keep: 0.45,   // share of drag you feel while tilting forward: won speed lasts
  maxSpeed: 42,
  turn: 2.8,

  // carving: leaning winds you up, swinging to the other side lets it go as speed
  charge: 1.15, kick: 5, risk: 1,

  // balance
  wobble: 1,           // how hard knocks shake you. 0 = never fall
  steady: 5,           // below this speed you start to tip

  // jump and moves
  jump: 9.6, holdTime: 0.27,
  hop: 2.6, hopFlat: 25, hopMax: 38,   // speed from jumping again right as you land, on the flat and downhill
  backUp: 12.2, backKeep: 0.45,        // backflip: up, for speed
  frontUp: 5.5, frontPush: 5,          // front flip: far
  wallUp: 12.4, wallKeep: 0.95,

  // camera
  camBack: 6.4, camRoll: 0.4,
};
