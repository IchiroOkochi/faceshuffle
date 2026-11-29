import { useState } from 'react';
import { createDemoPieces } from './demoPieces';
import { LAYER_ORDER, type PieceId, type PieceSet, type Point } from './types';

/**
 * "How to play" cards. Each picture is a live miniature of the real game screen,
 * built from the illustration pieces (no real person's photo).
 */

type Pos = Partial<Record<PieceId, Point>>;

// A deliberately silly result for the "reveal" card.
const JUMBLED: Pos = {
  face: { x: 0.44, y: 0.58 },
  leftBrow: { x: 0.64, y: 0.36 },
  rightBrow: { x: 0.47, y: 0.73 },
  leftEye: { x: 0.6, y: 0.62 },
  rightEye: { x: 0.33, y: 0.44 },
  nose: { x: 0.66, y: 0.5 },
  mouth: { x: 0.38, y: 0.4 },
  leftEar: { x: 0.72, y: 0.67 },
  rightEar: { x: 0.24, y: 0.6 },
  hair: { x: 0.56, y: 0.77 },
};

function At(props: { piece?: PieceSet[PieceId]; at?: Point; className?: string }) {
  const p = props.piece;
  if (!p) return null;
  const at = props.at ?? p.home;
  return (
    <img
      className={`piece ${props.className ?? ''}`}
      src={p.url}
      alt=""
      draggable={false}
      style={{
        left: `${(at.x - p.w / 2) * 100}%`,
        top: `${(at.y - p.h / 2) * 100}%`,
        width: `${p.w * 100}%`,
        height: `${p.h * 100}%`,
      }}
    />
  );
}

function Mini(props: { pieces: PieceSet; ids?: PieceId[]; pos?: Pos; className?: string; children?: React.ReactNode }) {
  const ids = props.ids ?? LAYER_ORDER;
  return (
    <div className={`mini-stage ${props.className ?? ''}`}>
      <div className="mini-zoom">
        {ids.map((id) => (
          <At key={id} piece={props.pieces[id]} at={props.pos?.[id]} />
        ))}
        {props.children}
      </div>
    </div>
  );
}

function Finger() {
  return <span className="finger" aria-hidden />;
}

export function HowTo() {
  const [pieces] = useState(createDemoPieces);
  const cards: { title: string; text: string; pic: React.ReactNode }[] = [
    {
      title: '顔を撮る',
      text: '正面を向いて、明るいところで撮影。写真を選んでもOK。',
      pic: (
        <div className="mini-phone camera-mini">
          <div className="mini-viewfinder">
            <Mini pieces={pieces} className="dark" />
            <span className="mini-guide" />
          </div>
          <span className="mini-shutter" />
        </div>
      ),
    },
    {
      title: '1つずつ置く',
      text: 'パーツが1つずつ出てくるので、指で好きな場所へ。',
      pic: (
        <div className="mini-phone">
          <span className="mini-label">口を置こう</span>
          <Mini pieces={pieces} ids={[]} className="close">
            <div className="drag-demo">
              <At piece={pieces.mouth} at={{ x: 0.5, y: 0.6 }} />
              <span className="finger-at" style={{ left: '57%', top: '65%' }}>
                <Finger />
              </span>
            </div>
          </Mini>
          <span className="mini-btn">次へ</span>
        </div>
      ),
    },
    {
      title: '置いたら消える',
      text: '置いたパーツは見えなくなる。記憶とカンが頼り！',
      pic: (
        <div className="mini-phone">
          <span className="mini-label">鼻を置こう</span>
          <Mini pieces={pieces} ids={[]} className="close">
            <At piece={pieces.mouth} at={{ x: 0.4, y: 0.42 }} className="vanish-old" />
            <At piece={pieces.nose} at={{ x: 0.5, y: 0.55 }} className="vanish-new" />
          </Mini>
          <span className="mini-btn pulse">次へ</span>
        </div>
      ),
    },
    {
      title: 'いっせいに登場',
      text: '全部置いたら3・2・1で答え合わせ。どんな顔になった？',
      pic: (
        <div className="mini-phone">
          <span className="mini-label">できあがり！</span>
          <Mini pieces={pieces} pos={JUMBLED} className="wide">
            <span className="mini-confetti" />
          </Mini>
          <span className="mini-btn ghost">正解を見る</span>
        </div>
      ),
    },
    {
      title: '正解と見比べる',
      text: '本当の顔と見比べて大笑い。画像を保存してシェアも。',
      pic: (
        <div className="mini-phone">
          <span className="mini-label">正解はこちら</span>
          <Mini pieces={pieces} />
          <span className="mini-btn">画像を保存</span>
        </div>
      ),
    },
  ];

  return (
    <section className="howto-section" aria-labelledby="howto-title">
      <h2 id="howto-title">あそびかた</h2>
      <div className="howto-cards">
        {cards.map((c, i) => (
          <article className="howto-card" key={c.title}>
            {c.pic}
            <h3>
              <span className="step-num">{i + 1}</span>
              {c.title}
            </h3>
            <p>{c.text}</p>
          </article>
        ))}
      </div>
      <p className="swipe-hint">← 横にスワイプ →</p>
    </section>
  );
}
