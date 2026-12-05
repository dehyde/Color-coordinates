const maxHighlights = 6;

export function startShareGlow(button, getPaletteEnds) {
  const menu = button.closest('details');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const pointers = new Set();
  let remaining = maxHighlights;
  let timer, glow;

  function stopGlow() {
    glow?.cancel();
    glow = null;
  }
  function schedule() {
    clearTimeout(timer);
    if (!remaining || document.hidden || motion.matches) return;
    timer = setTimeout(highlight, 30_000 + Math.random() * 15_000);
  }
  function highlight() {
    if (!document.hidden && !motion.matches && !menu.open && !document.querySelector('dialog[open]') && !pointers.size && button.getClientRects().length) {
      const [start, end] = getPaletteEnds();
      glow = button.animate([
        { boxShadow: '-3px 0 8px ' + start + '00, 3px 0 8px ' + end + '00' },
        { boxShadow: '-3px 0 10px ' + start + '66, 3px 0 10px ' + end + '66' },
        { boxShadow: '-3px 0 8px ' + start + '00, 3px 0 8px ' + end + '00' },
      ], { duration: 1200, easing: 'ease-in-out' });
      remaining--;
    }
    schedule();
  }

  document.addEventListener('pointerdown', event => {
    pointers.add(event.pointerId);
    stopGlow();
  }, true);
  for (const type of ['pointerup', 'pointercancel']) {
    document.addEventListener(type, event => pointers.delete(event.pointerId), true);
  }
  window.addEventListener('blur', () => {
    pointers.clear();
    stopGlow();
  });
  menu.addEventListener('toggle', () => {
    if (menu.open) stopGlow();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pointers.clear();
      stopGlow();
    }
    schedule();
  });
  motion.addEventListener('change', () => {
    if (motion.matches) stopGlow();
    schedule();
  });
  schedule();
}
