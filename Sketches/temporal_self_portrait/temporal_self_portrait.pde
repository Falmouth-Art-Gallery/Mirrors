// =====================================================
//
//  TEMPORAL SELF PORTRAIT
//  Processing 4 — Gallery Exhibition Sketch
//  For Raspberry Pi 4 + USB webcam
//
//  Requires: Video library (install via Sketch >
//  Import Library > Manage Libraries > search Video)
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

import processing.video.*;




// =====================================================
//  CONTROLS — tweak everything here
// =====================================================

// ---------------------------------------------------
//  CAMERA CAPTURE
//  How often a new frame is added to the tube stack.
//  Lower ms = smoother tubes, more CPU cost.
//  Higher ms = chunkier but cheaper — good for Pi.
//  200ms is a comfortable Pi-friendly interval.
// ---------------------------------------------------
int CAPTURE_INTERVAL_MS = 200;

// ---------------------------------------------------
//  TUBE STACK
//  Maximum number of past frames kept in memory.
//  More = deeper tubes, more draw cost per frame.
//  12 is a good Pi-safe ceiling.
// ---------------------------------------------------
int MAX_FRAMES = 12;

// ---------------------------------------------------
//  SCALE
//  How much the camera image is enlarged.
//  1.0 = native camera size. 1.5 = 50% bigger.
//  Lower is cheaper on the Pi.
// ---------------------------------------------------
float SCALE_FACTOR = 1.0;

// ---------------------------------------------------
//  DIAGONAL OFFSET
//  How far each older frame shifts (in pixels) to
//  create the tube illusion. Negative X = left,
//  positive Y = down. Tune for your screen angle.
// ---------------------------------------------------
float DIAGONAL_X = -40;
float DIAGONAL_Y =  30;

// ---------------------------------------------------
//  TUBE DEPTH FADE
//  How dark the oldest frames get.
//  0.0 = no fade (flat, equal brightness).
//  1.0 = oldest frame fades to black.
//  This is what gives the tubes their depth feeling.
// ---------------------------------------------------
float TUBE_DARKNESS = 0.85;

// ---------------------------------------------------
//  DOT GRID — SIZE RANGE
//  A random grid is picked within these bounds
//  at each cycle. Larger dots = fewer dots = faster.
//  sz = dot diameter. gap = space between dots.
//  Both in pixels, before SCALE_FACTOR is applied.
// ---------------------------------------------------
int DOT_SIZE_MIN =  10;
int DOT_SIZE_MAX =  18;
int DOT_GAP_MIN  =   4;
int DOT_GAP_MAX  =  12;

// ---------------------------------------------------
//  CAMERA IMAGE ADJUSTMENT
//  Applied at capture time — cheap, once per frame.
//  1.0 = unchanged. Higher = more of that quality.
//  brightness: 0.5 (dim)  → 1.5 (bright)
//  contrast:   0.5 (flat) → 2.0 (punchy)
//  saturate:   0.0 (grey) → 2.0 (vivid)
// ---------------------------------------------------
float CAM_BRIGHTNESS = 1.0;
float CAM_CONTRAST   = 1.0;
float CAM_SATURATE   = 1.7;

// ---------------------------------------------------
//  PHASE DURATIONS (all in milliseconds)
//
//  live     — tubes grow, camera live
//  collapse — tubes reduce layer by layer to one
//  hold     — single live layer, no change
//  resize   — grid morphs to new random size
//  regrow   — tubes rebuild behind live camera
// ---------------------------------------------------
int DUR_LIVE     = 20000;
int DUR_COLLAPSE =  4000;
int DUR_HOLD     =  2000;
int DUR_RESIZE   =  3000;
int DUR_REGROW   =  4000;




// =====================================================
//  INTERNALS — do not edit below here
// =====================================================

Capture cam;

// Frame stack — each entry is a flat int[] of pixels
// plus width and height. Stored as Processing's packed
// ARGB int format for fast direct access.
int[][]  framePixels;
int[]    frameW;
int[]    frameH;
int      frameCount_ = 0;  // how many slots are filled
int      frameHead   = 0;  // oldest frame index (ring buffer)

// Current and target grid values
float sz, gap, targetSz, targetGap;

// Phase tracking
// 0=LIVE 1=COLLAPSE 2=HOLD 3=RESIZE 4=REGROW
int   currentPhase = 0;
long  phaseStart   = 0;

// Last capture timestamp
long lastCapture = 0;

// Camera ready flag — Pi cameras can be slow to start
boolean camReady = false;




// =====================================================
//  SETUP
// =====================================================

void setup() {

  fullScreen();
  // Use P2D renderer — hardware accelerated, much
  // faster ellipse drawing than the default renderer
  // If P2D causes issues on your Pi, try removing it.

  colorMode(RGB, 255);
  noStroke();
  background(0);

  // Initialise frame stack arrays
  framePixels = new int[MAX_FRAMES][];
  frameW      = new int[MAX_FRAMES];
  frameH      = new int[MAX_FRAMES];

  // Pick starting grid randomly
  sz        = randomInt(DOT_SIZE_MIN, DOT_SIZE_MAX);
  gap       = randomInt(DOT_GAP_MIN,  DOT_GAP_MAX);
  targetSz  = randomInt(DOT_SIZE_MIN, DOT_SIZE_MAX);
  targetGap = randomInt(DOT_GAP_MIN,  DOT_GAP_MAX);

  // Start camera
  // "0" picks the first available camera device.
  // If the wrong camera is selected, try index 1 or 2,
  // or print Capture.list() to see all available.
  String[] cameras = Capture.list();
  if (cameras == null || cameras.length == 0) {
    println("No cameras found. Check USB connection.");
    return;
  }
  println("Available cameras:");
  for (int i = 0; i < cameras.length; i++) {
    println(i + ": " + cameras[i]);
  }

  // Use first camera at a sensible resolution.
  // 640x480 is reliable on most USB webcams + Pi.
  cam = new Capture(this, 640, 480, cameras[0]);
  cam.start();

  currentPhase = 0;
  phaseStart   = millis();
}




// =====================================================
//  CAMERA EVENT
//  Called by Processing when a new camera frame
//  is ready. We just flag it here — actual capture
//  happens on our own interval in draw().
// =====================================================

void captureEvent(Capture c) {
  c.read();
  camReady = true;
}




// =====================================================
//  DRAW
// =====================================================

void draw() {

  long  now       = millis();
  int   phaseDur  = getPhaseDuration(currentPhase);
  long  t         = now - phaseStart;
  float progress  = constrain((float)t / phaseDur, 0, 1);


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

  if (camReady) {
    captureFrame(now);
  }


  // ---------------------------------------------------
  //  BACKGROUND
  //  Solid black during resize to avoid artefacts.
  //  Soft fade otherwise — creates ghost trails.
  // ---------------------------------------------------

  if (currentPhase == 3) {  // RESIZE
    background(0);
  } else {
    fill(0, 15);
    rect(0, 0, width, height);
  }


  // ---------------------------------------------------
  //  MIRROR — flip so it behaves like a true mirror
  // ---------------------------------------------------

  pushMatrix();
  translate(width, 0);
  scale(-1, 1);


  // ---------------------------------------------------
  //  PHASE BEHAVIOUR
  // ---------------------------------------------------

  if (currentPhase == 0) {

    // LIVE — all frames, full depth
    drawStack(frameCount_, sz, gap);

  } else if (currentPhase == 1) {

    // COLLAPSE — slow start, fast end
    float eased   = easeIn(progress, 2.0);
    int   visible = (int)lerp(frameCount_, 1, eased);
    drawStack(visible, sz, gap);

  } else if (currentPhase == 2) {

    // HOLD — single live layer
    drawStack(1, sz, gap);

  } else if (currentPhase == 3) {

    // RESIZE — single layer, grid interpolates
    float eased      = easeInOut(progress);
    float currentSz  = lerp(sz,  targetSz,  eased);
    float currentGap = lerp(gap, targetGap, eased);
    drawStack(1, currentSz, currentGap);

  } else if (currentPhase == 4) {

    // REGROW — fast start, slow finish
    float eased   = easeOut(progress, 1.5);
    int   visible = (int)lerp(1, frameCount_, eased);
    drawStack(visible, targetSz, targetGap);

  }

  popMatrix();
}




// =====================================================
//  ADVANCE PHASE
// =====================================================

void advancePhase() {

  // Commit the new grid when resize ends
  if (currentPhase == 3) {  // RESIZE
    sz  = targetSz;
    gap = targetGap;
  }

  // Pick next random grid when regrow ends
  if (currentPhase == 4) {  // REGROW
    targetSz  = randomInt(DOT_SIZE_MIN, DOT_SIZE_MAX);
    targetGap = randomInt(DOT_GAP_MIN,  DOT_GAP_MAX);
  }

  currentPhase = (currentPhase + 1) % 5;
  phaseStart   = millis();
}




// =====================================================
//  DRAW STACK
//  Renders visibleCount most-recent frames.
//  Newest = brightest, no offset (front).
//  Oldest = darkest, most offset (back).
// =====================================================

void drawStack(int visibleCount, float szNow, float gapNow) {

  if (frameCount_ == 0) return;

  visibleCount = min(visibleCount, frameCount_);

  // Walk from oldest-visible to newest
  for (int i = visibleCount - 1; i >= 0; i--) {

    // i=0 is newest, i=visibleCount-1 is oldest
    // Map to actual ring buffer index
    int bufIndex = (frameHead + frameCount_ - 1 - i) % MAX_FRAMES;

    float depth    = (visibleCount > 1) ? (float)i / (visibleCount - 1) : 0;
    float offsetX  = depth * DIAGONAL_X;
    float offsetY  = depth * DIAGONAL_Y;
    float darkness = depth * TUBE_DARKNESS;

    drawDotGrid(
      framePixels[bufIndex],
      frameW[bufIndex],
      frameH[bufIndex],
      offsetX, offsetY, darkness,
      szNow, gapNow
    );
  }
}




// =====================================================
//  DRAW DOT GRID
//  Core render. Reads a pixel array, draws circles.
//  Uses Processing's packed ARGB int pixel format.
// =====================================================

void drawDotGrid(int[] pixels, int w, int h,
                 float offsetX, float offsetY, float darkness,
                 float szNow, float gapNow) {

  float step    = szNow + gapNow;
  float scaledW = w * SCALE_FACTOR;
  float scaledH = h * SCALE_FACTOR;
  float startX  = (width  - scaledW) / 2.0;
  float startY  = (height - scaledH) / 2.0;
  float bright  = 1.0 - darkness;
  float dotSize = szNow * SCALE_FACTOR;

  for (float x = 0; x < w; x += step) {
    for (float y = 0; y < h; y += step) {

      int idx = (int)x + (int)y * w;
      int px  = pixels[idx];

      // Unpack ARGB — Processing stores pixels as
      // 0xAARRGGBB packed into a single int
      float r = ((px >> 16) & 0xFF) * bright;
      float g = ((px >>  8) & 0xFF) * bright;
      float b = ( px        & 0xFF) * bright;

      fill(r, g, b);

      ellipse(
        startX + x * SCALE_FACTOR + offsetX,
        startY + y * SCALE_FACTOR + offsetY,
        dotSize,
        dotSize
      );
    }
  }
}




// =====================================================
//  CAPTURE FRAME
//  Grabs pixel data from the camera on our interval.
//  Applies brightness/contrast/saturation here once,
//  so the draw loop never has to touch it again.
//  Uses a ring buffer to avoid array shuffling.
// =====================================================

void captureFrame(long now) {

  if (now - lastCapture < CAPTURE_INTERVAL_MS) return;

  lastCapture = now;

  cam.loadPixels();

  int w = cam.width;
  int h = cam.height;

  // Allocate slot in ring buffer
  int slot = (frameHead + frameCount_) % MAX_FRAMES;

  if (framePixels[slot] == null || framePixels[slot].length != w * h) {
    framePixels[slot] = new int[w * h];
  }

  frameW[slot] = w;
  frameH[slot] = h;

  // Copy and adjust pixels
  float midpoint = 127.5;

  for (int i = 0; i < w * h; i++) {

    int   packed = cam.pixels[i];
    float r      = (packed >> 16) & 0xFF;
    float g      = (packed >>  8) & 0xFF;
    float b      =  packed        & 0xFF;

    // --- Brightness ---
    r *= CAM_BRIGHTNESS;
    g *= CAM_BRIGHTNESS;
    b *= CAM_BRIGHTNESS;

    // --- Contrast ---
    // Pull each channel toward or away from midpoint
    r = (r - midpoint) * CAM_CONTRAST + midpoint;
    g = (g - midpoint) * CAM_CONTRAST + midpoint;
    b = (b - midpoint) * CAM_CONTRAST + midpoint;

    // --- Saturation ---
    // Mix toward greyscale to reduce, away to increase
    float grey = 0.299 * r + 0.587 * g + 0.114 * b;
    r = grey + (r - grey) * CAM_SATURATE;
    g = grey + (g - grey) * CAM_SATURATE;
    b = grey + (b - grey) * CAM_SATURATE;

    // Clamp to valid range
    r = constrain(r, 0, 255);
    g = constrain(g, 0, 255);
    b = constrain(b, 0, 255);

    // Repack as ARGB
    framePixels[slot][i] = 0xFF000000 | ((int)r << 16) | ((int)g << 8) | (int)b;
  }

  // Advance ring buffer
  if (frameCount_ < MAX_FRAMES) {
    frameCount_++;
  } else {
    frameHead = (frameHead + 1) % MAX_FRAMES;
  }
}




// =====================================================
//  PHASE DURATION LOOKUP
// =====================================================

int getPhaseDuration(int phase) {
  switch(phase) {
    case 0: return DUR_LIVE;
    case 1: return DUR_COLLAPSE;
    case 2: return DUR_HOLD;
    case 3: return DUR_RESIZE;
    case 4: return DUR_REGROW;
    default: return DUR_LIVE;
  }
}




// =====================================================
//  EASING
// =====================================================

float easeIn(float t, float p)  { return pow(t, p); }
float easeOut(float t, float p) { return 1.0 - pow(1.0 - t, p); }
float easeInOut(float t)        { return t < 0.5 ? 2*t*t : 1.0 - pow(-2*t + 2, 2) / 2.0; }




// =====================================================
//  UTILITY
// =====================================================

int randomInt(int lo, int hi) { return (int)random(lo, hi + 1); }




// =====================================================
//  FULLSCREEN TOGGLE
//  Click or press F to toggle fullscreen.
//  Press D to show FPS for debugging.
// =====================================================

void mousePressed() { }  // fullScreen() in setup handles this

void keyPressed() {
  if (key == 'f' || key == 'F') {
    // Processing 4 fullscreen is set at launch via fullScreen()
    // Toggle not straightforward — restart the sketch to change.
    // For gallery use: just always launch fullscreen.
  }
  if (key == 'd' || key == 'D') {
    // Print FPS to console for Pi performance checking
    println("FPS: " + nf(frameRate, 1, 1));
    println("Phase: " + currentPhase + "  Frames in stack: " + frameCount_);
  }
}
