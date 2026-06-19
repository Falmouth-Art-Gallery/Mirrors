// =====================================================
//
//  TEMPORAL SELF PORTRAIT
//  p5.js — Gallery Exhibition Sketch
//
//  A live camera feed rendered as a dot grid.
//  Past moments stack behind the present as
//  diagonal "time tubes". The grid periodically
//  collapses, resizes, and regrows — forever.
//
//  CYCLE PHASES (in order, looping):
//
//    1. LIVE     — tubes alive, camera feeding in
//    2. COLLAPSE — tubes reduce to a single flat grid
//    3. HOLD     — single grid sits, colours frozen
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
  //  Lower = more frames per second captured (smoother
  //  tubes, more memory). Higher = slower accumulation.
  //  Value is in milliseconds.
  // ---------------------------------------------------

  captureIntervalMs: 100,


  // ---------------------------------------------------
  //  TUBE STACK
  //  Maximum number of past frames kept in memory.
  //  More frames = deeper tubes, more draw cost.
  // ---------------------------------------------------

  maxFrames: 22,


  // ---------------------------------------------------
  //  SCALE
  //  How much the camera image is enlarged to fill
  //  the canvas. 1.0 = native size. 1.5 = 50% bigger.
  // ---------------------------------------------------

  scaleFactor: 1.5,


  // ---------------------------------------------------
  //  DIAGONAL OFFSET
  //  How far each older frame shifts (in pixels) to
  //  create the tube illusion. Negative X = left.
  //  Negative Y = up. Adjust for your screen angle.
  // ---------------------------------------------------

  diagonalX: -40,
  diagonalY: -30,


  // ---------------------------------------------------
  //  TUBE DEPTH FADE
  //  How dark the oldest frames get (0 = no fade,
  //  1 = oldest frame is black).
  // ---------------------------------------------------

  tubeDarkness: 1,


  // ---------------------------------------------------
  //  BACKGROUND FADE
  //  Alpha of the black rect drawn each frame.
  //  Lower = longer ghost trails. Higher = crisper.
  //  Range: 0–255. Overridden to full black during resize.
  // ---------------------------------------------------

  backgroundFade: 255,


  // ---------------------------------------------------
  //  DOT GRID — SIZE RANGE
  //  Random grid picked within these bounds each cycle.
  //  sz = dot diameter. gap = space between dots.
  //  All in pixels (before scaleFactor is applied).
  // ---------------------------------------------------

  dotSizeMin:  8,
  dotSizeMax:  14,
  dotGapMin:   4,
  dotGapMax:   10,


  // ---------------------------------------------------
  //  PHASE DURATIONS (all in milliseconds)
  //
  //  live     — how long tubes grow before collapse
  //  collapse — how long the collapse animation takes
  //  hold     — how long the frozen grid sits still
  //  resize   — how long the grid morph takes
  //  regrow   — how long tubes take to rebuild
  // ---------------------------------------------------

  phaseDurations: {
    live:     18000,
    collapse:  4000,
    hold:      1000,
    resize:    3000,
    regrow:    7000,
  },


};




// =====================================================
//  INTERNALS — do not edit below here
// =====================================================

let cam;

// Each entry: { pixels: Uint8ClampedArray, w, h }
// Pixel data extracted at capture time, not draw time.
let frames = [];

// Current and target grid values
let sz, gap, targetSz, targetGap;

// Phase tracking
const PHASES = ['live', 'collapse', 'hold', 'resize', 'regrow'];
let currentPhase = 0;
let phaseStart   = 0;

// Last capture timestamp
let lastCapture = 0;

// Frozen colour snapshot used during HOLD and RESIZE
let frozenPixels = null;
let frozenW = 0;
let frozenH = 0;




// =====================================================
//  SETUP
// =====================================================

function setup() {

  createCanvas(windowWidth, windowHeight);
  colorMode(RGB, 255);
  noStroke();

  cam = createCapture(VIDEO);
  cam.hide();

  // Pick first grid randomly
  sz        = randomInt(CONTROLS.dotSizeMin, CONTROLS.dotSizeMax);
  gap       = randomInt(CONTROLS.dotGapMin,  CONTROLS.dotGapMax);
  targetSz  = randomInt(CONTROLS.dotSizeMin, CONTROLS.dotSizeMax);
  targetGap = randomInt(CONTROLS.dotGapMin,  CONTROLS.dotGapMax);

  // Start in LIVE — tubes build up from the first moment.
  // For an all-day piece this is fine; any phase feels
  // like a natural entry point once the loop is running.
  currentPhase = 0;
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
    return; // let next frame start clean
  }


  // ---------------------------------------------------
  //  CAPTURE (live phases only — no point capturing
  //  during hold/resize when cam isn't being shown)
  // ---------------------------------------------------

  if (phaseName === 'live' || phaseName === 'regrow') {
    captureFrame(now);
  }


  // ---------------------------------------------------
  //  BACKGROUND
  // ---------------------------------------------------

  if (phaseName === 'resize') {
    // Clean black during grid morph — avoids artefacts
    background(0);
  } else {
    // Soft fade — creates the subtle ghost trail effect
    background(0, CONTROLS.backgroundFade);
  }


  // ---------------------------------------------------
  //  MIRROR — flip horizontally so it acts like a
  //  real mirror rather than a camera view
  // ---------------------------------------------------

  push();
  translate(width, 0);
  scale(-1, 1);


  // ---------------------------------------------------
  //  PHASE BEHAVIOUR
  // ---------------------------------------------------

  if (phaseName === 'live') {

    // All frames visible, full depth tubes
    drawStack(frames.length, sz, gap);

  } else if (phaseName === 'collapse') {

    // Tubes reduce layer by layer — slow start, fast end
    let eased   = easeIn(progress, 2.0);
    let visible = int(lerp(frames.length, 1, eased));
    drawStack(visible, sz, gap);

  } else if (phaseName === 'hold') {

    // Single frozen layer, last camera colours
    drawFrozen(sz, gap);

  } else if (phaseName === 'resize') {

    // Grid interpolates to new size, colours still frozen
    let eased      = easeInOut(progress);
    let currentSz  = lerp(sz,  targetSz,  eased);
    let currentGap = lerp(gap, targetGap, eased);
    drawFrozen(currentSz, currentGap);

  } else if (phaseName === 'regrow') {

    // Tubes rebuild — fast start, slow finish
    let eased   = easeOut(progress, 1.5);
    let visible = int(lerp(1, frames.length, eased));
    drawStack(visible, targetSz, targetGap);

  }

  pop();
}




// =====================================================
//  ADVANCE PHASE
// =====================================================

function advancePhase() {

  let phaseName = PHASES[currentPhase];

  // Commit new grid at end of resize
  if (phaseName === 'resize') {
    sz  = targetSz;
    gap = targetGap;
  }

  // Generate next random grid at end of regrow
  if (phaseName === 'regrow') {
    targetSz  = randomInt(CONTROLS.dotSizeMin, CONTROLS.dotSizeMax);
    targetGap = randomInt(CONTROLS.dotGapMin,  CONTROLS.dotGapMax);
  }

  currentPhase = (currentPhase + 1) % PHASES.length;
  phaseStart   = millis();
}




// =====================================================
//  DRAW STACK
//  Renders visibleCount most-recent frames.
//  Oldest visible frame is darkest and most offset.
// =====================================================

function drawStack(visibleCount, szNow, gapNow) {

  if (frames.length === 0) return;

  let startIndex = max(0, frames.length - visibleCount);

  for (let f = startIndex; f < frames.length; f++) {

    let frame = frames[f];

    // depth: 0 = newest frame, 1 = oldest visible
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
//  DRAW FROZEN
//  Single flat grid from the frozen colour snapshot.
// =====================================================

function drawFrozen(szNow, gapNow) {
  if (!frozenPixels) return;
  drawDotGrid(frozenPixels, frozenW, frozenH, 0, 0, 0, szNow, gapNow);
}




// =====================================================
//  DRAW DOT GRID
//  The core render function.
//  Takes a pixel array, draws a grid of circles.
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
//  Pixel data extracted here at capture time —
//  not during draw. Keeps the draw loop lean.
// =====================================================

function captureFrame(now) {

  if (now - lastCapture < CONTROLS.captureIntervalMs) return;

  lastCapture = now;

  let snapshot = cam.get();
  snapshot.loadPixels();

  let pixelCopy = new Uint8ClampedArray(snapshot.pixels);

  frames.push({
    pixels: pixelCopy,
    w: snapshot.width,
    h: snapshot.height
  });

  if (frames.length > CONTROLS.maxFrames) {
    frames.shift();
  }

  // Keep frozen snapshot up to date so HOLD phase
  // always has the most recent camera colours
  frozenPixels = pixelCopy;
  frozenW      = snapshot.width;
  frozenH      = snapshot.height;

  // Discard the p5 Image object — we have the raw data
  // snapshot.remove();
}




// =====================================================
//  EASING FUNCTIONS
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