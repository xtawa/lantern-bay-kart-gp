// Keyboard + mouse input. Keys are tracked as held state; discrete presses
// (start, item, pause…) are queued for the game loop to consume.
export const input = {
  up: false, down: false, left: false, right: false, drift: false,
  pressed: new Set(),
  mouseX: 640, mouseDown: false,
};

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'drift', ShiftRight: 'drift',
};

export function initInput(canvas, onAnyGesture) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    onAnyGesture();
    const slot = KEYMAP[e.code];
    if (slot) input[slot] = true;
    if (!e.repeat) input.pressed.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    const slot = KEYMAP[e.code];
    if (slot) input[slot] = false;
  });
  window.addEventListener('blur', () => {
    input.up = input.down = input.left = input.right = input.drift = false;
  });
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) / r.width * canvas.width;
  });
  canvas.addEventListener('pointerdown', (e) => {
    onAnyGesture();
    input.mouseDown = true;
    input.pressed.add('MouseClick');
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) / r.width * canvas.width;
  });
  window.addEventListener('pointerup', () => { input.mouseDown = false; });
}

export function takePress(code) {
  if (input.pressed.has(code)) { input.pressed.delete(code); return true; }
  return false;
}
export function clearPresses() { input.pressed.clear(); }
