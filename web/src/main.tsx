import './language'; // first: the interface reads its language as it loads
import { createRoot } from 'react-dom/client';
import '../../client/src/styles.css';
import { newRotation, type Rotation } from '../../shared/saveGame';
import { store } from '../../client/src/store';
import { client } from '../../client/src/net';
import { App } from './App';
import './web.css'; // after the components' own styles, which it adapts
import { connectEngine } from './engine';
import { page, remember, remembered } from './state';

// XP, unlocks and personal bests stay with this browser, across cases
const CAREER = 'casos.progreso';
try {
  const saved = JSON.parse(remembered(CAREER) ?? 'null') as Rotation | null;
  if (saved?.best) store.set({ rotation: { ...newRotation(), ...saved } });
} catch {
  // unreadable: start fresh
}
let kept = store.get().rotation;
store.subscribe(() => {
  const { rotation } = store.get();
  if (rotation === kept) return;
  kept = rotation;
  remember(CAREER, JSON.stringify(rotation));
});

connectEngine();
if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { __ac: { store, client, page } });
createRoot(document.getElementById('root')!).render(<App />);
