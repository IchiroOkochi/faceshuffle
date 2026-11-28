// Copies the MediaPipe WASM runtime into public/ so it is served from our own origin.
import { mkdirSync, copyFileSync, readdirSync } from 'node:fs';
const src = 'node_modules/@mediapipe/tasks-vision/wasm';
const dst = 'public/mediapipe';
mkdirSync(dst, { recursive: true });
for (const f of readdirSync(src)) {
  if (f.startsWith('vision_wasm_internal')) copyFileSync(`${src}/${f}`, `${dst}/${f}`);
}
console.log('MediaPipe wasm copied to', dst);
