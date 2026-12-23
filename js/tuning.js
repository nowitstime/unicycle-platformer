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
  accel: 5.4,          // (panel) strongest pull
  startPush: 0.6,     // share of that pull from a standstill, growing to all of it at 7 m/s
  brake: 14,           // (panel) braking at full back tilt
  fade: 0.33,          // (panel) how fast speed above that fades while you tilt forward. 1 = as fast as drag alone, 0 = never
  climbHelp: 0.35,     // share of a hill's pull felt when crawling up it, so steep ground slows you but rarely stops you
  respawnSpeed: 9,     // rolling start after a fall, when the way ahead is clear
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
  coyote: 0.16, buffer: 0.13,
  hopBoost: 2.6,         // (panel) speed gained by jumping again right as you land. 0 = off
  hopWindow: 0.15,     // seconds after landing that still count
  earlyHop: 0.16,      // a tap this many seconds before landing is the next jump, not a flip
  hopFlat: 25,         // (panel) on flat ground hops stop adding speed here
  hopMax: 38,          // on a good downslope they pay up to here
  spin: 14,            // (panel) flip speed, radians per second
  flipLift: 5,         // (panel) front flip: a little height, once per jump
  flipDash: 3.5,       // (panel) front flip: extra forward speed. You only keep it by landing downhill
  dashCost: 1.5,       // landing a front flip on the flat takes back this many times the extra speed
  backLift: 5,         // (panel) backflip: upward kick, plus 0.35 for every m/s you are doing
  backMax: 12.5,       // backflip: most upward speed
  backCost: 0.5,       // (panel) backflip: share of your speed it uses up
  landOK: 1.45, landPerfect: 0.5,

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
  airTurn: 0.9, airPush: 9, airBrake: 7, airDrive: 0.6, airDive: 0.3, airFloat: 0.25,       // how much you can correct a jump in mid-air

  // camera, behind the right shoulder
  camBack: 6.4,        // (panel)
  camUp: 3.1,          // (panel)
  camSide: 0.9,
};
