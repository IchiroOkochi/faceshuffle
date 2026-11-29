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

// Sarcastic one-liners; one is picked at random so replays stay fresh.
const COMMENTS: [number, string[]][] = [
  [90, ['…で、ズルしました？', '福笑いの意味、わかってます？', '正解しすぎてつまらない', '本人より本人']],
  [75, ['親戚にはいそう', '遠目なら本人', 'パスポートは通らない顔', '本人…のいとこ？']],
  [50, ['どちら様ですか？', 'お母さんでも気づかない', '本人が見たら泣く', 'なんとなく人類']],
  [25, ['これは…人間？', '新種の生き物ですね', '顔のパーツが迷子です', '似顔絵なら事件は迷宮入り']],
  [0, ['もはや現代アート', '人類への挑戦状', '顔とは何かを考えさせられる', 'ピカソも二度見']],
];

function rankFor(p: number): string {
  const list = COMMENTS.find(([min]) => p >= min)![1];
  return list[Math.floor(Math.random() * list.length)];
}
