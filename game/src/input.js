// Input: keyboard (arrows / WASD to drive, Space to use an item, Shift to
// drift, P to pause, M to mute, Enter to start) and mouse clicks on the
// menu buttons. Also exposes the click position for menu hit-testing.
export function makeInput() {
  const keys = new Set();
  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
    drift: false,
    useItem: false,
    pressed: new Set(), // keys pressed since last consume
    click: null, // {x, y} in canvas CSS pixels, consumed by main.js
    canvas: null,
  };

  const GAME_KEYS = new Set([
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ',
    'w', 'a', 's', 'd', 'W', 'A', 'S', 'D',
  ]);

  function updateHeld() {
    input.up = keys.has('ArrowUp') || keys.has('w') || keys.has('W');
    input.down = keys.has('ArrowDown') || keys.has('s') || keys.has('S');
    input.left = keys.has('ArrowLeft') || keys.has('a') || keys.has('A');
    input.right = keys.has('ArrowRight') || keys.has('d') || keys.has('D');
    input.drift = keys.has('Shift');
    input.useItem = keys.has(' ') || keys.has('e') || keys.has('E');
  }

  function onKeyDown(e) {
    if (GAME_KEYS.has(e.key)) e.preventDefault();
    if (!e.repeat) input.pressed.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    keys.add(e.key);
    updateHeld();
  }

  function onKeyUp(e) {
    keys.delete(e.key);
    updateHeld();
  }

  function onMouseDown(e) {
    if (!input.canvas) return;
    const rect = input.canvas.getBoundingClientRect();
    input.click = { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function onBlur() {
    keys.clear();
    updateHeld();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  input.attach = (canvas) => {
    input.canvas = canvas;
    canvas.addEventListener('mousedown', onMouseDown);
  };

  // Was `key` pressed since the last frame? (edge-triggered actions)
  input.wasPressed = (key) => input.pressed.has(key);
  input.endFrame = () => {
    input.pressed.clear();
    input.click = null;
  };
  return input;
}
