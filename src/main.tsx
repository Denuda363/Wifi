import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './firebase';
import './index.css';

// Register service worker for cross-device PWA installability & device notifications
if ('serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisteredSW() {
      // Ready for offline shell and device notification delivery
    },
    onRegisterError() {
      // Silently ignore registration issues in restricted embedded preview environments
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
