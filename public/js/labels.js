// Room pills and agent tags are DOM elements laid over the 3D canvas and
// re-projected every frame, so they stay crisp at any zoom level. Pills that
// would pile up are nudged apart; agent tags that would cover a pill (or at
// zoom-out, that show nobody busy or moving) are dropped for that frame.
import * as THREE from "three";
import { store } from "./store.js";
import { BAYS, PILL_ANCHOR, deskOf, toX, toZ } from "./office/plan.js";
import { STATUS_COLOR, isOffline, isWorking, shownBy } from "./agents.js";

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const clip = (text, max) => {
  const s = String(text ?? "");
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * Whether a tag's box would cover a room pill. A tag hangs from its anchor
 * (the anchor is its bottom edge), so its box runs from `y - h` down to `y`,
 * centred on `x`.
 */
const covers = (x, y, w, h, pill) => {
  const pw = pill.el._w || 120;
  const ph = pill.el._h || 27;
  return Math.abs(x - pill.x) < (w + pw) / 2 && y > pill.y - ph / 2 && y - h < pill.y + ph / 2;
};

export class SceneLabels {
  constructor(container, { onRoomClick, onAgentClick }) {
    this.container = container;
    this.onRoomClick = onRoomClick ?? null;
    this.onAgentClick = onAgentClick ?? null;
    this.filter = "all";
    this.pinnedId = null;
    this.rooms = new Map(); // bay id -> { el, pos }
    this.agents = new Map(); // agent id -> { el, pill, dot, code, name, task, signature }
    this._point = new THREE.Vector3(); // scratch for the projected point
    this._view = new THREE.Vector3(); // scratch for the view-space depth test
    this._buildRooms();
  }

  _buildRooms() {
    for (const bay of BAYS) {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "lbl lbl-room";
      // 96 % opaque, like the gradients on the reference pills.
      el.style.background = `linear-gradient(135deg, ${bay.gradient[0]}f5 0%, ${bay.gradient[1]}f5 100%)`;
      el.innerHTML = `<span class="lbl-icon">${bay.icon}</span><span>${esc(bay.short)}</span>`;
      el.title = `${store.room(bay.id)?.name ?? bay.short} — Nhấp để soi cận cảnh`;
      this._conceal(el);
      el.addEventListener("click", () => this.onRoomClick?.(bay));
      this.container.appendChild(el);
      const [x, y] = PILL_ANCHOR[bay.id];
      this.rooms.set(bay.id, { el, pos: new THREE.Vector3(toX(x), 104, toZ(y)) });
    }
  }

  /** Create/update one tag per agent; text is only written when it changes. */
  syncAgents(agents) {
    const seen = new Set();
    for (const agent of agents) {
      seen.add(agent.id);
      let rec = this.agents.get(agent.id);
      if (!rec) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "lbl lbl-agent";
        el.innerHTML = `<span class="al-task"></span><span class="al-pill"><span class="dot"></span><span class="al-name"></span><span class="al-code"></span></span>`;
        el.addEventListener("click", () => this.onAgentClick?.(store.agent(agent.id)));
        this.container.appendChild(el);
        this._conceal(el);
        rec = { el, dot: el.querySelector(".dot"), code: el.querySelector(".al-code"), name: el.querySelector(".al-name"), task: el.querySelector(".al-task"), signature: "" };
        this.agents.set(agent.id, rec);
      }
      const desk = deskOf(agent);
      const task = clip(agent.current_task, 34);
      const status = isOffline(agent) ? "offline" : agent.status;
      const signature = `${agent.name}|${desk.code}|${task}|${status}|${desk.chief}`;
      if (rec.signature === signature) continue;
      rec.signature = signature;
      rec.w = 0; // the tag's box changed: measure it again before the next overlap test
      rec.h = 0;
      rec.name.textContent = clip(agent.name, 18);
      rec.code.textContent = desk.chief ? "" : desk.code;
      rec.task.textContent = task;
      rec.task.hidden = !task;
      rec.el.title = `Mở hồ sơ ${agent.name}`;
      const color = STATUS_COLOR[status] ?? STATUS_COLOR.idle;
      rec.dot.style.background = !isWorking(agent) && task ? "#0ea5e9" : color;
      rec.task.style.borderColor = color;
      rec.el.classList.toggle("chief", Boolean(desk.chief));
    }
    for (const [id, rec] of this.agents) {
      if (seen.has(id)) continue;
      rec.el.remove();
      this.agents.delete(id);
    }
  }

  /**
   * Project every label. `states` is the crowd's map (agent id -> figure
   * state with an `anchor`); `view` says how far the camera is and which bay
   * is in focus.
   */
  update(camera, states, { near = false, close = false, focus = null, hovered = null } = {}) {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    const compact = window.innerWidth < 768;
    const top = compact ? 28 : 84;
    const bottom = compact ? h - 42 : h - 68;
    // Pills and tags shrink on a narrow screen (no task bubble, no code): re-measure.
    if (compact !== this._compact) {
      this._compact = compact;
      for (const { el } of this.rooms.values()) el._w = el._h = 0;
      for (const rec of this.agents.values()) rec.w = rec.h = 0;
    }

    // Room pills: keep them on screen, then push overlapping ones apart.
    const pills = [];
    for (const [id, { el, pos }] of this.rooms) {
      const p = this._project(pos, camera, w, h);
      if (!p) {
        this._hide(el);
        continue;
      }
      if (!el._w) el._w = el.offsetWidth || 0; // 0 while the layer is hidden; tried again next frame
      if (!el._h) el._h = el.offsetHeight || 0;
      el.classList.toggle("selected", focus === id);
      el._opacity = focus != null && focus !== id ? 0.42 : 1;
      pills.push({ el, x: clamp(p.x, 62, Math.max(62, w - 62)), y: clamp(p.y, top, Math.max(top, bottom)) });
    }
    const reach = compact ? 86 : 104;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < pills.length; i++) {
        for (let j = i + 1; j < pills.length; j++) {
          const a = pills[i];
          const b = pills[j];
          const dy = b.y - a.y;
          if (Math.abs(b.x - a.x) >= reach || Math.abs(dy) >= 30) continue;
          const push = ((30 - Math.abs(dy)) * 0.52) * (dy >= 0 ? 1 : -1);
          a.y = clamp(a.y - push, top, Math.max(top, bottom));
          b.y = clamp(b.y + push, top, Math.max(top, bottom));
        }
      }
    }
    for (const pill of pills) this._show(pill.el, pill.x, pill.y, pill.el._opacity);

    // Agent tags.
    let casual = 0; // unselected tags shown on a narrow screen, at most 3
    const taken = [];
    for (const [id, rec] of this.agents) {
      const state = states?.get(id);
      const agent = store.agent(id);
      if (!state || !agent) {
        this._hide(rec.el);
        continue;
      }
      const selected = this.pinnedId === id || hovered === id;
      const busy = isWorking(agent);
      const moving = !isOffline(agent) && (state.walking || !state.atDesk);
      const passes = shownBy(this.filter, agent, state);
      const inFocus = focus == null || focus === agent.room_id;
      const dimmed = !selected && (!inFocus || !passes);
      const visible = this.filter !== "all" ? selected || passes : close ? inFocus || selected || busy || moving : near ? true : selected || busy || moving;
      const p = visible ? this._project(state.anchor, camera, w, h) : null;
      const fits = p && p.x >= 36 && p.x <= w - 36 && (selected || (p.y >= 82 && p.y <= h - 72));
      if (fits && !rec.w) rec.w = rec.el.offsetWidth || 0;
      if (fits && !rec.h) rec.h = rec.el.offsetHeight || 0;
      const underPill = fits && !selected && pills.some((pill) => covers(p.x, p.y, rec.w || 120, rec.h || 22, pill));
      const underTag = fits && compact && !selected && taken.some((t) => Math.abs(p.x - t.x) < 112 && Math.abs(p.y - t.y) < 42);
      if (!fits || underPill || underTag || (compact && !selected && casual >= 3)) {
        this._hide(rec.el);
        continue;
      }
      if (compact && !selected) {
        casual++;
        taken.push({ x: p.x, y: p.y });
      }
      rec.el.classList.toggle("pinned", this.pinnedId === id);
      this._show(rec.el, p.x, p.y, dimmed ? 0.24 : 1);
    }
  }

  /** Screen position of a world point, or null when it is off the frame. */
  _project(pos, camera, w, h) {
    if (this._view.copy(pos).applyMatrix4(camera.matrixWorldInverse).z > -1) return null;
    const p = this._point.copy(pos).project(camera);
    if (p.z < -1 || p.z > 1 || p.x < -1.06 || p.x > 1.06 || p.y < -1.06 || p.y > 1.06) return null;
    return { x: (p.x + 1) * 0.5 * w, y: (1 - p.y) * 0.5 * h };
  }

  /** Park a fresh label off the frame until its first projection. */
  _conceal(el) {
    el.style.visibility = "hidden";
    el.style.pointerEvents = "none";
    el.style.opacity = "0";
  }

  _hide(el) {
    if (el.style.visibility !== "hidden") el.style.visibility = "hidden";
    el._x = NaN;
  }

  _show(el, x, y, opacity) {
    if (el.style.visibility !== "visible") {
      el.style.visibility = "visible";
      el.style.pointerEvents = "auto";
    }
    if (el.style.opacity !== String(opacity)) {
      el.style.opacity = opacity;
    }
    if (el._x !== x || el._y !== y) {
      el._x = x;
      el._y = y;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
  }
}
