import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { createDemoPieces } from './demoPieces';
import { HowTo } from './howto';
import { scorePlacement, type Score } from './score';
import { Icon, Logo } from './icons';
import { extractPieces, FaceNotFoundError, loadModels, prepareImage } from './extract';
import { buzz, isMuted, setMuted, sfx, startBgm, stopBgm, unlockAudio } from './sound';
import { LAYER_ORDER, PIECE_ORDER, pieceLabel, pieceName, type RubyText, type Piece, type PieceId, type PieceSet, type Point } from './types';

type Positions = Partial<Record<PieceId, Point>>;

type Screen =
  | { kind: 'home'; error?: string }
  | { kind: 'camera' }
  | { kind: 'processing' }
  | { kind: 'placing'; pieces: PieceSet }
  | { kind: 'reveal'; pieces: PieceSet; positions: Positions };

export default function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'home' });
  const fileRef = useRef<HTMLInputElement>(null);
  const captureRef = useRef<HTMLInputElement>(null);

  // Warm up the face models in the background so processing feels quick.
  useEffect(() => {
    loadModels().catch(() => {});
    // Audio can only start after a user gesture (iOS).
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { capture: true });
    return () => window.removeEventListener('pointerdown', unlock, { capture: true });
  }, []);

  const process = useCallback(async (source: Blob | HTMLCanvasElement) => {
    setScreen({ kind: 'processing' });
    // let the loading screen paint before heavy work
    await new Promise((r) => setTimeout(r, 50));
    try {
      const photo = await prepareImage(source);
      const pieces = await extractPieces(photo);
      setScreen({ kind: 'placing', pieces });
    } catch (e) {
      console.error(e);
      const error =
        e instanceof FaceNotFoundError
          ? '顔が見つかりませんでした。正面を向いた、明るい写真でもう一度試してください。'
          : 'うまく処理できませんでした。通信状況を確認して、もう一度試してください。';
      setScreen({ kind: 'home', error });
    }
  }, []);

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) process(f);
  };

  return (
    <div className="app">
      <MuteButton />
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
      <input ref={captureRef} type="file" accept="image/*" capture="user" hidden onChange={onFile} />

      {screen.kind === 'home' && (
        <Home
          error={screen.error}
          onCamera={() => setScreen({ kind: 'camera' })}
          onPick={() => fileRef.current?.click()}
          onDemo={() => setScreen({ kind: 'placing', pieces: createDemoPieces() })}
        />
      )}
      {screen.kind === 'camera' && (
        <Camera
          onCapture={(c) => process(c)}
          onCancel={() => setScreen({ kind: 'home' })}
          onUnavailable={() => {
            setScreen({ kind: 'home' });
            captureRef.current?.click();
          }}
        />
      )}
      {screen.kind === 'processing' && <Processing />}
      {screen.kind === 'placing' && (
        <Placement
          pieces={screen.pieces}
          onDone={(positions) => setScreen({ kind: 'reveal', pieces: screen.pieces, positions })}
          onQuit={() => setScreen({ kind: 'home' })}
        />
      )}
      {screen.kind === 'reveal' && (
        <Reveal
          pieces={screen.pieces}
          positions={screen.positions}
          onReplay={() => setScreen({ kind: 'placing', pieces: screen.pieces })}
          onNew={() => setScreen({ kind: 'home' })}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function MuteButton() {
  const [m, setM] = useState(isMuted());
  return (
    <button
      className="mute"
      aria-label={m ? '音をオンにする' : '音をオフにする'}
      onClick={() => {
        setMuted(!m);
        setM(!m);
      }}
    >
      <Icon name={m ? 'mute' : 'volume'} />
    </button>
  );
}

// ---------------------------------------------------------------------------

function Home(props: { error?: string; onCamera: () => void; onPick: () => void; onDemo: () => void }) {
  const canShareLink = typeof navigator.share === 'function';
  return (
    <main className="home">
      <Logo />
      <h1>
        FaceShuffle
        <small>ふくわらい</small>
      </h1>
      <p className="lead">
        顔写真がバラバラのパーツに。
        <br />
        見えないまま並べて、最後に答え合わせ！
      </p>
      {props.error && <p className="error">{props.error}</p>}
      <div className="buttons">
        <button className="btn primary" onClick={props.onCamera}>
          <Icon name="camera" />
          カメラで撮る
        </button>
        <button className="btn" onClick={props.onPick}>
          <Icon name="image" />
          写真を選ぶ
        </button>
        <button className="btn ghost" onClick={props.onDemo}>
          <Icon name="sparkle" />
          イラストで試す
        </button>
      </div>
      <HowTo />
      <Tips />
      <p className="note">
        写真はこの端末の中だけで処理され、どこにもアップロードされません。本人や許可をもらった人の写真で遊んでください。
      </p>
      {canShareLink && (
        <button
          className="link"
          onClick={() => navigator.share({ title: 'FaceShuffle — ふくわらい', url: location.href }).catch(() => {})}
        >
          <Icon name="link" size={18} />
          このゲームを友達に送る
        </button>
      )}
    </main>
  );
}

/** Caution: recognition isn't perfect, plus what to try. */
function Tips() {
  return (
    <section className="tips" aria-labelledby="tips-title">
      <h2 id="tips-title">
        <Icon name="info" size={20} />
        うまく認識されないことがあります
      </h2>
      <p>
        写真によっては、眉・耳・髪などのパーツが見つからなかったり、形がずれたりします。見つからなかったパーツは、その番がとばされます（耳は輪郭とセットになります）。
      </p>
      <h3>うまくいかないときは</h3>
      <ul>
        <li>正面を向いて、顔全体を枠に入れる</li>
        <li>明るい場所で、顔に影がかからないようにする</li>
        <li>前髪を上げて、おでこと眉を出す</li>
        <li>メガネ・帽子・マスクは外す</li>
        <li>髪を耳にかけると、耳もパーツになる</li>
        <li>それでもダメなら、別の写真で試す</li>
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------

function Camera(props: { onCapture: (c: HTMLCanvasElement) => void; onCancel: () => void; onUnavailable: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const unavailableRef = useRef(props.onUnavailable);
  unavailableRef.current = props.onUnavailable;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera api');
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 1280 } },
          audio: false,
        });
        if (cancelled) return;
        const v = videoRef.current!;
        v.srcObject = stream;
        await v.play();
        setReady(true);
      } catch (e) {
        console.warn(e);
        if (!cancelled) unavailableRef.current();
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const shoot = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const ctx = c.getContext('2d')!;
    // mirror so the photo matches the preview the player saw
    ctx.translate(c.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(v, 0, 0);
    props.onCapture(c);
  };

  return (
    <main className="camera">
      <div className="viewfinder">
        <video ref={videoRef} playsInline muted />
        <div className="face-guide" />
        {!ready && <div className="camera-wait">カメラを起動中…</div>}
      </div>
      <p className="hint">
        顔を枠に合わせて、正面を向いてください
        <br />
        <small>前髪を上げて、明るい場所で撮るとうまくいきやすいです</small>
      </p>
      <div className="camera-bar">
        <button className="btn small ghost" onClick={props.onCancel}>
          <Icon name="back" size={18} />
          戻る
        </button>
        <button className="shutter" onClick={shoot} disabled={!ready} aria-label="撮影" />
        <span className="spacer" />
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------

function Processing() {
  return (
    <main className="processing">
      <div className="spinner" />
      <p>顔をパーツに分けています…</p>
      <p className="note">はじめての時は、準備に少し時間がかかります</p>
    </main>
  );
}

// ---------------------------------------------------------------------------

function PieceImg(props: {
  piece: Piece;
  pos: Point;
  className?: string;
  style?: React.CSSProperties;
  onPointerDown?: (e: React.PointerEvent<HTMLImageElement>) => void;
}) {
  const { piece, pos } = props;
  return (
    <img
      className={`piece ${props.className ?? ''}`}
      src={piece.url}
      alt={pieceLabel(piece.id)}
      draggable={false}
      onPointerDown={props.onPointerDown}
      style={{
        left: `${(pos.x - piece.w / 2) * 100}%`,
        top: `${(pos.y - piece.h / 2) * 100}%`,
        width: `${piece.w * 100}%`,
        height: `${piece.h * 100}%`,
        ...props.style,
      }}
    />
  );
}

const START: Point = { x: 0.5, y: 0.5 };

function Placement(props: { pieces: PieceSet; onDone: (p: Positions) => void; onQuit: () => void }) {
  const [step, setStep] = useState(0);
  const [pos, setPos] = useState<Point>(START);
  const [saved, setSaved] = useState<Positions>({});
  const [moved, setMoved] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; dx: number; dy: number } | null>(null);

  const [puff, setPuff] = useState<{ x: number; y: number; key: number } | null>(null);
  const order = PIECE_ORDER.filter((p) => props.pieces[p]);
  const id = order[step];
  const piece = props.pieces[id]!;
  const isLast = step === order.length - 1;

  useEffect(() => {
    startBgm();
    return () => stopBgm();
  }, []);

  const toStage = (e: React.PointerEvent) => {
    const r = stageRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.width };
  };

  const onDown = (e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault();
    const p = toStage(e);
    // Grabbing the piece keeps the finger offset; tapping empty canvas jumps the piece there.
    const onPiece = e.target instanceof HTMLImageElement;
    drag.current = { id: e.pointerId, dx: onPiece ? pos.x - p.x : 0, dy: onPiece ? pos.y - p.y : 0 };
    stageRef.current!.setPointerCapture(e.pointerId);
    sfx.tap();
    if (!onPiece) {
      setPos(clamp(p));
      setMoved(true);
    }
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const p = toStage(e);
    setPos(clamp({ x: p.x + d.dx, y: p.y + d.dy }));
    setMoved(true);
  };
  const onUp = (e: React.PointerEvent) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };

  const next = () => {
    const all = { ...saved, [id]: pos };
    sfx.place();
    buzz(12);
    if (isLast) {
      props.onDone(all);
      return;
    }
    setSaved(all);
    setPuff({ ...pos, key: step });
    setStep(step + 1);
    setPos(START);
    setMoved(false);
  };

  return (
    <main className="placing">
      <header className="bar">
        <button className="btn small ghost" onClick={props.onQuit}>
          やめる
        </button>
        <div className="progress">
          {order.map((p, i) => (
            <span key={p} className={i < step ? 'dot done' : i === step ? 'dot now' : 'dot'} />
          ))}
        </div>
        <span className="count">
          {step + 1}/{order.length}
        </span>
      </header>
      <h2 className="piece-title">
        <span>
          <Ruby text={pieceName(id).main} />
        </span>
        {pieceName(id).note && (
          <small className="side-note">
            <Ruby text={pieceName(id).note!} />
          </small>
        )}
        を<Ruby text={[['置', 'お']]} />こう
      </h2>
      <div
        className="stage"
        ref={stageRef}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <PieceImg key={id} piece={piece} pos={pos} className="active" />
        {puff && <Puff key={puff.key} x={puff.x} y={puff.y} />}
      </div>
      <p className="hint">{moved ? 'ここでいい？' : 'ドラッグ（またはタップ）して好きな場所へ'}</p>
      <button className="btn primary wide" onClick={next}>
        {isLast ? (
          <>
            <Icon name="sparkle" />
            答え合わせ！
          </>
        ) : (
          <>
            次へ
            <Icon name="arrowRight" />
          </>
        )}
      </button>
    </main>
  );
}

function Ruby({ text }: { text: RubyText }) {
  return (
    <>
      {text.map(([k, r], i) =>
        r ? (
          <ruby key={i}>
            {k}
            <rt>{r}</rt>
          </ruby>
        ) : (
          <Fragment key={i}>{k}</Fragment>
        ),
      )}
    </>
  );
}

function clamp(p: Point): Point {
  return { x: Math.min(1, Math.max(0, p.x)), y: Math.min(1, Math.max(0, p.y)) };
}

// ---------------------------------------------------------------------------

const BG = '#fffdf8';

function renderComposite(pieces: PieceSet, positions: Positions, score: Score, size = 1080): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingQuality = 'high';
  for (const id of LAYER_ORDER) {
    const p = pieces[id];
    if (!p) continue;
    const pos = positions[id] ?? p.home;
    ctx.drawImage(p.canvas, (pos.x - p.w / 2) * size, (pos.y - p.h / 2) * size, p.w * size, p.h * size);
  }
  ctx.fillStyle = 'rgba(80,50,30,0.45)';
  ctx.font = `600 ${size * 0.026}px system-ui, sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillText('FaceShuffle', size * 0.97, size * 0.965);
  ctx.textAlign = 'left';
  ctx.fillText(`一致率 ${score.percent}%  ${score.rank}`, size * 0.03, size * 0.965);
  return c;
}

function toBlob(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/png'));
}

function Reveal(props: {
  pieces: PieceSet;
  positions: Positions;
  onReplay: () => void;
  onNew: () => void;
}) {
  const [count, setCount] = useState(3);
  const [answer, setAnswer] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [score] = useState(() => scorePlacement(props.pieces, props.positions));

  useEffect(() => {
    if (count === 3) sfx.drumroll(2.1);
    if (count > 0) {
      sfx.tick(count);
      const t = setTimeout(() => setCount(count - 1), 700);
      return () => clearTimeout(t);
    }
    sfx.fanfare();
    buzz([30, 40, 60]);
  }, [count]);

  useEffect(() => {
    toBlob(renderComposite(props.pieces, props.positions, score))
      .then((b) => setFile(new File([b], 'faceshuffle.png', { type: 'image/png' })))
      .catch(console.error);
  }, [props.pieces, props.positions, score]);

  const canShareFile = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

  const save = () => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], title: 'FaceShuffle — ふくわらい' });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') save();
    }
  };

  const shown = count <= 0;
  return (
    <main className="reveal">
      <h2 className="piece-title">{shown ? (answer ? '正解はこちら' : 'できあがり！') : 'いっせいに…'}</h2>
      {shown && <Confetti />}
      <div className={shown ? 'stage bounce' : 'stage'}>
        {shown &&
          LAYER_ORDER.filter((id) => props.pieces[id]).map((id, i) => (
            <PieceImg
              key={id}
              piece={props.pieces[id]!}
              pos={answer ? props.pieces[id]!.home : (props.positions[id] ?? props.pieces[id]!.home)}
              className="revealed"
              style={{ animationDelay: `${i * 0.04}s` }}
            />
          ))}
        {!shown && <div className="countdown">{count}</div>}
      </div>
      {shown && <ScoreCard score={score} />}
      {shown && (
        <div className="buttons">
          <button className="btn small toggle" onClick={() => {
              sfx.whoosh();
              setAnswer(!answer);
            }}>
            <Icon name={answer ? 'shuffle' : 'eye'} size={18} />
            {answer ? '自分の作品に戻す' : '正解を見る'}
          </button>
          <div className="row">
            {canShareFile && (
              <button className="btn primary" onClick={share}>
                <Icon name="share" />
                シェア
              </button>
            )}
            <button className={canShareFile ? 'btn' : 'btn primary'} onClick={save} disabled={!file}>
              <Icon name="download" />
              画像を保存
            </button>
          </div>
          <div className="row">
            <button className="btn ghost" onClick={props.onReplay}>
              <Icon name="replay" />
              もう一回
            </button>
            <button className="btn ghost" onClick={props.onNew}>
              <Icon name="camera" />
              別の写真で
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

// ---------------------------------------------------------------------------
// Small effects

function Puff(props: { x: number; y: number }) {
  return (
    <div className="puff" style={{ left: `${props.x * 100}%`, top: `${props.y * 100}%` }}>
      {Array.from({ length: 8 }, (_, i) => (
        <span key={i} style={{ '--a': `${i * 45}deg` } as React.CSSProperties} />
      ))}
    </div>
  );
}

const CONFETTI_COLORS = ['#ff5a3c', '#ffb703', '#3a86ff', '#8ac926', '#ff70a6', '#ffd166'];

function Confetti() {
  const [bits] = useState(() =>
    Array.from({ length: 70 }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 0.5,
      dur: 1.8 + Math.random() * 1.6,
      drift: (Math.random() - 0.5) * 160,
      spin: (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 720),
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      w: 6 + Math.random() * 6,
    })),
  );
  const [done, setDone] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDone(true), 4000);
    return () => clearTimeout(t);
  }, []);
  if (done) return null;
  return (
    <div className="confetti" aria-hidden>
      {bits.map((b, i) => (
        <span
          key={i}
          style={
            {
              left: `${b.left}%`,
              width: b.w,
              height: b.w * 0.45,
              background: b.color,
              animationDelay: `${b.delay}s`,
              animationDuration: `${b.dur}s`,
              '--drift': `${b.drift}px`,
              '--spin': `${b.spin}deg`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------

function ScoreCard({ score }: { score: Score }) {
  const [shownPct, setShownPct] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now() + 500;
    const dur = 1100;
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / dur));
      setShownPct(Math.round(score.percent * (1 - (1 - t) ** 3)));
      if (t < 1) raf = requestAnimationFrame(step);
      else sfx.score(score.percent);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [score.percent]);
  const done = shownPct === score.percent;
  return (
    <div className="score-card">
      <div className="score-main">
        <span className="score-label">
          <Ruby text={[['一致率', 'いっちりつ']]} />
        </span>
        <span className="score-num">
          {shownPct}
          <small>%</small>
        </span>
      </div>
      <div className={done ? 'score-rank show' : 'score-rank'}>{score.rank}</div>
      <div className="score-detail">
        <div>
          いちばんマシ：<b>{pieceLabel(score.best)}</b>
        </div>
        <div>
          いちばん迷子：<b>{pieceLabel(score.worst)}</b>
        </div>
      </div>
    </div>
  );
}
