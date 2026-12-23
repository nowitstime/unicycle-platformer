// Every number that changes how the game FEELS lives here.
// The in-game "Tune" panel overrides the ones marked (panel).
export const TUNE = {
  // tilt input
  fwdDeg: 20,          // (panel) forward/back phone tilt that counts as "all the way"
  steerDeg: 26,        // (panel) sideways phone tilt that counts as "all the way"
  deadzone: 0.05,
  tiltSmooth: 0.035,   // seconds of smoothing on the sensor
  invertFwd: false, invertSteer: false,   // (panel)

  // riding
  leanAccel: 12.5,       // speed gained per radian of lean, per second
  drag: 0.13, dragSq: 0.014,    // (panel) low drag = long coasting
  grassDrag: 1.25,     // off the trail is slower
  maxLean: 0.42,       // lean (radians) that full tilt asks for
  slopePull: 20,       // how hard hills pull you
  steadySpeed: 5,      // above this speed the unicycle steadies itself
  wobble: 1,           // (panel) balance difficulty. 0 = training wheels, 2 = mean
  fallAngle: 1.08,     // past this lean you fall (radians)

  // jumping
  jump: 9.5,           // (panel)
  holdTime: 0.26,      // holding this long gives full height
  gravHold: 10, gravRise: 32, gravLaunch: 21, gravFall: 24,
  coyote: 0.11, buffer: 0.13,
  spin: 14,            // (panel) flip speed, radians per second
  flipLift: 5,         // (panel) the little boost a flip gives, once per jump
  flipBoost: 2.5,      // speed gained for landing a flip
  landOK: 1.0, landPerfect: 0.3,

  // wall bounce
  wallJump: 9,         // (panel) upward kick off a wall. 0 turns wall bounces off
  wallKeep: 0.9,       // (panel) share of your speed you keep
  wallMin: 7,          // a bounce always sends you off at least this fast
  wallWindow: 0.2,     // seconds before and after touching the wall when a tap counts

  // steering
  turnSlow: 2.7, turnFast: 1.25,   // turn rate (rad/s) at walking pace and at full speed
  airTurn: 0.9, airPush: 9,       // how much you can correct a jump in mid-air

  // camera, behind the right shoulder
  camBack: 6.4,        // (panel)
  camUp: 3.1,          // (panel)
  camSide: 0.9,
};
