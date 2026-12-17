// Google AdSense "H5 Games Ads" (adBreak). Rewarded ads power Second Chance, double Bread Bucks
// and the daily crate; a display ad can show on the game-over screen. Players who own Remove Ads
// or the Founder Pass never see ads. Set VITE_ADSENSE_CLIENT (ca-pub-…) to turn ads on;
// VITE_ADSENSE_SLOT adds the game-over display ad. In local dev with no client id, rewarded ads
// are simulated so the flow can be tested.

const CLIENT = import.meta.env.VITE_ADSENSE_CLIENT || '';
export const DISPLAY_SLOT = import.meta.env.VITE_ADSENSE_SLOT || '';
export const AD_CLIENT = CLIENT;
const SIMULATE = !CLIENT && (import.meta.env.DEV || import.meta.env.VITE_ADS_TEST === '1');

let loaded = false;
function load() {
  if (loaded || !CLIENT || typeof document === 'undefined') return;
  loaded = true;
  window.adsbygoogle = window.adsbygoogle || [];
  window.adBreak = window.adConfig = o => window.adsbygoogle.push(o);
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(CLIENT)}`;
  s.crossOrigin = 'anonymous';
  if (import.meta.env.DEV) s.setAttribute('data-adbreak-test', 'on');
  document.head.appendChild(s);
  window.adConfig({ preloadAdBreaks: 'on', sound: 'on' });
}

export function adsAvailable() { return !!CLIENT || SIMULATE; }

// Resolves true only if the player watched the whole ad.
export function showRewarded(name, { onStart, onEnd } = {}) {
  if (SIMULATE) {
    onStart && onStart();
    return new Promise(res => setTimeout(() => { onEnd && onEnd(); res(true); }, 1200));
  }
  if (!CLIENT) return Promise.resolve(false);
  load();
  return new Promise(resolve => {
    let done = false, viewed = false;
    const finish = v => { if (!done) { done = true; onEnd && onEnd(); resolve(v); } };
    const timer = setTimeout(() => finish(false), 45000);
    window.adBreak({
      type: 'reward',
      name,
      beforeAd: () => onStart && onStart(),
      afterAd: () => {},
      beforeReward: showAdFn => showAdFn(),
      adViewed: () => { viewed = true; },
      adDismissed: () => { viewed = false; },
      adBreakDone: () => { clearTimeout(timer); finish(viewed); },
    });
  });
}

export function prepareAds() { load(); }
