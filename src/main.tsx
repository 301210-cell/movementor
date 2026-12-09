import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import 'chessground/assets/chessground.base.css';
import './styles/board.css';
import './styles/app.css';
import { App } from './App';
import './pwa/install'; // listens for the browser's install offer from the start

registerSW({ immediate: true });
createRoot(document.getElementById('root')!).render(<App />);
