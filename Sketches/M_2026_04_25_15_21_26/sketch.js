let cam;
let frames = [];

let maxFrames = 6;
let captureInterval = 60;
let lastCapture = 0;

let sz = 12;
let space = 3;

function setup() {
  createCanvas(windowWidth, windowHeight);

  cam = createCapture(VIDEO);
  cam.hide();

  background(0);
}

function draw() {

  // soft fade (this creates the trail feeling)
  background(0, 30);

  if (cam.width === 0) return;

  let w = cam.width;
  let h = cam.height;

  cam.loadPixels();

  captureFrame();

  // mirror
  push();
  translate(width, 0);
  scale(-1, 1);

  // draw all stored frames
  for (let f = 0; f < frames.length; f++) {

    let img = frames[f];
    img.loadPixels();

    let alpha = map(f, 0, frames.length - 1, 50, 200);

let depth = f / frames.length;

// subtle diagonal direction of time
let offsetX = depth * 12;
let offsetY = depth * 8;

drawGrid(img, alpha, offsetX, offsetY);
  }

  pop();
}

// --- CAPTURE ---

function captureFrame() {
  if (millis() - lastCapture > captureInterval) {
    frames.push(cam.get());
    lastCapture = millis();

    if (frames.length > maxFrames) {
      frames.shift();
    }
  }
}

// --- DRAW GRID ---

function drawGrid(img, alpha, offsetX, offsetY) {

  let w = img.width;
  let h = img.height;

  for (let x = 0; x < w; x += sz + space) {
    for (let y = 0; y < h; y += sz + space) {

      let i = (x + y * w) * 4;

      let r = img.pixels[i];
      let g = img.pixels[i + 1];
      let b = img.pixels[i + 2];

      noStroke();
      fill(r, g, b, alpha);

      // subtle diagonal shift applied here
      ellipse(x + offsetX, y + offsetY, sz, sz);
    }
  }
}

// --- RESIZE ---

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}