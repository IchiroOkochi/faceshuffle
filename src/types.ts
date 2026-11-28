export type PieceId =
  | 'face'
  | 'leftEye'
  | 'rightEye'
  | 'nose'
  | 'mouth'
  | 'leftEar'
  | 'rightEar'
  | 'hair';

/** Placement order (also the order the player sees them). */
export const PIECE_ORDER: PieceId[] = [
  'face',
  'leftEye',
  'rightEye',
  'nose',
  'mouth',
  'leftEar',
  'rightEar',
  'hair',
];

/** Draw order at reveal (back to front). */
export const LAYER_ORDER: PieceId[] = [
  'leftEar',
  'rightEar',
  'face',
  'hair',
  'nose',
  'leftEye',
  'rightEye',
  'mouth',
];

export const PIECE_LABEL: Record<PieceId, string> = {
  face: '輪郭',
  leftEye: '目（画面の左）',
  rightEye: '目（画面の右）',
  nose: '鼻',
  mouth: '口',
  leftEar: '耳（画面の左）',
  rightEar: '耳（画面の右）',
  hair: '髪',
};

export interface Point {
  x: number;
  y: number;
}

/**
 * One draggable piece. All sizes/positions are normalized to the square stage:
 * 1.0 == stage width. Positions are the piece's center.
 */
export interface Piece {
  id: PieceId;
  canvas: HTMLCanvasElement;
  url: string;
  w: number;
  h: number;
  /** Where the piece sits in the real face ("正解"). */
  home: Point;
}

export type PieceSet = Record<PieceId, Piece>;
