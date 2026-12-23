// Every number that changes how the game FEELS lives here.
// The in-game "Tune" panel overrides the ones marked (panel).
export const TUNE = {
  // tilt input
  fwdDeg: 22,          // (panel) forward/back phone tilt that counts as "all the way"
  steerDeg: 26,        // (panel) sideways phone tilt that counts as "all the way"
  deadzone: 0.05,
  neutral: 0.12,       // forward/back dead zone, as a share of fwdDeg, so neutral is easy to find
  tiltSmooth: 0.035,   // seconds of smoothing on the sensor
  invertFwd: false, invertSteer: false,   // (panel)

  // riding
  // Tilt decides how hard you pull. You start gently and keep gaining, and speed won from hills, flips and hops stays with you.
  topSpeed: 27,        // (panel) where full tilt stops gaining on the flat
  accel: 6.5,          // (panel) strongest pull
  startPush: 0.55,     // share of that pull from a standstill, growing to all of it at 7 m/s
  brake: 14,           // (panel) braking at full back tilt
  settle: 0.5,         // extra slowing while coasting level
  drag: 0.05, dragSq: 0.0025,   // (panel) low drag = long coasting
  maxSpeed: 40,        // nothing goes faster than this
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
  hopBoost: 1.8,       // (panel) speed gained by jumping again right as you land. 0 = off
  hopWindow: 0.15,     // seconds after landing that still count
  earlyHop: 0.16,      // a tap this many seconds before landing is the next jump, not a flip
  hopMax: 35,          // hops stop adding speed here
  spin: 14,            // (panel) flip speed, radians per second
  flipLift: 5,         // (panel) the little boost a flip gives, once per jump
  flipBoost: 2.5,      // speed gained for landing a flip
  landOK: 1.25, landPerfect: 0.5,

  // bumping into things
  climb: 1.55,         // things up to this high are ridden over, for a wobble and some speed
  glance: 0.75,        // hits less square than this slide along instead (0 = side on, 1 = head on)
  crashSpeed: 13,      // head-on hits slower than this only bounce you back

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
