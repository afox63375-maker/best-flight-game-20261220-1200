// pilot-input.js — keyboard + mouse controls for the Lagoon Post seaplane.
// WASD/arrows pitch & bank, Shift/Ctrl throttle, Space boost, B brake,
// Q/E rudder, mouse drag steers, wheel trims throttle, P/M/R/Enter actions.

export function createPilotInput(canvas, onAction) {
  const keys = new Set();
  const input = {
    pitchIn: 0, bankIn: 0, rudderIn: 0, throttleIn: 0,
    boost: false, brake: false,
    dispose() {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
    },
  };
  let dragging = false, dragX = 0, dragY = 0, mouseBank = 0, mousePitch = 0;
  let wheelThrottle = 0;

  function refresh() {
    const has = (...codes) => codes.some((c) => keys.has(c));
    input.pitchIn = (has("KeyW", "ArrowUp") ? 1 : 0) + (has("KeyS", "ArrowDown") ? -1 : 0) + mousePitch;
    input.bankIn = (has("KeyD", "ArrowRight") ? 1 : 0) + (has("KeyA", "ArrowLeft") ? -1 : 0) + mouseBank;
    input.rudderIn = (has("KeyE") ? 1 : 0) + (has("KeyQ") ? -1 : 0);
    input.throttleIn = (has("ShiftLeft", "ShiftRight") ? 1 : 0) +
      (has("ControlLeft", "ControlRight") ? -1 : 0) + wheelThrottle;
    input.boost = has("Space");
    input.brake = has("KeyB");
    input.pitchIn = Math.max(-1, Math.min(1, input.pitchIn));
    input.bankIn = Math.max(-1, Math.min(1, input.bankIn));
    input.throttleIn = Math.max(-1, Math.min(1, input.throttleIn));
  }
  function onKeyDown(event) {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) {
      if (event.code === "KeyP" || event.code === "Escape") onAction("pause");
      else if (event.code === "KeyM") onAction("mute");
      else if (event.code === "KeyR") onAction("restart");
      else if (event.code === "Enter") onAction("confirm");
    }
    keys.add(event.code);
    refresh();
  }
  function onKeyUp(event) { keys.delete(event.code); refresh(); }
  function onPointerDown(event) {
    dragging = true; dragX = event.clientX; dragY = event.clientY;
    onAction("pointer");
  }
  function onPointerMove(event) {
    if (!dragging) return;
    mouseBank = Math.max(-1, Math.min(1, (event.clientX - dragX) / 160));
    mousePitch = Math.max(-1, Math.min(1, (dragY - event.clientY) / 160));
    refresh();
  }
  function onPointerUp() {
    dragging = false; mouseBank = 0; mousePitch = 0;
    refresh();
  }
  function onWheel(event) {
    event.preventDefault();
    wheelThrottle = event.deltaY < 0 ? 1 : -1;
    refresh();
    setTimeout(() => { wheelThrottle = 0; refresh(); }, 220);
  }
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  return input;
}
