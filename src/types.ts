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

/** [text, reading] segments, rendered with furigana (empty reading = plain text). */
export type RubyText = [string, string][];

const PART: Record<PieceId, [string, string]> = {
  face: ['輪郭', 'りんかく'],
  leftBrow: ['眉', 'まゆ'],
  rightBrow: ['眉', 'まゆ'],
  leftEye: ['目', 'め'],
  rightEye: ['目', 'め'],
  nose: ['鼻', 'はな'],
  mouth: ['口', 'くち'],
  leftEar: ['耳', 'みみ'],
  rightEar: ['耳', 'みみ'],
  hair: ['髪', 'かみ'],
};

/** Which side of the SCREEN a piece id is on (ids are screen-based). */
const SCREEN_SIDE: Partial<Record<PieceId, 'L' | 'R'>> = {
  leftBrow: 'L',
  rightBrow: 'R',
  leftEye: 'L',
  rightEye: 'R',
  leftEar: 'L',
  rightEar: 'R',
};

const SIDE_RUBY = { L: ['左', 'ひだり'], R: ['右', 'みぎ'] } as const;

export interface PieceName {
  /** e.g. 右目 — the person's own side */
  main: RubyText;
  /** e.g. （向かって左） — which side it is on screen */
  note?: RubyText;
}

/**
 * Name a piece from the person's point of view, plus where it sits on screen.
 * In a normal photo the person's right eye is on the viewer's left.
 * A mirrored selfie (like our camera preview) flips that.
 */
export function pieceName(id: PieceId, mirrored: boolean): PieceName {
  const part = PART[id];
  const screen = SCREEN_SIDE[id];
  if (!screen) return { main: [part] };
  const person = (screen === 'L') !== mirrored ? 'R' : 'L';
  return {
    main: [[...SIDE_RUBY[person]], part],
    note: [['（', ''], ['向', 'む'], ['かって', ''], [...SIDE_RUBY[screen]], ['）', '']],
  };
}

export function pieceLabel(id: PieceId, mirrored: boolean): string {
  const n = pieceName(id, mirrored);
  return [...n.main, ...(n.note ?? [])].map(([k]) => k).join('');
}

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
