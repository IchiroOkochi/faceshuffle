import { PIECE_ORDER, type PieceId, type PieceSet, type Point } from './types';

export interface Score {
  /** 0–100 */
  percent: number;
  best: PieceId;
  worst: PieceId;
  rank: string;
}

/**
 * How close the placement is to the real face.
 * Shifting the whole face doesn't matter: the average offset of all pieces is removed first,
 * so only the parts' positions relative to each other count.
 */
export function scorePlacement(pieces: PieceSet, positions: Partial<Record<PieceId, Point>>): Score {
  const ids = PIECE_ORDER.filter((id) => pieces[id]);
  const faceW = pieces.face?.w ?? 0.42;
  const diffs = ids.map((id) => {
    const p = pieces[id]!;
    const at = positions[id] ?? p.home;
    return { id, dx: at.x - p.home.x, dy: at.y - p.home.y };
  });
  const tx = diffs.reduce((a, d) => a + d.dx, 0) / diffs.length;
  const ty = diffs.reduce((a, d) => a + d.dy, 0) / diffs.length;
  const per = diffs.map((d) => {
    // error in "face widths": 0.1 = a tenth of the face off
    const e = Math.hypot(d.dx - tx, d.dy - ty) / faceW;
    return { id: d.id, e, s: Math.exp(-((e / 0.2) ** 2)) };
  });
  const percent = Math.round((100 * per.reduce((a, p) => a + p.s, 0)) / per.length);
  const sorted = [...per].sort((a, b) => a.e - b.e);
  return { percent, best: sorted[0].id, worst: sorted[sorted.length - 1].id, rank: rankFor(percent) };
}

function rankFor(p: number): string {
  if (p >= 90) return '神の手！ほぼ本人';
  if (p >= 75) return 'おしい！かなりそっくり';
  if (p >= 50) return 'なかなかの福顔';
  if (p >= 25) return 'えっ、だれ…？';
  return '大爆笑の芸術作品';
}
