// =====================================================
//
//  TEMPORAL SELF PORTRAIT
//  p5.js — Gallery Exhibition Sketch
//
//  A live camera feed rendered as a dot grid.
//  Past moments stack behind the present as
//  diagonal "time tubes". The grid periodically
//  collapses, resizes, and regrows — forever.
//  The camera is always live throughout.
//
//  CYCLE PHASES (in order, looping):
//
//    1. LIVE     — tubes alive, camera feeding in
//    2. COLLAPSE — tubes reduce to a single live layer
//    3. HOLD     — single live layer, grid sits still
//    4. RESIZE   — grid morphs to new random size
//    5. REGROW   — tubes rebuild behind live camera
//    → back to LIVE
//
// =====================================================




// =====================================================
//  CONTROLS — tweak everything here
// =====================================================

const CONTROLS = {


  // ---------------------------------------------------
  //  CAMERA CAPTURE
  //  How often a new frame is added to the tube stack.
  //  Lower ms = smoother tubes, more CPU cost.
  //  Higher ms = chunkier but cheaper — good for Pi.
  //  200ms is a comfortable Pi-friendly interval.
  // ---------------------------------------------------

  captureIntervalMs: 150,


  // ---------------------------------------------------
  //  TUBE STACK
  //  Maximum number of past frames kept in memory.
  //  More = deeper tubes, more draw cost per frame.
  //  12 is a good Pi-safe ceiling.
  // ---------------------------------------------------

  maxFrames: 20,


  // ---------------------------------------------------
  //  SCALE
  //  How much the camera image is enlarged.
  //  1.0 = native camera size. 1.5 = 50% bigger.
  //  Lower is cheaper on the Pi.
  // ---------------------------------------------------

  scaleFactor: 1,


  // ---------------------------------------------------
  //  DIAGONAL OFFSET
  //  How far each older frame shifts (in pixels) to
  //  create the tube illusion. Negative X = left,
  //  positive Y = down. Tune for your screen angle.
  // ---------------------------------------------------

  diagonalX: -40,
  diagonalY:  30,


  // ---------------------------------------------------
  //  TUBE DEPTH FADE
  //  How dark the oldest frames get.
  //  0 = no fade (flat, equal brightness).
  //  1 = oldest frame fades to black.
  //  This is what gives the tubes their depth feeling.
  // ---------------------------------------------------

  tubeDarkness: 0.85,


  // ---------------------------------------------------
  //  DOT GRID — SIZE RANGE
  //  A random grid is picked within these bounds
  //  at each cycle. Larger dots = fewer dots = faster.
  //  sz = dot diameter. gap = space between dots.
  //  Both in pixels, before scaleFactor is applied.
  // ---------------------------------------------------

  dotSizeMin:  10,
  dotSizeMax:  18,
  dotGapMin:   4,
  dotGapMax:   12,


  // ---------------------------------------------------
  //  PHASE DURATIONS (all in milliseconds)
  //
  //  live     — tubes grow, camera live
  //  collapse — tubes reduce layer by layer to one
  //  hold     — single live layer, no change
  //  resize   — grid morphs to new random size
  //  regrow   — tubes rebuild behind live camera
  // ---------------------------------------------------

  phaseDurations: {
    live:     20000,
    collapse:  4000,
    hold:      2000,
    resize:    3000,
    regrow:    4000,
  },


};




// =====================================================
//  INTERNALS — do not edit below here
// =====================================================

let cam;

// Frame stack. Each entry: { pixels: Uint8ClampedArray, w, h }
// Pixel data is extracted at capture time, not draw time.
let frames = [];

// Current and target grid values
let sz, gap, targetSz, targetGap;

// Phase tracking
const PHASES = ['live', 'collapse', 'hold', 'resize', 'regrow'];
let currentPhase = 0;
let phaseStart   = 0;

// Last capture timestamp
let lastCapture  = 0;




// =====================================================
//  SETUP
// =====================================================

function setup() {

  createCanvas(windowWidth, windowHeight);
  colorMode(RGB, 255);
  noStroke();

  cam = createCapture(VIDEO);
  cam.hide();

  // Pick starting grid randomly
  sz        = randomInt(CONTROLS.dotSizeMin, CONTROLS.dotSizeMax);
  gap       = randomInt(CONTROLS.dotGapMin,  CONTROLS.dotGapMax);

  // Pick first target grid (used at end of first regrow)
  targetSz  = randomInt(CONTROLS.dotSizeMin, CONTROLS.dotSizeMax);
  targetGap = randomInt(CONTROLS.dotGapMin,  CONTROLS.dotGapMax);

  currentPhase = 0; // start in LIVE
  phaseStart   = millis();

  background(0);
}




// =====================================================
//  DRAW
// =====================================================

function draw() {

  let now       = millis();
  let phaseName = PHASES[currentPhase];
  let phaseDur  = CONTROLS.phaseDurations[phaseName];
  let t         = now - phaseStart;
  let progress  = constrain(t / phaseDur, 0, 1);


  // ---------------------------------------------------
  //  ADVANCE PHASE when time is up
  // ---------------------------------------------------

  if (t >= phaseDur) {
    advancePhase();
    return;
  }


  // ---------------------------------------------------
  //  CAPTURE — always running, every phase
  // ---------------------------------------------------

  captureFrame(now);


  // ---------------------------------------------------
  //  BACKGROUND
  //  Solid black during resize to avoid dot artefacts
  //  as the grid spacing changes. Soft fade otherwise.
  // ---------------------------------------------------

  if (phaseName === 'resize') {
    background(0);
  } else {
    background(0, 15);
  }


  // ---------------------------------------------------
  //  MIRROR — flip so it behaves like a true mirror
  // ---------------------------------------------------

  push();
  translate(width, 0);
  scale(-1, 1);


  // ---------------------------------------------------
  //  PHASE BEHAVIOUR
  // ---------------------------------------------------

  if (phaseName === 'live') {

    // All frames, full depth
    drawStack(frames.length, sz, gap);

  } else if (phaseName === 'collapse') {

    // Slow start, fast end — tubes peel away
    let eased   = easeIn(progress, 2.0);
    let visible = int(lerp(frames.length, 1, eased));
    drawStack(visible, sz, gap);

  } else if (phaseName === 'hold') {

    // Single live layer, camera still running
    drawStack(1, sz, gap);

  } else if (phaseName === 'resize') {

    // Single live layer, grid interpolates to new size
    let eased      = easeInOut(progress);
    let currentSz  = lerp(sz,  targetSz,  eased);
    let currentGap = lerp(gap, targetGap, eased);
    drawStack(1, currentSz, currentGap);

  } else if (phaseName === 'regrow') {

    // Fast start, slow finish — tubes grow back in
    let eased   = easeOut(progress, 1.5);
    let visible = int(lerp(1, frames.length, eased));
    drawStack(visible, targetSz, targetGap);

  }


  pop();
  // Debug Overlay - Constant white text on top of everything
  if (keyIsPressed && key === 'd') {
    fill(255); // Solid white
    textAlign(LEFT, TOP);
    textSize(32);
    // Use floor to stop the decimals from flickering
    text("FPS: " + floor(frameRate()), 30, 30); 
  }
}




// =====================================================
//  ADVANCE PHASE
// =====================================================

function advancePhase() {

  let phaseName = PHASES[currentPhase];

  // Commit the new grid when resize ends
  if (phaseName === 'resize') {
    sz  = targetSz;
    gap = targetGap;
  }

  // Pick the next random grid when regrow ends,
  // ready for the resize phase two cycles away
  if (phaseName === 'regrow') {
    targetSz  = randomInt(CONTROLS.dotSizeMin, CONTROLS.dotSizeMax);
    targetGap = randomInt(CONTROLS.dotGapMin,  CONTROLS.dotGapMax);
  }

  currentPhase = (currentPhase + 1) % PHASES.length;
  phaseStart   = millis();
}




// =====================================================
//  DRAW STACK
//  Renders the N most-recent frames as layered grids.
//  Newest frame = brightest, no offset (front).
//  Oldest frame = darkest, most offset (back).
// =====================================================

function drawStack(visibleCount, szNow, gapNow) {

  if (frames.length === 0) return;

  let startIndex = max(0, frames.length - visibleCount);

  for (let f = startIndex; f < frames.length; f++) {

    let frame = frames[f];

    // 0 = newest (front), 1 = oldest visible (back)
    let depth = (frames.length > 1)
      ? (frames.length - 1 - f) / (frames.length - 1)
      : 0;

    let offsetX  = depth * CONTROLS.diagonalX;
    let offsetY  = depth * CONTROLS.diagonalY;
    let darkness = depth * CONTROLS.tubeDarkness;

    drawDotGrid(
      frame.pixels, frame.w, frame.h,
      offsetX, offsetY, darkness,
      szNow, gapNow
    );
  }
}




// =====================================================
//  DRAW DOT GRID
//  Core render. Reads a pixel array, draws circles.
// =====================================================

function drawDotGrid(pixels, w, h, offsetX, offsetY, darkness, szNow, gapNow) {

  let step    = szNow + gapNow;
  let scaledW = w * CONTROLS.scaleFactor;
  let scaledH = h * CONTROLS.scaleFactor;
  let startX  = (width  - scaledW) / 2;
  let startY  = (height - scaledH) / 2;
  let bright  = 1 - darkness;
  let dotSize = szNow * CONTROLS.scaleFactor;

  for (let x = 0; x < w; x += step) {
    for (let y = 0; y < h; y += step) {

      let i = (int(x) + int(y) * w) * 4;

      fill(
        pixels[i]     * bright,
        pixels[i + 1] * bright,
        pixels[i + 2] * bright
      );

      ellipse(
        startX + x * CONTROLS.scaleFactor + offsetX,
        startY + y * CONTROLS.scaleFactor + offsetY,
        dotSize,
        dotSize
      );
    }
  }
}




// =====================================================
//  CAPTURE FRAME
//  Grabs pixel data from the camera and stores it
//  as a plain typed array. Done here at capture time
//  so the draw loop never has to call loadPixels().
// =====================================================

function captureFrame(now) {

  if (now - lastCapture < CONTROLS.captureIntervalMs) return;

  lastCapture = now;

  let snapshot = cam.get();
  snapshot.loadPixels();

  frames.push({
    pixels: new Uint8ClampedArray(snapshot.pixels),
    w: snapshot.width,
    h: snapshot.height
  });

  if (frames.length > CONTROLS.maxFrames) {
    frames.shift();
  }

}




// =====================================================
//  EASING
// =====================================================

function easeIn(t, p)  { return pow(t, p); }
function easeOut(t, p) { return 1 - pow(1 - t, p); }
function easeInOut(t)  { return t < 0.5 ? 2*t*t : 1 - pow(-2*t + 2, 2) / 2; }




// =====================================================
//  UTILITY
// =====================================================

function randomInt(lo, hi) { return int(random(lo, hi + 1)); }




// =====================================================
//  RESIZE + FULLSCREEN
// =====================================================

function windowResized() { resizeCanvas(windowWidth, windowHeight); }

function mousePressed()   { fullscreen(!fullscreen()); }

function keyPressed() {
  if (key === 'f' || key === 'F') fullscreen(!fullscreen());
}
