// Astra study 4: longer individual reveals, with intentional overlap and a soft settle.
const uiWindow = [2000, 2585];
const duration = uiWindow[1];
function makeEase(x1, y1, x2, y2) {
  const coordinate = (t, a, b) => ((1 - 3*b + 3*a)*t + (3*b - 6*a))*t*t + 3*a*t;
  const table = Array.from({length: 257}, (_, i) => {
    if (!i || i === 256) return i / 256;
    let lo = 0, hi = 1;
    for (let n = 0; n < 16; n++) {
      const mid = (lo + hi) / 2;
      if (coordinate(mid, x1, x2) < i / 256) lo = mid;
      else hi = mid;
    }
    return coordinate((lo + hi) / 2, y1, y2);
  });
  return (ms, start, end) => {
    if (ms <= start) return 0;
    if (ms >= end) return 1;
    const x = 256 * (ms - start) / (end - start), i = Math.floor(x);
    return table[i] + (table[i+1] - table[i]) * (x - i);
  };
}
// A: optical fades, B: geometric drawing, C: grid materialization, D: interface arrival.
const easeA = makeEase(.30, 0, .42, 1);
const easeB = makeEase(.32, 0, .40, 1);
const easeC = makeEase(.28, 0, .38, 1);
const easeD = makeEase(.30, 0, .36, 1);
const easeExit = makeEase(.37, 0, .63, 1);
const axes = [[760, 1660], [970, 1870], [1180, 2080]];
export function entryScene(ms, sampleCount) {
  return {
    entryTime: ms,
    axisReveals: axes.map(([from, to]) => easeB(ms, from, to)),
    axisLabels: axes.map(([, to]) => easeA(ms, to - 420, to - 60)),
    referenceOpacity: 1,
    silhouette: easeA(ms, 0, 1080),
    perimeter: easeB(ms, 220, 1570),
    perimeterInk: easeA(ms, 220, 490),
    markGroups: Array.from({ length: 6 }, (_, i) => easeC(ms, 340 + i*60, 670 + i*60)),
    markerOpacity: easeA(ms, 1650, 1860),
    pair: easeA(ms, 2205, 2415),
    curve: easeB(ms, 1620, 2415),
    curveOpacity: easeA(ms, 1620, 2100),
    samples: Array.from({ length: sampleCount }, (_, i) => {
      const start = 1650 + i * Math.min(210, 555 / Math.max(1, sampleCount - 1));
      return easeA(ms, start, start + 210);
    }),
    handles: easeA(ms, 1990, 2365),
  };
}

// Copy only outgoing foreground layers. Persistent brand and background stay crisp.
export function captureEntry() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const root = document.documentElement;
  const welcome = root.hasAttribute('data-welcome');
  const sources = welcome
    ? ['#hero-surface', '#welcome-title', '#hero-foreground', '#welcome-story', '#skip-essay']
    : ['#story-silhouette', '#plot', '#essay-scroll section .essay-frame', '#swatches', '#skip-essay'];
  const overlay = document.createElement('div');
  overlay.className = 'entry-outgoing';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.inert = true;
  for (const source of sources.flatMap(selector => [...document.querySelectorAll(selector)])) {
    const rect = source.getBoundingClientRect(), style = getComputedStyle(source);
    if (!rect.width || !rect.height || rect.right < 0 || rect.left > innerWidth || rect.bottom < 0 || rect.top > innerHeight || style.visibility !== 'visible' || Number(style.opacity) < .01) continue;
    const copy = source.cloneNode(true);
    const originalCanvases = source instanceof HTMLCanvasElement ? [source] : [...source.querySelectorAll('canvas')];
    const copiedCanvases = copy instanceof HTMLCanvasElement ? [copy] : [...copy.querySelectorAll('canvas')];
    copiedCanvases.forEach((canvas, index) => canvas.getContext('2d').drawImage(originalCanvases[index], 0, 0));
    // The outgoing frame and shortcut use ID/ancestor selectors in the story.
    // Freeze their current computed styles before taking them out of that tree.
    if (!(source instanceof HTMLCanvasElement)) {
      const originals = [source, ...source.querySelectorAll('*')];
      [copy, ...copy.querySelectorAll('*')].forEach((element, index) => {
        if (!(element instanceof HTMLElement || element instanceof SVGElement)) return;
        const css = getComputedStyle(originals[index]);
        for (const name of css) {
          if (!name.startsWith('--')) element.style.setProperty(name, css.getPropertyValue(name));
        }
        element.style.animation = 'none';
        element.style.transition = 'none';
        element.removeAttribute('id');
      });
    }
    Object.assign(copy.style, { position: 'absolute', inset: 'auto', left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, margin: '0', boxSizing: 'border-box', transform: 'none', translate: 'none', filter: 'none', opacity: style.opacity });
    overlay.append(copy);
  }
  return overlay;
}

export function animateEntry(overlay, canvas, render, finish) {
  const root = document.documentElement;
  const main = document.querySelector('main');
  const actions = document.querySelector('.palette-actions');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  main.inert = actions.inert = true;
  root.dataset.astraEntry = '';
  document.body.append(overlay);
  const start = performance.now();
  function advance(now) {
    const ms = Math.max(0, now - start);
    if (ms >= duration || media.matches || document.hidden) {
      overlay.remove();
      delete root.dataset.astraEntry;
      for (const key of ['tools', 'swatches', 'palette', 'hints']) root.style.removeProperty(`--astra-${key}`);
      main.inert = actions.inert = false;
      finish();
      canvas.focus({ preventScroll: true });
      return;
    }
    const exit = easeExit(ms, 0, 460);
    if (exit < 1) {
      overlay.style.opacity = 1 - exit;
      for (const element of overlay.children) element.style.filter = `blur(${3 * exit}px)`;
    } else overlay.remove();
    const ui = easeD(ms, ...uiWindow);
    for (const key of ['tools', 'swatches', 'palette', 'hints']) root.style.setProperty(`--astra-${key}`, ui);
    render(ms);
    requestAnimationFrame(advance);
  }
  advance(start);
}
