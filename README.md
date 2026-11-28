# 🎭 FaceShuffle — AI福笑い

顔写真をブラウザ内のAIでパーツ（輪郭・目・鼻・口・耳・髪）に分解して遊ぶ、スマホ向け福笑いゲーム。

- 置いたパーツは消える「見えない配置」→ 8パーツ置いたら一斉に答え合わせ
- 写真は端末内だけで処理（MediaPipe Face Landmarker + Selfie Multiclass Segmenter）。サーバーなし
- React + Vite + TypeScript、GitHub Pages で公開

## 開発

```
npm install
npm run dev
```

`main` に push すると GitHub Actions が自動でビルドして GitHub Pages に公開します。
