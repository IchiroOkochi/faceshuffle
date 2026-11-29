import type { Piece, PieceId, PieceSet } from './types';

/** Pixels per stage unit for generated illustration pieces. */
const RES = 900;

const SKIN = '#f6cfa8';
const SKIN_SHADE = '#e2a982';
const LINE = '#4a2c1d';

function makePiece(
  id: PieceId,
  w: number,
  h: number,
  home: { x: number; y: number },
  draw: (ctx: CanvasRenderingContext2D, W: number, H: number) => void,
): Piece {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * RES);
  canvas.height = Math.round(h * RES);
  const ctx = canvas.getContext('2d')!;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  draw(ctx, canvas.width, canvas.height);
  return { id, canvas, url: canvas.toDataURL('image/png'), w, h, home };
}

function brow(ctx: CanvasRenderingContext2D, W: number, H: number, flip: boolean) {
  ctx.save();
  if (flip) {
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
  }
  ctx.strokeStyle = LINE;
  ctx.lineWidth = H * 0.32;
  ctx.beginPath();
  ctx.moveTo(W * 0.12, H * 0.8);
  ctx.quadraticCurveTo(W * 0.5, H * 0.05, W * 0.9, H * 0.55);
  ctx.stroke();
  ctx.restore();
}

function eye(ctx: CanvasRenderingContext2D, W: number, H: number, flip: boolean) {
  ctx.save();
  if (flip) {
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
  }
  // white
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = LINE;
  ctx.lineWidth = H * 0.08;
  ctx.beginPath();
  ctx.ellipse(W * 0.5, H * 0.5, W * 0.4, H * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // iris
  ctx.fillStyle = '#3b2416';
  ctx.beginPath();
  ctx.arc(W * 0.52, H * 0.5, H * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(W * 0.58, H * 0.4, H * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function ear(ctx: CanvasRenderingContext2D, W: number, H: number, flip: boolean) {
  ctx.save();
  if (flip) {
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
  }
  ctx.fillStyle = SKIN;
  ctx.strokeStyle = SKIN_SHADE;
  ctx.lineWidth = W * 0.08;
  ctx.beginPath();
  ctx.ellipse(W * 0.5, H * 0.5, W * 0.42, H * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W * 0.55, H * 0.45, W * 0.22, Math.PI * 0.8, Math.PI * 2.1);
  ctx.stroke();
  ctx.restore();
}

/** Illustrated pieces used for the no-camera demo mode. */
export function createDemoPieces(): PieceSet {
  return {
    face: makePiece('face', 0.42, 0.54, { x: 0.5, y: 0.56 }, (ctx, W, H) => {
      ctx.fillStyle = SKIN;
      ctx.beginPath();
      ctx.ellipse(W / 2, H / 2, W * 0.48, H * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,120,120,0.25)';
      for (const cx of [0.22, 0.78]) {
        ctx.beginPath();
        ctx.ellipse(W * cx, H * 0.66, W * 0.09, H * 0.05, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }),
    leftBrow: makePiece('leftBrow', 0.1, 0.035, { x: 0.42, y: 0.47 }, (c, W, H) => brow(c, W, H, false)),
    rightBrow: makePiece('rightBrow', 0.1, 0.035, { x: 0.58, y: 0.47 }, (c, W, H) => brow(c, W, H, true)),
    leftEye: makePiece('leftEye', 0.1, 0.055, { x: 0.42, y: 0.515 }, (c, W, H) => eye(c, W, H, false)),
    rightEye: makePiece('rightEye', 0.1, 0.055, { x: 0.58, y: 0.515 }, (c, W, H) => eye(c, W, H, true)),
    nose: makePiece('nose', 0.07, 0.1, { x: 0.5, y: 0.59 }, (ctx, W, H) => {
      ctx.strokeStyle = SKIN_SHADE;
      ctx.lineWidth = W * 0.1;
      ctx.beginPath();
      ctx.moveTo(W * 0.5, H * 0.08);
      ctx.quadraticCurveTo(W * 0.35, H * 0.6, W * 0.3, H * 0.75);
      ctx.quadraticCurveTo(W * 0.5, H * 0.95, W * 0.72, H * 0.78);
      ctx.stroke();
    }),
    mouth: makePiece('mouth', 0.14, 0.07, { x: 0.5, y: 0.69 }, (ctx, W, H) => {
      ctx.fillStyle = '#c94a4a';
      ctx.strokeStyle = '#8f2c2c';
      ctx.lineWidth = H * 0.08;
      ctx.beginPath();
      ctx.moveTo(W * 0.08, H * 0.3);
      ctx.quadraticCurveTo(W * 0.5, H * 0.45, W * 0.92, H * 0.3);
      ctx.quadraticCurveTo(W * 0.5, H * 1.1, W * 0.08, H * 0.3);
      ctx.fill();
      ctx.stroke();
    }),
    leftEar: makePiece('leftEar', 0.07, 0.12, { x: 0.285, y: 0.56 }, (c, W, H) => ear(c, W, H, false)),
    rightEar: makePiece('rightEar', 0.07, 0.12, { x: 0.715, y: 0.56 }, (c, W, H) => ear(c, W, H, true)),
    hair: makePiece('hair', 0.5, 0.3, { x: 0.5, y: 0.37 }, (ctx, W, H) => {
      ctx.fillStyle = '#2b1a12';
      ctx.beginPath();
      ctx.moveTo(W * 0.04, H * 0.98);
      ctx.bezierCurveTo(W * -0.04, H * 0.2, W * 0.3, H * 0.0, W * 0.5, H * 0.02);
      ctx.bezierCurveTo(W * 0.75, H * 0.0, W * 1.04, H * 0.2, W * 0.96, H * 0.98);
      ctx.bezierCurveTo(W * 0.9, H * 0.6, W * 0.8, H * 0.5, W * 0.62, H * 0.52);
      ctx.quadraticCurveTo(W * 0.5, H * 0.75, W * 0.38, H * 0.5);
      ctx.bezierCurveTo(W * 0.2, H * 0.5, W * 0.1, H * 0.6, W * 0.04, H * 0.98);
      ctx.fill();
    }),
  };
}
