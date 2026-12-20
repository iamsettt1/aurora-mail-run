// input.js — keyboard and mouse steering for the mail plane.
// Held keys feed the flight model each frame; taps fire one-shot actions via callback.

export function createInput(canvas, onAction) {
  const held = new Set();
  const mouse = { down: false, x: 0.5, y: 0.5, active: false };
  const actionKeys = {
    KeyF: 'flaps', KeyG: 'gear', KeyX: 'drop', KeyC: 'camera',
    KeyP: 'pause', Escape: 'pause', KeyR: 'restart', KeyM: 'mute', KeyH: 'help',
    Enter: 'confirm', Space: 'brake-tap',
    Digit1: 'sortie-0', Digit2: 'sortie-1', Digit3: 'sortie-2',
    Digit4: 'sortie-3', Digit5: 'sortie-4', Digit6: 'sortie-5',
  };

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    const action = actionKeys[event.code];
    if (action) onAction(action);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (event) => {
    mouse.down = true;
    mouse.active = true;
    updateMouse(event);
    onAction('pointer', mouse);
  });
  window.addEventListener('pointerup', () => { mouse.down = false; });
  canvas.addEventListener('pointermove', (event) => {
    if (mouse.down) updateMouse(event);
  });
  function updateMouse(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) / rect.width;
    mouse.y = (event.clientY - rect.top) / rect.height;
  }

  // Translate held keys + mouse into flight-model controls for this frame.
  function readControls() {
    let pitchInput = 0, rollInput = 0, rudderInput = 0, throttleDelta = 0;
    if (held.has('ArrowUp')) pitchInput += 1;
    if (held.has('ArrowDown')) pitchInput -= 1;
    if (held.has('ArrowLeft') || held.has('KeyA')) rollInput -= 1;
    if (held.has('ArrowRight') || held.has('KeyD')) rollInput += 1;
    if (held.has('KeyQ')) rudderInput -= 1;
    if (held.has('KeyE')) rudderInput += 1;
    if (held.has('KeyW') || held.has('ShiftLeft') || held.has('ShiftRight')) throttleDelta += 0.55;
    if (held.has('KeyS') || held.has('ControlLeft') || held.has('ControlRight')) throttleDelta -= 0.55;
    if (mouse.down && mouse.active) {
      rollInput = clampInput((mouse.x - 0.5) * 2.4);
      pitchInput = clampInput((0.5 - mouse.y) * 2.2);
    }
    return {
      pitchInput, rollInput, rudderInput, throttleDelta,
      brake: held.has('Space') || held.has('KeyB'),
    };
  }

  return { readControls, mouse };
}

function clampInput(value) {
  return Math.max(-1, Math.min(1, value));
}
