import { useStore } from '../../client/src/store';
import { SaveSlots } from '../../client/src/ui/SaveSlots';
import { Home } from './Home';
import { Result } from './Result';
import { Shift } from './Shift';

export function App() {
  const screen = useStore((s) => s.screen);
  const dialog = useStore((s) => s.slotDialog);
  const session = useStore((s) => s.view?.sessionId);
  return (
    <>
      {screen === 'menu' ? <Home /> : screen === 'debrief' ? <Result key={session} /> : <Shift key={session} />}
      {dialog && <SaveSlots key={dialog} />}
      <Toasts />
    </>
  );
}

function Toasts() {
  const toasts = useStore((s) => s.toasts);
  return (
    <div className="toasts" role="status">
      {toasts.slice(-2).map((t) => <div key={t.id} className={`toast ${t.tone}`}>{t.text}</div>)}
    </div>
  );
}
