// Calls draw(time) once per screen refresh.
// Since version 145, Chrome on Android runs a page's own requestAnimationFrame at 60 even when the screen runs at 120.
// A worker's requestAnimationFrame is not limited, so a tiny worker does the ticking and the game draws on each tick.
// That only shows on screen if the canvas was handed over first (see handOver) and drawn outside the page's own frame callback.
// If the worker can't start or goes quiet, the page's own clock takes over, so the game always runs.
// For comparing the two on one phone: add ?clock=page to the address.
const chromium = !!globalThis.navigator?.userAgentData?.brands?.some(b => b.brand === 'Chromium');
const wanted = chromium && typeof OffscreenCanvas === 'function' && typeof Worker === 'function' && new URLSearchParams(location.search).get('clock') !== 'page';

// The canvas WebGL should draw into. Once handed over it can't be taken back, so make sure WebGL works there first.
export function handOver(canvas) {
  if (!wanted || !canvas.transferControlToOffscreen) return canvas;
  const probe = new OffscreenCanvas(1, 1).getContext('webgl2'); if (!probe) return canvas;
  probe.getExtension('WEBGL_lose_context')?.loseContext();
  return canvas.transferControlToOffscreen();
}

const TICKER = 'const f = t => { postMessage(t); requestAnimationFrame(f); }; requestAnimationFrame(f);';

export function startClock(draw) {
  const clock = { fast: false, period: 0, late: 0 };     // fast: worker is ticking. period: ms between screen refreshes. late: ticks skipped to catch up
  let heard = 0, prev = 0, offset = Infinity, skipped = 0, paging = false; const steps = [];
  const page = t => { if (clock.fast) { paging = false; return; } requestAnimationFrame(page); draw(t); };
  const usePage = () => { clock.fast = false; clock.period = 0; steps.length = 0; if (!paging) { paging = true; requestAnimationFrame(page); } };
  usePage();
  if (!wanted) return clock;
  try {
    const url = URL.createObjectURL(new Blob([TICKER], { type: 'text/javascript' })), worker = new Worker(url);
    worker.onmessage = ({ data: t }) => {
      const now = performance.now(), step = t - prev; heard = now; prev = t;
      if (step > 3 && step < 40) { steps.push(step); if (steps.length > 31) steps.shift(); clock.period = [...steps].sort((a, b) => a - b)[steps.length >> 1]; }
      if (steps.length < 8) return; clock.fast = true;
      // The worker's clock starts at a different zero. The quickest delivery seen so far tells how far apart they are.
      offset = Math.min(offset, now - t);
      // A tick this old already has a newer one queued behind it: skip it instead of falling further behind.
      if (now - t - offset > clock.period * 1.25 && skipped < 2) { skipped++; clock.late++; return; }
      skipped = 0; draw(t + offset);
    };
    worker.onerror = usePage;
    setInterval(() => { if (clock.fast && !document.hidden && performance.now() - heard > 400) usePage(); }, 400);
  } catch {}
  return clock;
}
