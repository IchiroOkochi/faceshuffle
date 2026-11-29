export type PieceId =
  | 'face'
  | 'leftBrow'
  | 'rightBrow'
  | 'leftEye'
  | 'rightEye'
  | 'nose'
  | 'mouth'
  | 'leftEar'
  | 'rightEar'
  | 'hair';

/** Placement order (also the order the player sees them). Missing pieces are skipped. */
export const PIECE_ORDER: PieceId[] = [
  'face',
  'leftBrow',
  'rightBrow',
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
  'leftBrow',
  'rightBrow',
  'leftEye',
  'rightEye',
  'mouth',
];

/** [kanji, reading] segments, rendered with furigana. "左/右" = as seen on screen. */
export type RubyText = [string, string][];

export const PIECE_RUBY: Record<PieceId, RubyText> = {
  face: [['輪郭', 'りんかく']],
  leftBrow: [['左', 'ひだり'], ['眉', 'まゆ']],
  rightBrow: [['右', 'みぎ'], ['眉', 'まゆ']],
  leftEye: [['左', 'ひだり'], ['目', 'め']],
  rightEye: [['右', 'みぎ'], ['目', 'め']],
  nose: [['鼻', 'はな']],
  mouth: [['口', 'くち']],
  leftEar: [['左', 'ひだり'], ['耳', 'みみ']],
  rightEar: [['右', 'みぎ'], ['耳', 'みみ']],
  hair: [['髪', 'かみ']],
};

export const PIECE_LABEL = Object.fromEntries(
  Object.entries(PIECE_RUBY).map(([id, parts]) => [id, parts.map(([k]) => k).join('')]),
) as Record<PieceId, string>;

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

/** Ears and hair may be absent (hidden ears stay part of the face). */
export type PieceSet = Partial<Record<PieceId, Piece>>;
