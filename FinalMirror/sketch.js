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
  //  1.0 = native camera size. 2.6 = current setting.
  //  The capture being small means this is cheap.
  // ---------------------------------------------------

  scaleFactor: 2.4,

  // ---------------------------------------------------
  //  CROP RATIO
  //  The aspect ratio to crop the camera feed to.
  //  16/9 trims the top and bottom of a 4:3 feed.
  //  Set to 4/3 to use the full camera frame.
  //  Set to 16/9 for widescreen crop.
  // ---------------------------------------------------

  cropRatio: 16 / 9,

  // ---------------------------------------------------
  //  DIAGONAL OFFSET
  //  How far each older frame shifts (in pixels) to
  //  create the tube illusion. Negative X = left,
  //  positive Y = down. Tune for your screen angle.
  // ---------------------------------------------------

  diagonalX: -40,
  diagonalY: 30,

  // ---------------------------------------------------
  //  TUBE DEPTH FADE
  //  How dark the oldest frames get.
  //  0 = no fade (flat, equal brightness).
  //  1 = oldest frame fades to black.
  // ---------------------------------------------------

  tubeDarkness: 0.85,

  // ---------------------------------------------------
  //  DOT GRID — SIZE RANGE
  //  A random grid is picked within these bounds
  //  at each cycle. Larger dots = fewer dots = faster.
  //  sz = dot diameter. gap = space between dots.
  //  Both in pixels, before scaleFactor is applied.
  // ---------------------------------------------------

  dotSizeMin: 10,
  dotSizeMax: 20,
  dotGapMin: 4,
  dotGapMax: 12,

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
    live: 30000,
    collapse: 5000,
    hold: 2000,
    resize: 4000,
    regrow: 5000,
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
const PHASES = ["live", "collapse", "hold", "resize", "regrow"];
let currentPhase = 0;
let phaseStart = 0;

// Last capture timestamp
let lastCapture = 0;

// =====================================================
//  SETUP
// =====================================================

function setup() {
  createCanvas(windowWidth, windowHeight);
  colorMode(RGB, 255);
  noStroke();

  // Request 16:9 from camera — works on Mac, may be
  // ignored by Pi. The crop in drawDotGrid handles
  // whatever ratio the camera actually gives us.
  cam = createCapture({
    video: { width: 640, height: 360 },
    audio: false,
  });
  cam.hide();

  // Pick starting grid randomly
  sz = randomInt(CONTROLS.dotSizeMin, CONTROLS.dotSizeMax);
  gap = randomInt(CONTROLS.dotGapMin, CONTROLS.dotGapMax);

  // Pick first target grid (used at end of first regrow)
  targetSz = randomInt(CONTROLS.dotSizeMin, CONTROLS.dotSizeMax);
  targetGap = randomInt(CONTROLS.dotGapMin, CONTROLS.dotGapMax);

  currentPhase = 0;
  phaseStart = millis();

  background(0);
}

// =====================================================
//  DRAW
// =====================================================

function draw() {
  let now = millis();
  let phaseName = PHASES[currentPhase];
  let phaseDur = CONTROLS.phaseDurations[phaseName];
  let t = now - phaseStart;
  let progress = constrain(t / phaseDur, 0, 1);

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
  //  Solid black during resize to avoid dot artefacts.
  //  Soft fade otherwise — creates ghost trails.
  // ---------------------------------------------------

  if (phaseName === "resize") {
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

  if (phaseName === "live") {
    drawStack(frames.length, sz, gap);
  } else if (phaseName === "collapse") {
    let eased = easeIn(progress, 2.0);
    let visible = int(lerp(frames.length, 1, eased));
    drawStack(visible, sz, gap);
  } else if (phaseName === "hold") {
    drawStack(1, sz, gap);
  } else if (phaseName === "resize") {
    let eased = easeInOut(progress);
    let currentSz = lerp(sz, targetSz, eased);
    let currentGap = lerp(gap, targetGap, eased);
    drawStack(1, currentSz, currentGap);
  } else if (phaseName === "regrow") {
    let eased = easeOut(progress, 1.5);
    let visible = int(lerp(1, frames.length, eased));
    drawStack(visible, targetSz, targetGap);
  }

  pop();

  // ---------------------------------------------------
  //  DEBUG OVERLAY — hold D to show FPS
  // ---------------------------------------------------

  if (keyIsPressed && key === "d") {
    fill(255);
    textAlign(LEFT, TOP);
    textSize(32);
    text("FPS: " + floor(frameRate()), 30, 30);
  }
}

// =====================================================
//  ADVANCE PHASE
// =====================================================

function advancePhase() {
  let phaseName = PHASES[currentPhase];

  if (phaseName === "resize") {
    sz = targetSz;
    gap = targetGap;
  }

  if (phaseName === "regrow") {
    targetSz = randomInt(CONTROLS.dotSizeMin, CONTROLS.dotSizeMax);
    targetGap = randomInt(CONTROLS.dotGapMin, CONTROLS.dotGapMax);
  }

  currentPhase = (currentPhase + 1) % PHASES.length;
  phaseStart = millis();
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
    let depth =
      frames.length > 1 ? (frames.length - 1 - f) / (frames.length - 1) : 0;

    let offsetX = depth * CONTROLS.diagonalX;
    let offsetY = depth * CONTROLS.diagonalY;
    let darkness = depth * CONTROLS.tubeDarkness;

    drawDotGrid(
      frame.pixels,
      frame.w,
      frame.h,
      offsetX,
      offsetY,
      darkness,
      szNow,
      gapNow,
    );
  }
}

// =====================================================
//  DRAW DOT GRID
//  Core render. Reads a pixel array, draws circles.
//
//  Crop logic: if the camera gives us a 4:3 frame,
//  we calculate a centred 16:9 window (or whatever
//  cropRatio is set to) and only read pixels from
//  inside that window. The camera's actual ratio
//  doesn't matter — we always get what we want.
// =====================================================

function drawDotGrid(pixels, w, h, offsetX, offsetY, darkness, szNow, gapNow) {
  // ---------------------------------------------------
  //  CROP
  //  Work out the largest cropRatio-shaped rectangle
  //  that fits within the actual camera frame.
  //  If camera is already the right ratio, no crop.
  // ---------------------------------------------------

  let cropW, cropH, cropX, cropY;

  let camRatio = w / h;

  if (camRatio > CONTROLS.cropRatio) {
    // Camera is wider than target — crop sides
    cropH = h;
    cropW = int(h * CONTROLS.cropRatio);
    cropX = int((w - cropW) / 2);
    cropY = 0;
  } else {
    // Camera is taller than target — crop top/bottom
    cropW = w;
    cropH = int(w / CONTROLS.cropRatio);
    cropX = 0;
    cropY = int((h - cropH) / 2);
  }

  // ---------------------------------------------------
  //  DRAW
  // ---------------------------------------------------

  let step = szNow + gapNow;
  let scaledW = cropW * CONTROLS.scaleFactor;
  let scaledH = cropH * CONTROLS.scaleFactor;
  let startX = (width - scaledW) / 2;
  let startY = (height - scaledH) / 2;
  let bright = 1 - darkness;
  let dotSize = szNow * CONTROLS.scaleFactor;

  for (let x = 0; x < cropW; x += step) {
    for (let y = 0; y < cropH; y += step) {
      // Map cropped coordinates back into the full
      // pixel array by adding the crop offsets
      let i = (int(x) + cropX + (int(y) + cropY) * w) * 4;

      fill(pixels[i] * bright, pixels[i + 1] * bright, pixels[i + 2] * bright);

      ellipse(
        startX + x * CONTROLS.scaleFactor + offsetX,
        startY + y * CONTROLS.scaleFactor + offsetY,
        dotSize,
        dotSize,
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
  // console.log(snapshot.width, snapshot.height);

  frames.push({
    pixels: new Uint8ClampedArray(snapshot.pixels),
    w: snapshot.width,
    h: snapshot.height,
  });

  if (frames.length > CONTROLS.maxFrames) {
    frames.shift();
  }
}

// =====================================================
//  EASING
// =====================================================

function easeIn(t, p) {
  return pow(t, p);
}
function easeOut(t, p) {
  return 1 - pow(1 - t, p);
}
function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - pow(-2 * t + 2, 2) / 2;
}

// =====================================================
//  UTILITY
// =====================================================

function randomInt(lo, hi) {
  return int(random(lo, hi + 1));
}

// =====================================================
//  RESIZE + FULLSCREEN
// =====================================================

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

function mousePressed() {
  fullscreen(!fullscreen());
}

function keyPressed() {
  if (key === "f" || key === "F") fullscreen(!fullscreen());
}
