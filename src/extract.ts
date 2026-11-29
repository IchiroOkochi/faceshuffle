import { FaceLandmarker, FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';
import type { Piece, PieceId, PieceSet, Point } from './types';

// ---------------------------------------------------------------------------
// Model loading (all inference runs in the browser; photos never leave the device)
// ---------------------------------------------------------------------------

const FACE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const SEG_MODEL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite';

interface Models {
  face: FaceLandmarker;
  seg: ImageSegmenter;
}

let modelsPromise: Promise<Models> | null = null;

export function loadModels(): Promise<Models> {
  if (!modelsPromise) {
    modelsPromise = (async () => {
      const wasmBase = new URL(`${import.meta.env.BASE_URL}mediapipe`, location.href).href;
      const fileset = await FilesetResolver.forVisionTasks(wasmBase);
      const [face, seg] = await Promise.all([
        FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: FACE_MODEL, delegate: 'CPU' },
          runningMode: 'IMAGE',
          numFaces: 1,
        }),
        ImageSegmenter.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: SEG_MODEL, delegate: 'CPU' },
          runningMode: 'IMAGE',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        }),
      ]);
      return { face, seg };
    })();
    modelsPromise.catch(() => {
      modelsPromise = null; // allow retry
    });
  }
  return modelsPromise;
}

export class FaceNotFoundError extends Error {
  constructor() {
    super('face not found');
  }
}

// ---------------------------------------------------------------------------
// Image preparation
// ---------------------------------------------------------------------------

const MAX_DIM = 1280;

function mk(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  return c.getContext('2d', { willReadFrequently: true })!;
}

/** Draw any image source into a canvas no larger than MAX_DIM (EXIF orientation is applied by <img>). */
export async function prepareImage(source: Blob | HTMLCanvasElement): Promise<HTMLCanvasElement> {
  let el: CanvasImageSource;
  let w: number;
  let h: number;
  if (source instanceof Blob) {
    const url = URL.createObjectURL(source);
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      await img.decode();
      el = img;
      w = img.naturalWidth;
      h = img.naturalHeight;
    } finally {
      // the decoded image stays usable after revoking
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  } else {
    el = source;
    w = source.width;
    h = source.height;
  }
  const k = Math.min(1, MAX_DIM / Math.max(w, h));
  const c = mk(w * k, h * k);
  ctx2d(c).drawImage(el, 0, 0, c.width, c.height);
  return c;
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

// MediaPipe face mesh landmark indices.
const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149,
  150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];
const EYE_A = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const BROW_A = [46, 53, 52, 65, 55, 70, 63, 105, 66, 107];
const EYE_B = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];
const BROW_B = [276, 283, 282, 295, 285, 300, 293, 334, 296, 336];
const NOSE = [
  168, 6, 197, 195, 5, 4, 1, 19, 94, 2, 98, 327, 129, 358, 49, 279, 48, 278, 64, 294, 240, 460, 75, 305, 122, 351, 196,
  419, 3, 248, 236, 456, 198, 420, 131, 360, 102, 331, 219, 439,
];
const LIPS = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];
const SIDE_A = 234;
const SIDE_B = 454;

function hull(points: Point[]): Point[] {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Point[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: Point[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

function centroid(pts: Point[]): Point {
  let x = 0;
  let y = 0;
  for (const p of pts) {
    x += p.x;
    y += p.y;
  }
  return { x: x / pts.length, y: y / pts.length };
}

function scalePoly(pts: Point[], kx: number, ky = kx): Point[] {
  const c = centroid(pts);
  return pts.map((p) => ({ x: c.x + (p.x - c.x) * kx, y: c.y + (p.y - c.y) * ky }));
}

/** White, feathered polygon mask. Uses the shadow trick because ctx.filter is missing on older Safari. */
function featherPoly(W: number, H: number, pts: Point[], blur: number): HTMLCanvasElement {
  const c = mk(W, H);
  const ctx = ctx2d(c);
  const off = W + blur * 6;
  ctx.shadowColor = '#fff';
  ctx.shadowBlur = blur;
  ctx.shadowOffsetX = off;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x - off, p.y) : ctx.moveTo(p.x - off, p.y)));
  ctx.closePath();
  ctx.fill();
  return c;
}

function alphaOf(c: HTMLCanvasElement): Uint8ClampedArray {
  const a = ctx2d(c).getImageData(0, 0, c.width, c.height).data;
  const out = new Uint8ClampedArray(c.width * c.height);
  for (let i = 0; i < out.length; i++) out[i] = a[i * 4 + 3];
  return out;
}

/** Build a white mask canvas from per-pixel alpha in [0,1]. */
function maskFromFloat(W: number, H: number, alpha: Float32Array): HTMLCanvasElement {
  const c = mk(W, H);
  const ctx = ctx2d(c);
  const img = ctx.createImageData(W, H);
  const d = img.data;
  for (let i = 0; i < alpha.length; i++) {
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255;
    d[i * 4 + 3] = Math.round(Math.max(0, Math.min(1, alpha[i])) * 255);
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Bilinear resample of a segmentation mask to the working resolution. */
function resample(src: Float32Array, sw: number, sh: number, W: number, H: number): Float32Array {
  if (sw === W && sh === H) return src.slice();
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const fy = ((y + 0.5) * sh) / H - 0.5;
    const y0 = Math.max(0, Math.floor(fy));
    const y1 = Math.min(sh - 1, y0 + 1);
    const ty = Math.min(1, Math.max(0, fy - y0));
    for (let x = 0; x < W; x++) {
      const fx = ((x + 0.5) * sw) / W - 0.5;
      const x0 = Math.max(0, Math.floor(fx));
      const x1 = Math.min(sw - 1, x0 + 1);
      const tx = Math.min(1, Math.max(0, fx - x0));
      const a = src[y0 * sw + x0] * (1 - tx) + src[y0 * sw + x1] * tx;
      const b = src[y1 * sw + x0] * (1 - tx) + src[y1 * sw + x1] * tx;
      out[y * W + x] = a * (1 - ty) + b * ty;
    }
  }
  return out;
}

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function alphaBBox(alpha: Uint8ClampedArray, W: number, H: number, threshold = 12): Box | null {
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      if (alpha[row + x] > threshold) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/**
 * Fill transparent holes with smoothly interpolated surrounding colors ("push-pull" inpainting):
 * repeatedly halve the image (alpha-weighted averaging), then composite back up.
 */
function pushPullFill(src: HTMLCanvasElement, fallback: string): HTMLCanvasElement {
  const levels: HTMLCanvasElement[] = [src];
  let cur = src;
  while (cur.width > 4 || cur.height > 4) {
    const n = mk(Math.ceil(cur.width / 2), Math.ceil(cur.height / 2));
    const c = ctx2d(n);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(cur, 0, 0, n.width, n.height);
    levels.push(n);
    cur = n;
  }
  let acc = mk(cur.width, cur.height);
  {
    const c = ctx2d(acc);
    c.fillStyle = fallback;
    c.fillRect(0, 0, acc.width, acc.height);
    c.drawImage(cur, 0, 0);
  }
  for (let i = levels.length - 2; i >= 0; i--) {
    const L = levels[i];
    const n = mk(L.width, L.height);
    const c = ctx2d(n);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(acc, 0, 0, L.width, L.height);
    c.drawImage(L, 0, 0);
    acc = n;
  }
  return acc;
}

// ---------------------------------------------------------------------------
// Extraction
// ---------------------------------------------------------------------------

/** Cut the region of `src` covered by `mask` into its own transparent canvas. */
function cut(src: HTMLCanvasElement, mask: HTMLCanvasElement): { canvas: HTMLCanvasElement; box: Box } | null {
  const W = src.width;
  const H = src.height;
  const box = alphaBBox(alphaOf(mask), W, H);
  if (!box) return null;
  const c = mk(box.w, box.h);
  const ctx = ctx2d(c);
  ctx.drawImage(src, -box.x, -box.y);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, -box.x, -box.y);
  return { canvas: c, box };
}

/** How much darker (25th percentile) the brow must be than the skin above it (median). */
const BROW_CONTRAST = 0.15;

function circlePoly(c: Point, r: number, n = 16): Point[] {
  return Array.from({ length: n }, (_, i) => ({
    x: c.x + r * Math.cos((i / n) * Math.PI * 2),
    y: c.y + r * Math.sin((i / n) * Math.PI * 2),
  }));
}

function inPoly(x: number, y: number, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Sorted luminance of pixels inside `poly` shifted vertically by `dy`. */
function sampleLum(
  px: Uint8ClampedArray,
  W: number,
  H: number,
  poly: Point[],
  dy: number,
  keep: (i: number) => boolean,
): number[] {
  const xs = poly.map((p) => p.x);
  const ys = poly.map((p) => p.y + dy);
  const out: number[] = [];
  for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(H - 1, Math.ceil(Math.max(...ys))); y++) {
    for (let x = Math.max(0, Math.floor(Math.min(...xs))); x <= Math.min(W - 1, Math.ceil(Math.max(...xs))); x++) {
      if (!inPoly(x + 0.5, y + 0.5 - dy, poly)) continue;
      const i = y * W + x;
      if (!keep(i)) continue;
      out.push(0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]);
    }
  }
  return out.sort((a, b) => a - b);
}

function rgb(r: number, g: number, b: number) {
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

/**
 * Detect the face in `photo` and split it into transparent pieces.
 * Ears and hair are only separate pieces when they are actually visible; hidden ears stay part of the face.
 * Throws FaceNotFoundError when no usable face is present.
 */
export async function extractPieces(photo: HTMLCanvasElement): Promise<PieceSet> {
  const { face, seg } = await loadModels();
  const W = photo.width;
  const H = photo.height;

  const det = face.detect(photo);
  if (!det.faceLandmarks?.length) throw new FaceNotFoundError();
  const lm: Point[] = det.faceLandmarks[0].map((p) => ({ x: p.x * W, y: p.y * H }));

  const segRes = seg.segment(photo);
  const masks = segRes.confidenceMasks;
  if (!masks || masks.length < 4) {
    segRes.close();
    throw new Error('segmentation failed');
  }
  const mw = masks[0].width;
  const mh = masks[0].height;
  const hair = resample(masks[1].getAsFloat32Array(), mw, mh, W, H);
  const bodySkin = resample(masks[2].getAsFloat32Array(), mw, mh, W, H);
  const faceSkin = resample(masks[3].getAsFloat32Array(), mw, mh, W, H);
  segRes.close();

  // Face metrics
  const oval = FACE_OVAL.map((i) => lm[i]);
  const xs = oval.map((p) => p.x);
  const ys = oval.map((p) => p.y);
  const fx0 = Math.min(...xs);
  const fx1 = Math.max(...xs);
  const fy0 = Math.min(...ys);
  const fy1 = Math.max(...ys);
  const fw = fx1 - fx0;
  const fh = fy1 - fy0;
  if (fw < 40 || fh < 40) throw new FaceNotFoundError();
  const faceCx = (fx0 + fx1) / 2;
  const faceCy = (fy0 + fy1) / 2;
  const blur = Math.max(2, fw * 0.025);

  // The stage is a square of side S around the face; the face is ~0.42 stage wide (same as the demo art).
  const S = fw * 2.4;
  const cropX = faceCx - S * 0.5;
  const cropY = faceCy - S * 0.56;

  const toPiece = (id: PieceId, canvas: HTMLCanvasElement, box: Box): Piece => ({
    id,
    canvas,
    url: canvas.toDataURL('image/png'),
    w: box.w / S,
    h: box.h / S,
    home: { x: (box.x + box.w / 2 - cropX) / S, y: (box.y + box.h / 2 - cropY) / S },
  });

  // --- Eyebrows, eyes, nose, mouth ---------------------------------------------------------
  const sideOf = (a: Point[], b: Point[]) => (centroid(a).x < centroid(b).x ? [a, b] : [b, a]);
  const [browCoreL, browCoreR] = sideOf(hull(BROW_A.map((i) => lm[i])), hull(BROW_B.map((i) => lm[i])));
  let browL = scalePoly(browCoreL, 1.15, 1.7);
  let browR = scalePoly(browCoreR, 1.15, 1.7);
  const [eyeL, eyeR] = sideOf(
    scalePoly(hull(EYE_A.map((i) => lm[i])), 1.45, 2.1),
    scalePoly(hull(EYE_B.map((i) => lm[i])), 1.45, 2.1),
  );
  const nosePoly = scalePoly(hull(NOSE.map((i) => lm[i])), 1.2, 1.12);
  const mouthPoly = scalePoly(hull(LIPS.map((i) => lm[i])), 1.3, 1.5);

  const pieces: PieceSet = {};
  const featureMasks: [PieceId, Point[]][] = [
    ['leftBrow', browL],
    ['rightBrow', browR],
    ['leftEye', eyeL],
    ['rightEye', eyeR],
    ['nose', nosePoly],
    ['mouth', mouthPoly],
  ];
  // Eyebrows are placed from the face shape, so they'd exist even when shaved off.
  // Only drop a brow piece when we're confident it's bare skin. Anything uncertain keeps the brow:
  // bangs over the brow, or the brow estimate drifting when it's hidden, must not delete it.
  const px = ctx2d(photo).getImageData(0, 0, W, H).data;
  const cleanSkin = (i: number) => hair[i] < 0.3 && faceSkin[i] > 0.5;
  const median = (a: number[]) => a[Math.floor(a.length * 0.5)];
  // Skin reference per side: a tall forehead band above that brow, with a gap so the brow itself
  // (even if the estimate drifted) doesn't leak in. Per side, because faces are often lit unevenly.
  // If bangs hide the forehead, fall back to the cheek on the same side.
  const skinRefFor = (core: Point[]) => {
    const xs = core.map((p) => p.x);
    const ys = core.map((p) => p.y);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const top = Math.min(...ys);
    const hb = Math.max(...ys) - top;
    const m = (x1 - x0) * 0.1;
    const band: Point[] = [
      { x: x0 + m, y: top - hb * 3.2 },
      { x: x1 - m, y: top - hb * 3.2 },
      { x: x1 - m, y: top - hb * 0.9 },
      { x: x0 + m, y: top - hb * 0.9 },
    ];
    // Bangs: stray dark strands often pass the "skin" test, so if the band is largely hair,
    // don't trust it at all and use the cheek instead.
    let bandTotal = 0;
    let bandHair = 0;
    sampleLum(px, W, H, band, 0, (i) => {
      bandTotal++;
      if (hair[i] > 0.4) bandHair++;
      return false;
    });
    const forehead = sampleLum(px, W, H, band, 0, cleanSkin);
    if (forehead.length >= 40 && bandHair / Math.max(1, bandTotal) < 0.3) return median(forehead);
    const cx = (x0 + x1) / 2;
    const cheek = Math.abs(lm[205].x - cx) < Math.abs(lm[425].x - cx) ? lm[205] : lm[425];
    const c = sampleLum(px, W, H, circlePoly(cheek, fw * 0.07), 0, cleanSkin);
    return c.length >= 20 ? median(c) : 0;
  };
  /** Returns whether the brow exists and a vertical correction for its position. */
  const findBrow = (core: Point[], id: PieceId): { present: boolean; dy: number } => {
    const ys = core.map((p) => p.y);
    const h = Math.max(...ys) - Math.min(...ys);
    const region = scalePoly(core, 1.05, 1.2);
    let total = 0;
    let hairy = 0;
    const inside = sampleLum(px, W, H, region, 0, (i) => {
      total++;
      if (hair[i] > 0.4) hairy++;
      return true;
    });
    if (inside.length < 20) return { present: true, dy: 0 }; // can't tell: keep it
    // Hair over or right above the brow (bangs) means the brow may just be hidden: keep it.
    const hairFrac = (dy: number) => {
      let t = 0;
      let n = 0;
      sampleLum(px, W, H, region, dy, (i) => {
        t++;
        if (hair[i] > 0.4) n++;
        return false;
      });
      return n / Math.max(1, t);
    };
    const hairNear = Math.max(hairy / total, hairFrac(-0.6 * h), hairFrac(-1.2 * h));
    if (hairNear > 0.15) {
      console.debug('[faceshuffle] brow', id, 'kept: hair nearby', hairNear.toFixed(2));
      return { present: true, dy: 0 };
    }
    const ref = skinRefFor(core);
    if (ref <= 0) return { present: true, dy: 0 };
    const contrast = (lums: number[]) => (ref - lums[Math.floor(lums.length * 0.25)]) / ref;
    const c0 = contrast(inside);
    console.debug('[faceshuffle] brow', id, 'contrast', c0.toFixed(3), 'hair', (hairy / total).toFixed(2));
    if (c0 > BROW_CONTRAST) return { present: true, dy: 0 };
    // When the brow is partly hidden the landmark estimate can drift onto bare skin.
    // Look a little higher (ignoring hair; lower would hit the eyelid crease) for the real brow and move the piece there.
    let best = { c: -1, dy: 0 };
    for (const k of [-1.4, -1.0, -0.6, -0.3]) {
      const lums = sampleLum(px, W, H, region, k * h, (i) => hair[i] < 0.5);
      if (lums.length < 20) continue;
      const c = contrast(lums);
      if (c > best.c) best = { c, dy: k * h };
    }
    console.debug('[faceshuffle] brow', id, 'search best', best.c.toFixed(3), 'at', (best.dy / h).toFixed(1), 'h');
    if (best.c > BROW_CONTRAST + 0.05) return { present: true, dy: best.dy };
    return { present: false, dy: 0 };
  };
  const browFixL = findBrow(browCoreL, 'leftBrow');
  const browFixR = findBrow(browCoreR, 'rightBrow');
  if (browFixL.dy) browL = browL.map((p) => ({ x: p.x, y: p.y + browFixL.dy }));
  if (browFixR.dy) browR = browR.map((p) => ({ x: p.x, y: p.y + browFixR.dy }));
  featureMasks[0][1] = browL;
  featureMasks[1][1] = browR;
  const hasBrow = { leftBrow: browFixL.present, rightBrow: browFixR.present };

  for (const [id, poly] of featureMasks) {
    if ((id === 'leftBrow' || id === 'rightBrow') && !hasBrow[id]) continue;
    const mask = featherPoly(W, H, poly, blur);
    if (id === 'leftEye' || id === 'rightEye') {
      // keep the eyebrow out of the eye piece
      const c = ctx2d(mask);
      c.globalCompositeOperation = 'destination-out';
      c.drawImage(featherPoly(W, H, id === 'leftEye' ? browL : browR, blur * 0.5), 0, 0);
    }
    const r = cut(photo, mask);
    if (!r) throw new FaceNotFoundError();
    pieces[id] = toPiece(id, r.canvas, r.box);
  }

  // --- Face base: oval + forehead skin, with features & bangs removed and filled with skin --
  // The landmark oval stops below the hairline, so add the forehead skin found by segmentation.
  const forehead = new Float32Array(W * H);
  {
    const x0 = Math.max(0, Math.floor(fx0 + fw * 0.04));
    const x1 = Math.min(W - 1, Math.ceil(fx1 - fw * 0.04));
    const y0 = Math.max(0, Math.floor(fy0 - fh * 0.75));
    const y1 = Math.min(H - 1, Math.ceil(faceCy));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * W + x;
        forehead[i] = smoothstep(0.35, 0.65, faceSkin[i]) * (1 - smoothstep(0.55, 0.85, hair[i]));
      }
    }
    // Grow the forehead a little so it tucks under the hair (no see-through seam at the hairline).
    // The grown part lands on hair pixels, which are holes and get filled with skin.
    const r = Math.max(2, Math.round(fw * 0.025));
    const tmp = new Float32Array(W * H);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        let m = 0;
        for (let k = Math.max(x0, x - r); k <= Math.min(x1, x + r); k++) m = Math.max(m, forehead[y * W + k]);
        tmp[y * W + x] = m;
      }
    }
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        let m = 0;
        for (let k = Math.max(y0, y - r); k <= Math.min(y1, y + r); k++) m = Math.max(m, tmp[k * W + x]);
        forehead[y * W + x] = m;
      }
    }
  }
  const ovalAlphaAt = (k: number) => alphaOf(featherPoly(W, H, scalePoly(oval, k), blur));
  const ovalWide = ovalAlphaAt(1.02);

  // --- Ears: skin outside the face, beside the cheeks --------------------------------------
  // A visible ear becomes its own piece; otherwise whatever is there stays attached to the face.
  const earExtra = new Float32Array(W * H);
  const sides: [PieceId, Point][] = lm[SIDE_A].x < lm[SIDE_B].x
    ? [['leftEar', lm[SIDE_A]], ['rightEar', lm[SIDE_B]]]
    : [['leftEar', lm[SIDE_B]], ['rightEar', lm[SIDE_A]]];
  for (const [id, p] of sides) {
    const isLeft = id === 'leftEar';
    const x0 = Math.max(0, Math.floor(isLeft ? p.x - fw * 0.32 : p.x - fw * 0.04));
    const x1 = Math.min(W - 1, Math.ceil(isLeft ? p.x + fw * 0.04 : p.x + fw * 0.32));
    const y0 = Math.max(0, Math.floor(p.y - fh * 0.3));
    const y1 = Math.min(H - 1, Math.ceil(p.y + fh * 0.22));
    const a = new Float32Array(W * H);
    let area = 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * W + x;
        const v =
          smoothstep(0.35, 0.7, Math.max(faceSkin[i], bodySkin[i])) *
          (1 - smoothstep(0.3, 0.6, hair[i])) *
          (1 - Math.max(ovalWide[i] / 255, forehead[i]));
        a[i] = v;
        area += v;
      }
    }
    const r = area > fw * fh * 0.006 ? cut(photo, maskFromFloat(W, H, a)) : null;
    if (r && r.box.h > fh * 0.12) {
      pieces[id] = toPiece(id, r.canvas, r.box);
    } else {
      for (let i = 0; i < a.length; i++) if (a[i] > earExtra[i]) earExtra[i] = a[i];
    }
  }

  const regionMask = (ovalScale: number) => {
    const o = ovalAlphaAt(ovalScale);
    const f = new Float32Array(W * H);
    for (let i = 0; i < f.length; i++) f[i] = Math.max(o[i] / 255, forehead[i], earExtra[i]);
    return maskFromFloat(W, H, f);
  };
  const faceMask = regionMask(1.02);
  const faceAlpha = alphaOf(faceMask);

  const holes = mk(W, H);
  {
    const c = ctx2d(holes);
    const grow: Record<string, [number, number]> = {
      leftBrow: [1.15, 1.4],
      rightBrow: [1.15, 1.4],
      leftEye: [1.15, 1.2],
      rightEye: [1.15, 1.2],
      nose: [1.3, 1.12],
      mouth: [1.25, 1.45],
    };
    for (const [id, poly] of featureMasks) {
      c.drawImage(featherPoly(W, H, scalePoly(poly, ...grow[id]), blur * 2.5), 0, 0);
    }
    // One soft blob over the whole eyes-nose-mouth area wipes out folds and shadows too,
    // giving the classic blank fukuwarai face.
    const center = hull(featureMasks.flatMap(([, poly]) => poly));
    c.drawImage(featherPoly(W, H, scalePoly(center, 1.1, 1.02), blur * 4), 0, 0);
    const hairInFace = new Float32Array(W * H);
    for (let i = 0; i < hairInFace.length; i++) hairInFace[i] = smoothstep(0.3, 0.6, hair[i]) * (faceAlpha[i] / 255);
    c.drawImage(maskFromFloat(W, H, hairInFace), 0, 0);
  }
  const holeAlpha = alphaOf(holes);

  // Average skin color from clean face pixels
  let sr = 0;
  let sg = 0;
  let sb = 0;
  let sn = 0;
  for (let i = 0; i < W * H; i += 3) {
    if (faceAlpha[i] > 200 && holeAlpha[i] < 10 && faceSkin[i] > 0.6) {
      sr += px[i * 4];
      sg += px[i * 4 + 1];
      sb += px[i * 4 + 2];
      sn++;
    }
  }
  const skin = sn > 50 ? rgb(sr / sn, sg / sn, sb / sn) : '#e9bf9a';

  {
    // Work only in the face's neighbourhood for speed.
    const pad = Math.round(fw * 0.36);
    const bx = Math.max(0, Math.floor(fx0) - pad);
    const by = Math.max(0, Math.floor(fy0 - fh * 0.75));
    const bw = Math.min(W, Math.ceil(fx1) + pad) - bx;
    const bh = Math.min(H, Math.ceil(fy1) + pad) - by;
    const holed = mk(bw, bh);
    const c = ctx2d(holed);
    c.drawImage(photo, -bx, -by);
    c.globalCompositeOperation = 'destination-out';
    c.drawImage(holes, -bx, -by);
    // also drop everything outside the face so background doesn't bleed into the fill
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(regionMask(0.97), -bx, -by);
    const filled = pushPullFill(holed, skin);
    const fc = ctx2d(filled);
    // Add a little skin grain so the filled area doesn't look like plastic.
    {
      const img = fc.getImageData(0, 0, bw, bh);
      const d = img.data;
      for (let y = 0; y < bh; y++) {
        for (let x = 0; x < bw; x++) {
          const ha = holeAlpha[(y + by) * W + (x + bx)] / 255;
          if (ha <= 0) continue;
          const n = (Math.random() - 0.5) * 14 * ha;
          const i = (y * bw + x) * 4;
          d[i] += n;
          d[i + 1] += n;
          d[i + 2] += n;
        }
      }
      fc.putImageData(img, 0, 0);
    }
    fc.globalCompositeOperation = 'destination-in';
    fc.drawImage(faceMask, -bx, -by);
    const box = alphaBBox(alphaOf(filled), bw, bh);
    if (!box) throw new FaceNotFoundError();
    const out = mk(box.w, box.h);
    ctx2d(out).drawImage(filled, -box.x, -box.y);
    pieces.face = toPiece('face', out, { x: box.x + bx, y: box.y + by, w: box.w, h: box.h });
  }

  // --- Hair ------------------------------------------------------------------------------
  {
    const a = new Float32Array(W * H);
    let area = 0;
    for (let i = 0; i < a.length; i++) {
      const v = smoothstep(0.3, 0.7, hair[i]);
      a[i] = v;
      area += v;
    }
    // No visible hair (e.g. shaved head) simply means no hair piece.
    if (area > fw * fh * 0.03) {
      const r = cut(photo, maskFromFloat(W, H, a));
      if (r) pieces.hair = toPiece('hair', r.canvas, r.box);
    }
  }

  return pieces;
}
