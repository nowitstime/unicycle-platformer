// Every number that changes how the two toys feel. The Tune panel changes the ones listed in main.js.
export const TUNE = {
  // tilt
  steerDeg: 30, deadzone: 0.02, tiltSmooth: 0.03, invertSteer: false,
  // both toys
  gravity: 22, drag: 0.004, maxSpeed: 48,
  pedal: 9,            // the rider pedals up to this speed without being asked, so you never sit still
  camRoll: 0.45,       // how much the world tips when you lean
  camBack: 6.2,

  // Carve
  turn: 2.3,           // how sharply a full lean turns
  charge: 1.25,        // how fast a full lean winds up
  kick: 6.5,           // speed from letting a full wind-up go
  risk: 1,             // how quickly holding a deep lean too long throws you. 0 = never
  jump: 6.2, jumpCharge: 5.5,   // a tap jumps, and spends the wind-up on height

  // Dunes
  heavy: 1.9,          // hill pull while holding
  dive: 2.3,           // fall speed-up while holding in the air
  spring: 3,           // hop from letting go
  splat: 27,           // hitting a slope harder than this throws you
};
