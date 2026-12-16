import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(<App />);

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => {
    // updateViaCache 'none': always check for a new sw.js so updates aren't held back by HTTP caching
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      .then(reg => reg.update())
      .catch(() => {});
  });
  // When a new version takes over, reload once so the player is never stuck on old code.
  // Only from the title screen, so nobody gets kicked out mid-run.
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    const reloadWhenSafe = () => {
      if (reloaded) return;
      if (document.querySelector('.top')) { setTimeout(reloadWhenSafe, 3000); return; } // a run is in progress
      reloaded = true;
      window.location.reload();
    };
    reloadWhenSafe();
  });
}
