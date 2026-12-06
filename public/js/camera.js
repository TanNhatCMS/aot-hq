// Camera: a narrow-lens (22°) orbit rig around the floor. Everything is a
// desired azimuth / polar / distance / target that eases toward the real
// values each frame, so presets, drags, pans and the wheel all feel alike.
import * as THREE from "three";
import { PLAN_W, PLAN_H, toX, toZ } from "./office/plan.js";

export const FOV = 22;
const TAN_HALF = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const HOME = { azimuth: 0.72, polar: 0.96 };
const MIN_DISTANCE = 380;
const MAX_DISTANCE = 6800;
const POLAR_RANGE = [0.24, 1.35]; // almost top-down … almost eye level
const clamp = THREE.MathUtils.clamp;

/** Distance from which the whole 1000 × 650 sheet fits the frame. */
function overview(aspect, compact) {
  const fit = clamp(aspect || 1.4, 0.38, 3);
  const wide = TAN_HALF * fit;
  const cos = Math.abs(Math.cos(HOME.azimuth));
  const sin = Math.abs(Math.sin(HOME.azimuth));
  const across = (PLAN_W * cos + PLAN_H * sin) * (compact ? 0.98 : 0.99);
  const deep = ((PLAN_W * sin + PLAN_H * cos) * Math.cos(HOME.polar) + 112) * (compact ? 0.95 : 0.99);
  return {
    azimuth: HOME.azimuth,
    polar: HOME.polar,
    distance: clamp(Math.max((across * 0.5) / wide, (deep * 0.5) / TAN_HALF), 1100, 6200),
    target: new THREE.Vector3(0, compact ? 20 : 14, compact ? -6 : 4),
  };
}

const PRESETS = {
  overview: (aspect, compact) => overview(aspect, compact),
  ceo: (aspect) => ({
    azimuth: 0.45,
    polar: 0.94,
    distance: clamp(aspect, 0.38, 3) < 1.1 ? 760 : 620,
    target: new THREE.Vector3(0, 32, -230),
  }),
  boardroom: (aspect) => ({
    azimuth: 0.68,
    polar: 0.95,
    distance: clamp(aspect, 0.38, 3) < 1.1 ? 820 : 680,
    target: new THREE.Vector3(0, 32, -25),
  }),
  follow: (aspect, _compact, focus) => ({
    azimuth: 0.52,
    polar: 0.92,
    distance: clamp(aspect, 0.38, 3) < 1.1 ? 720 : 620,
    target: focus ? focus.clone().setY(28) : new THREE.Vector3(0, 32, -120),
    follow: true,
  }),
  orbit: (aspect, compact) => ({ ...overview(aspect, compact), spin: true }),
};

export class OrbitCamera {
  constructor(canvas, { onInteract, reducedMotion = false } = {}) {
    this.canvas = canvas;
    this.onInteract = onInteract ?? null;
    this.reducedMotion = reducedMotion;
    this.camera = new THREE.PerspectiveCamera(FOV, 1.6, 15, 14000);
    this.aspect = 1.6;
    this.compact = false;
    this.preset = "overview";
    this.spinning = false;
    this.following = false;
    this.follow = null; // () => Vector3 | null while a preset follows an agent
    this.view = {
      azimuth: HOME.azimuth,
      polar: HOME.polar,
      distance: 2000,
      target: new THREE.Vector3(),
      desiredAzimuth: HOME.azimuth,
      desiredPolar: HOME.polar,
      desiredDistance: 2000,
      desiredTarget: new THREE.Vector3(),
    };
    this._framed = false; // has the overview been laid out at least once
    this._drag = null;
    this._pointers = new Map();
    this._pinch = 0;
    this._listeners = new AbortController();
    this._bind();
  }

  /** `focus` is the point a "follow" preset keeps centred. */
  go(preset, focus = null) {
    const spec = PRESETS[preset] ?? PRESETS.overview;
    const p = spec(this.aspect, this.compact, focus);
    const v = this.view;
    v.desiredAzimuth = p.azimuth;
    v.desiredPolar = p.polar;
    v.desiredDistance = p.distance;
    v.desiredTarget.copy(p.target);
    this.preset = preset;
    this.spinning = Boolean(p.spin);
    this.following = Boolean(p.follow);
    if (this.reducedMotion) {
      v.azimuth = p.azimuth;
      v.polar = p.polar;
      v.distance = p.distance;
      v.target.copy(p.target);
    }
  }

  /** End the turntable: the framing stays, only the turning stops. */
  stopSpin() {
    if (!this.spinning) return;
    this.spinning = false;
    if (this.preset === "orbit") this.preset = "overview";
  }

  /** Distance for framing one bay (plan rectangle) from the current angle. */
  focusBay(bay) {
    const v = this.view;
    const fit = TAN_HALF * clamp(this.aspect, 0.55, 2.2);
    const span = Math.max(bay.width, bay.height) * 1.48;
    v.desiredTarget.set(toX(bay.x + bay.width / 2), 28, toZ(bay.y + bay.height / 2));
    v.desiredDistance = clamp(Math.max((span * 0.5) / fit, (span * 0.44) / TAN_HALF), 680, 2450);
    this.preset = "bay";
    this.spinning = false;
    this.following = false;
  }

  /** Frame one agent close up, keeping the viewing angle. */
  focusPoint(x, y) {
    const v = this.view;
    v.desiredTarget.set(x, 28, y);
    v.desiredDistance = clamp(v.desiredDistance, 680, 900);
    this.preset = "point";
  }

  resize(w, h) {
    const first = !this._framed;
    this.aspect = w / Math.max(1, h);
    this.compact = window.innerWidth < 768; // a phone, not just a narrow canvas
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    // The overview is what depends on the frame size; re-fit it. The first
    // time around the camera snaps, afterwards only distance and target move.
    if (this.preset === "overview" || this.preset === "orbit" || first) {
      const p = overview(this.aspect, this.compact);
      const v = this.view;
      v.desiredDistance = p.distance;
      v.desiredTarget.copy(p.target);
      if (first) {
        v.azimuth = v.desiredAzimuth = p.azimuth;
        v.polar = v.desiredPolar = p.polar;
        v.distance = p.distance;
        v.target.copy(p.target);
        this._framed = true;
      }
    }
  }

  /** Dolly by a factor (below 1 zooms in). */
  zoomBy(factor) {
    const v = this.view;
    v.desiredDistance = clamp(v.desiredDistance * factor, MIN_DISTANCE, MAX_DISTANCE);
  }

  /** A getter for the point to track while in follow mode. */
  setFollow(getter) {
    this.follow = getter;
    this.following = Boolean(getter);
  }

  update(dt) {
    const v = this.view;
    if (this.spinning) v.desiredAzimuth += dt * 0.22;
    if (this.following && this.follow) {
      const p = this.follow();
      if (p) v.desiredTarget.set(p.x, 28, p.z);
    }
    const k = this.reducedMotion ? 1 : 1 - Math.exp(-9.5 * dt);
    v.azimuth += (v.desiredAzimuth - v.azimuth) * k;
    v.polar += (v.desiredPolar - v.polar) * k;
    v.distance += (v.desiredDistance - v.distance) * k;
    v.target.lerp(v.desiredTarget, k);
    const tilt = Math.sin(v.polar);
    this.camera.position.set(
      v.target.x + v.distance * tilt * Math.sin(v.azimuth),
      v.target.y + v.distance * Math.cos(v.polar),
      v.target.z + v.distance * tilt * Math.cos(v.azimuth),
    );
    this.camera.lookAt(v.target);
  }

  _bind() {
    const el = this.canvas;
    const on = (type, fn, options) =>
      el.addEventListener(type, fn, { ...options, signal: this._listeners.signal });
    on("contextmenu", (e) => e.preventDefault());
    on("pointerdown", (e) => {
      el.setPointerCapture?.(e.pointerId);
      this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this._pointers.size === 2) {
        const [a, b] = [...this._pointers.values()];
        this._pinch = Math.hypot(a.x - b.x, a.y - b.y);
        this._drag = null;
        return;
      }
      this._drag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
        pan: e.button === 2 || e.shiftKey,
        moved: false,
      };
    });
    on("pointermove", (e) => {
      const tracked = this._pointers.get(e.pointerId);
      if (!tracked) return;
      tracked.x = e.clientX;
      tracked.y = e.clientY;
      if (this._pointers.size === 2) {
        const [a, b] = [...this._pointers.values()];
        const span = Math.hypot(a.x - b.x, a.y - b.y);
        if (this._pinch > 0) this.zoomBy(this._pinch / Math.max(1, span));
        this._pinch = span;
        return;
      }
      const drag = this._drag;
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 4) {
        drag.moved = true;
        this.onInteract?.();
        el.style.cursor = "grabbing";
      }
      if (!drag.moved) return;
      const v = this.view;
      if (drag.pan) {
        // Drag the sheet: right and toward the viewer, in screen terms.
        const scale = v.desiredDistance * 72e-5;
        const sin = Math.sin(v.desiredAzimuth);
        const cos = Math.cos(v.desiredAzimuth);
        v.desiredTarget.x = clamp(v.desiredTarget.x - (cos * dx + sin * dy) * scale, -460, 460);
        v.desiredTarget.z = clamp(v.desiredTarget.z - (-sin * dx + cos * dy) * scale, -300, 300);
      } else {
        v.desiredAzimuth -= dx * 0.0065;
        v.desiredPolar = clamp(v.desiredPolar - dy * 0.0055, ...POLAR_RANGE);
      }
    });
    const release = (e) => {
      this._pointers.delete(e.pointerId);
      if (this._pointers.size < 2) this._pinch = 0;
      if (this._drag?.id === e.pointerId) {
        if (this._drag.moved) el.style.cursor = "";
        this._drag = null;
      }
    };
    on("pointerup", release);
    on("pointercancel", release);
    on("wheel", (e) => {
      e.preventDefault();
      this.zoomBy(e.deltaY < 0 ? 0.91 : 1.1);
    }, { passive: false });
  }

  dispose() {
    this._listeners.abort(); // drops every pointer listener at once
    this.canvas.style.cursor = "";
  }
}
