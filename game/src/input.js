// input.js — keyboard, mouse and touch, translated into game intents.
// Held keys steer continuously; a click asks the cartographer to walk the
// shortest known route there; a swipe or the on-screen pad steers on touch.

const KEY_DIRS = {
  ArrowUp: { dx: 0, dy: -1 }, KeyW: { dx: 0, dy: -1 },
  ArrowRight: { dx: 1, dy: 0 }, KeyD: { dx: 1, dy: 0 },
  ArrowDown: { dx: 0, dy: 1 }, KeyS: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 }, KeyA: { dx: -1, dy: 0 },
};

export class Input {
  constructor(canvas, handlers) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.held = [];
    this.dash = false;
    this.touchStart = null;
    this.bind();
  }

  get direction() {
    return this.held.length ? KEY_DIRS[this.held[this.held.length - 1]] : null;
  }

  bind() {
    window.addEventListener("keydown", (ev) => {
      if (KEY_DIRS[ev.code]) {
        ev.preventDefault();
        if (!this.held.includes(ev.code)) this.held.push(ev.code);
        this.handlers.onSteer?.();
      } else if (ev.code === "ShiftLeft" || ev.code === "ShiftRight") {
        this.dash = true;
      } else if (ev.code === "KeyF") this.handlers.onFlare?.();
      else if (ev.code === "KeyC" || ev.code === "KeyX") this.handlers.onChalk?.();
      else if (ev.code === "KeyP" || ev.code === "Escape") this.handlers.onPause?.();
      else if (ev.code === "KeyM") this.handlers.onMute?.();
      else if (ev.code === "KeyR") this.handlers.onRestart?.();
      else if (ev.code === "KeyH") this.handlers.onHelp?.();
      else if (ev.code === "Enter" || ev.code === "Space") { ev.preventDefault(); this.handlers.onConfirm?.(); }
      else if (ev.code.startsWith("Digit")) this.handlers.onDigit?.(Number(ev.code.slice(5)));
    });
    window.addEventListener("keyup", (ev) => {
      this.held = this.held.filter((c) => c !== ev.code);
      if (ev.code === "ShiftLeft" || ev.code === "ShiftRight") this.dash = false;
    });
    window.addEventListener("blur", () => { this.held = []; this.dash = false; });

    this.canvas.addEventListener("pointerdown", (ev) => {
      const p = this.toCanvas(ev);
      this.touchStart = { ...p, time: performance.now(), id: ev.pointerId };
      this.handlers.onPointerDown?.(p);
    });
    this.canvas.addEventListener("pointerup", (ev) => {
      const p = this.toCanvas(ev);
      if (this.touchStart && ev.pointerId === this.touchStart.id) {
        const dx = p.x - this.touchStart.x;
        const dy = p.y - this.touchStart.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 42) {
          const dir = Math.abs(dx) > Math.abs(dy)
            ? { dx: Math.sign(dx), dy: 0 }
            : { dx: 0, dy: Math.sign(dy) };
          this.handlers.onSwipe?.(dir);
        } else {
          this.handlers.onTap?.(p);
        }
      }
      this.touchStart = null;
    });
    this.canvas.addEventListener("pointercancel", () => { this.touchStart = null; });
  }

  toCanvas(ev) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / rect.width) * this.canvas.width,
      y: ((ev.clientY - rect.top) / rect.height) * this.canvas.height,
    };
  }
}
