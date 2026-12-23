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
  leanAccel: 14,       // speed gained per radian of lean, per second
  drag: 0.36, dragSq: 0.008,
  grassDrag: 1.5,      // off the trail is slower
  maxLean: 0.5,        // lean (radians) that full tilt asks for
  slopePull: 13,       // how hard hills pull you
  steadySpeed: 4.5,    // above this speed the unicycle steadies itself
  wobble: 1,           // (panel) balance difficulty. 0 = training wheels, 2 = mean
  fallAngle: 1.08,     // past this lean you fall (radians)

  // jumping
  jump: 9.5,           // (panel)
  holdTime: 0.26,      // holding this long gives full height
  gravHold: 10, gravRise: 32, gravLaunch: 21, gravFall: 24,
  coyote: 0.11, buffer: 0.13,
  spin: 10.5,          // flip speed, radians per second
  landOK: 1.0, landPerfect: 0.3,

  // steering
  turnSlow: 2.7, turnFast: 1.25,   // turn rate (rad/s) at walking pace and at full speed
  airTurn: 0.55, airPush: 5,       // how much you can correct a jump in mid-air

  // camera, behind the right shoulder
  camBack: 6.4,        // (panel)
  camUp: 3.1,          // (panel)
  camSide: 0.9,
};
