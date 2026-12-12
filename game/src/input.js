// input.js — keyboard and mouse, translated into game intents.
// Held direction keys chain steps; a click on a corridor walks there.

const KEY_DIRS = {
  ArrowUp: 0, KeyW: 0,
  ArrowRight: 1, KeyD: 1,
  ArrowDown: 2, KeyS: 2,
  ArrowLeft: 3, KeyA: 3,
};

export function attachInput(canvas, handlers) {
  const heldStack = [];
  window.addEventListener('keydown', (ev) => {
    if (ev.code in KEY_DIRS) {
      ev.preventDefault();
      const d = KEY_DIRS[ev.code];
      if (!heldStack.includes(d)) heldStack.push(d);
      handlers.held(heldStack[heldStack.length - 1]);
      return;
    }
    if (ev.repeat) return;
    if (ev.code === 'Space' || ev.code === 'KeyX') { ev.preventDefault(); handlers.action('smash'); }
    else if (ev.code === 'KeyC') handlers.action('chalk');
    else if (ev.code === 'KeyP' || ev.code === 'Escape') handlers.action('pause');
    else if (ev.code === 'KeyR') handlers.action('retry');
    else if (ev.code === 'KeyM') handlers.action('mute');
    else if (ev.code === 'KeyH') handlers.action('help');
    else if (ev.code === 'Enter') handlers.action('confirm');
    else if (ev.code === 'BracketRight' || ev.code === 'Period') handlers.action('depth-next');
    else if (ev.code === 'BracketLeft' || ev.code === 'Comma') handlers.action('depth-prev');
  });
  window.addEventListener('keyup', (ev) => {
    if (!(ev.code in KEY_DIRS)) return;
    const d = KEY_DIRS[ev.code];
    const i = heldStack.indexOf(d);
    if (i >= 0) heldStack.splice(i, 1);
    handlers.held(heldStack.length ? heldStack[heldStack.length - 1] : null);
  });
  canvas.addEventListener('pointerdown', (ev) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * 1280;
    const y = ((ev.clientY - rect.top) / rect.height) * 800;
    handlers.click(x, y);
  });
}
