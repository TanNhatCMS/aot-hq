// 2D floorplan of the headquarters, drawn on a canvas from the sheet the 3D
// office is built from (office/plan.js). It is a view of its own (the "2D
// Sơ đồ" switch) and the fallback when WebGL is unavailable: click a room to
// select it, a figure for its profile; drag to pan, scroll or pinch to zoom.
import { BAYS, PLAN_W, PLAN_H, VACANT_DESKS, bayOf, deskOf, strollSpot } from "./office/plan.js";
import { STATUS_COLOR, isOffline, isWorking, shownBy } from "./agents.js";
import { STATUS_TEXT, stClass } from "./hud.js";
import { store } from "./store.js";
import { PALETTES, clamp, roundRect, drawSlab, drawRoom, roomLive, drawDesk, deskKind, deskLive } from "./office/sheet.js";
import { PACKETS, drawPerson, drawDeskLife, drawTrail, drawBubble, drawPacket } from "./office/sheetPeople.js";

const BLEED = 36; // margin around the cached sheet, so a zoomed view never shows its edge
const MAX_ZOOM = 2.4;
const HIT_RADIUS = 24; // plan units around a figure that still count as a hit
const WALKING_NOTE = "Đang di chuyển trao đổi…";
const STANDING_NOTE = "Đang thảo luận ngắn";

export function createMap(container, { onAgentClick, onRoomClick, onZoom, scene = null } = {}) {
  return new FloorPlan(container, { onAgentClick, onRoomClick, onZoom, scene });
}

class FloorPlan {
  constructor(container, { onAgentClick, onRoomClick, onZoom, scene }) {
    this.container = container;
    this.onAgentClick = onAgentClick;
    this.onRoomClick = onRoomClick;
    this.onZoom = onZoom;
    this.scene = scene; // with the 3D office built, its crowd keeps walking under the 2D view

    this.dark = false;
    this.lighting = "day";
    this.filter = "all";
    this.selected = null; // a room id, or "boardroom"
    this.pinned = null; // the agent in the spotlight
    this.hovered = null;
    this.visible = false;
    this.agents = [];
    this.desks = null;
    this.layer = null;
    this.layerKey = "";
    this.fontsReady = false;
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.clock = 0;
    this.raf = 0;
    this.pointers = new Map(); // pointer id -> position in the canvas
    this.pointerAt = null; // where the pointer last rested on the sheet
    this.drag = null;
    this.pinch = null;
    this.view = { x: 0, y: 0, zoom: 1, tx: 0, ty: 0, tzoom: 1 };

    this._buildDom();
    this.sync();

    const { signal } = new AbortController();
    const on = (target, type, handler, options) => target.addEventListener(type, handler, { ...options, signal });
    const canvas = this.canvas;
    on(canvas, "pointerdown", (e) => this._pointerDown(e));
    on(canvas, "pointermove", (e) => this._pointerMove(e));
    on(canvas, "pointerup", (e) => this._pointerUp(e));
    on(canvas, "pointercancel", (e) => this._pointerUp(e));
    on(canvas, "pointerleave", () => {
      if (!this.pointers.size) {
        this.pointerAt = null;
        this.hovered = null;
        this._hideCard();
      }
    });
    on(canvas, "wheel", (e) => this._wheel(e), { passive: false });
    on(canvas, "keydown", (e) => this._keydown(e));
    on(this.miniCanvas, "click", () => this.fit());
    on(canvas, "dblclick", () => this.fit());
    on(document, "visibilitychange", () => (document.hidden ? this._stop() : this._start()));
    new ResizeObserver(() => this.resize()).observe(container);
    // The sheet's text is measured, so it is redrawn once Inter has loaded.
    document.fonts?.ready.then(() => {
      this.fontsReady = true;
    });
  }

  _buildDom() {
    this.container.innerHTML = "";
    this.canvas = document.createElement("canvas");
    this.canvas.className = "plan";
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute(
      "aria-label",
      "Sơ đồ văn phòng — kéo để di chuyển, cuộn để thu phóng, bấm phòng hoặc agent",
    );
    this.ctx = this.canvas.getContext("2d");

    // The card that follows the pointer over a figure.
    const card = document.createElement("div");
    card.className = "map-card";
    card.hidden = true;
    card.innerHTML = `
      <div class="mc-top">
        <div class="mc-main">
          <div class="mc-name"><span class="mc-dot"></span><b></b></div>
          <div class="mc-code mono"></div>
          <p class="mc-role"></p>
        </div>
        <span class="chip status mc-status"><span class="dot"></span><span class="mc-status-text"></span></span>
      </div>
      <div class="mc-foot"><span class="mc-room"></span><span class="mono mc-stat"></span></div>
      <p class="mc-task" hidden></p>
      <p class="mc-hint">Nhấp để mở hồ sơ</p>`;
    this.card = card;
    this.cardAgent = null;

    // The overview in the corner: every bay, every figure, and the frame on screen.
    const mini = document.createElement("div");
    mini.className = "map-mini";
    mini.innerHTML = `<div class="mm-head"><span>Sơ đồ tổng thể</span><span class="mono">1000×650</span></div>`;
    this.miniCanvas = document.createElement("canvas");
    this.miniCanvas.width = 300;
    this.miniCanvas.height = 196;
    this.miniCanvas.title = "Về toàn cảnh";
    this.miniCtx = this.miniCanvas.getContext("2d");
    mini.append(this.miniCanvas);

    this.container.append(this.canvas, mini, card);
  }

  get palette() {
    return this.dark ? PALETTES.dark : PALETTES.light;
  }

  /* ---------- State ---------- */

  sync(agents = [...store.agents.values()]) {
    this.agents = agents;
    this.desks = null;
  }

  setSelected(roomId) {
    this.selected = roomId;
  }

  setPinned(agentId) {
    this.pinned = agentId;
  }

  setFilter(filter) {
    this.filter = filter;
  }

  setDark(dark) {
    this.dark = dark;
  }

  setLighting(name) {
    this.lighting = name;
  }

  setVisible(visible) {
    this.visible = visible;
    if (visible) {
      this.resize();
      this._start();
    } else {
    this._stop();
    this.pointerAt = null;
    this._hideCard();
    this.pointers.clear();
    this.drag = null;
    this.pinch = null;
  }
  }

  /* ---------- Camera ---------- */

  /** A phone is too narrow for the sheet at the usual minimum, so there it may shrink further. */
  get minZoom() {
    return this.width < 640 ? 0.3 : 0.45;
  }

  /** Centre the whole sheet in the viewport, below the toolbar. */
  fit() {
    if (!this.width) return;
    const side = this.width < 640 ? 18 : 34;
    const toolbar = this.container.parentElement?.querySelector(".vp-toolbar");
    const top = toolbar ? toolbar.offsetTop + toolbar.offsetHeight + 6 : 62;
    const availW = Math.max(180, this.width - side * 2);
    const availH = Math.max(160, this.height - top - 28);
    const zoom = clamp(Math.min(availW / PLAN_W, availH / PLAN_H), this.minZoom, 1.55);
    Object.assign(this.view, {
      tx: (this.width - PLAN_W * zoom) / 2,
      ty: top + (availH - PLAN_H * zoom) / 2,
      tzoom: zoom,
    });
    this.view.x = this.view.tx;
    this.view.y = this.view.ty;
    this.view.zoom = zoom;
    this.onZoom?.(zoom);
  }

  zoomBy(factor) {
    this._zoomAt(factor, this.width / 2, this.height / 2);
  }

  _zoomAt(factor, px, py) {
    const v = this.view;
    const zoom = clamp(v.tzoom * factor, this.minZoom, MAX_ZOOM);
    // The point under the pointer stays put.
    v.tx = px - ((px - v.tx) / v.tzoom) * zoom;
    v.ty = py - ((py - v.ty) / v.tzoom) * zoom;
    v.tzoom = zoom;
    this._clampPan();
    this.onZoom?.(zoom);
  }

  _clampPan() {
    const v = this.view;
    const margin = 80; // this much of the sheet always stays on screen
    v.tx = clamp(v.tx, margin - PLAN_W * v.tzoom, this.width - margin);
    v.ty = clamp(v.ty, margin - PLAN_H * v.tzoom, this.height - margin);
  }

  resize() {
    const width = Math.floor(this.container.clientWidth);
    const height = Math.floor(this.container.clientHeight);
    if (width < 10 || height < 10) return; // hidden: nothing to size
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (width === this.width && height === this.height && dpr === this.dpr) return;
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.fit();
  }

  /* ---------- Loop ---------- */

  _start() {
    if (this.raf || !this.visible || document.hidden) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this._frame);
  }

  _stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  _frame = (now) => {
    this.raf = 0;
    if (!this.visible || document.hidden) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    this.clock = now;
    const v = this.view;
    const k = 1 - Math.exp(-15 * dt);
    v.x += (v.tx - v.x) * k;
    v.y += (v.ty - v.y) * k;
    v.zoom += (v.tzoom - v.zoom) * k;
    this.scene?.stepAgents(dt);
    this._render(now);
    // Whoever is under a resting pointer changes as the sheet moves and people walk.
    if (this.pointerAt && !this.pointers.size) this._hover(this.pointerAt);
    this.raf = requestAnimationFrame(this._frame);
  };

  /* ---------- Where everyone is ---------- */

  _pose(agent) {
    const live = this.scene?.agents.meshes.get(agent.id);
    if (live) {
      return {
        x: live.x, y: live.y, vx: live.vx, vy: live.vy,
        walking: live.walking, home: live.atDesk,
        target: live.walking ? { x: live.targetX, y: live.targetY } : null,
      };
    }
    // Without the 3D office there is no crowd to animate: people are at
    // their desk, or at the spot the server last sent them strolling to.
    const desk = deskOf(agent);
    const away =
      agent.status === "idle" && !desk.chief && (agent.x !== agent.home_x || agent.z !== agent.home_z);
    const spot = away ? strollSpot(desk, agent.x - agent.home_x, agent.z - agent.home_z) : desk;
    return { x: spot.x, y: spot.y, vx: 0, vy: 0, walking: false, home: !away, target: null };
  }

  /** True when a figure is washed out: another room is selected, or the filter hides it. */
  _dimmed(agent, pose) {
    return this._roomDimmed(agent) || !shownBy(this.filter, agent, pose);
  }

  _roomDimmed(agent) {
    return this.selected != null && this.selected !== agent.room_id;
  }

  _desks() {
    this.desks ??= [
      ...VACANT_DESKS.map((spot) => ({ ...spot, bay: bayOf(spot.bay) })),
      ...this.agents.map((agent) => deskOf(agent)),
    ];
    return this.desks;
  }

  /** The badge in a bay's corner: its head count, and how many are on a job. */
  _counts() {
    const badge = (total, active) =>
      active > 0 ? { label: `${active}/${total} LIVE`, live: true } : { label: String(total), live: false };
    const counts = new Map(BAYS.map((bay) => [bay.id, { total: 0, active: 0 }]));
    for (const agent of this.agents) {
      const count = counts.get(agent.room_id);
      if (!count) continue;
      count.total++;
      if (!isOffline(agent) && agent.status !== "idle") count.active++;
    }
    // The boardroom seats missions, not departments: one per open mission.
    const open = [...store.missions.values()].filter((m) => m.status !== "completed").length;
    return new Map([...counts].map(([id, { total, active }]) => [id, id === "boardroom" ? badge(open, 0) : badge(total, active)]));
  }

  _packets(poses) {
    const packets = [];
    let index = 0;
    for (const mission of store.missions.values()) {
      const style = PACKETS[mission.status];
      const lead = poses.get(mission.lead_agent_id);
      if (!style || !lead) continue;
      for (const id of mission.specialist_ids ?? []) {
        const specialist = poses.get(id);
        if (!specialist) continue;
        // Each packet leaves a moment after the previous one.
        const at = (this.clock + index * 700) % 2200;
        index++;
        packets.push(
          style.fromLead
            ? { from: lead, to: specialist, label: style.label, colour: style.colour, at }
            : { from: specialist, to: lead, label: style.label, colour: style.colour, at },
        );
      }
    }
    return packets;
  }

  /* ---------- Drawing ---------- */

  _render(now) {
    const { ctx, width, height, dpr, view } = this;
    const p = this.palette;
    const poses = new Map(this.agents.map((agent) => [agent.id, this._pose(agent)]));
    const busy = this.agents.some(isWorking);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = p.void;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.zoom, view.zoom);
    ctx.drawImage(this._layer(), -BLEED, -BLEED, PLAN_W + BLEED * 2, PLAN_H + BLEED * 2);

    // The parts of the bays that move.
    for (const bay of BAYS) {
      ctx.save();
      if (this.selected != null && this.selected !== bay.id) ctx.globalAlpha = 0.36;
      roomLive(ctx, bay, p, now, busy);
      ctx.restore();
    }

    // Desk screens and the life on them, for everyone sitting at their desk.
    for (const agent of this.agents) {
      const pose = poses.get(agent.id);
      if (isOffline(agent) || pose.walking || !pose.home) continue;
      const desk = deskOf(agent);
      const dimmed = this._dimmed(agent, pose);
      if (agent.status !== "idle") {
        ctx.save();
        if (dimmed) ctx.globalAlpha = 0.34;
        deskLive(ctx, desk, p, deskKind(desk.bay.id, desk.chief), now);
        ctx.restore();
      }
      ctx.save();
      drawDeskLife(ctx, {
        agent, x: desk.x, y: desk.y, chief: Boolean(desk.chief),
        busy: isWorking(agent), dark: this.dark, dimmed, now,
      });
      ctx.restore();
    }

    for (const agent of this.agents) {
      if (isOffline(agent)) continue;
      const pose = poses.get(agent.id);
      drawTrail(ctx, {
        ...pose, colour: agent.color || "#38bdf8", dark: this.dark, dimmed: this._dimmed(agent, pose), now,
      });
    }

    const packets = this._packets(poses);
    for (const packet of packets) drawPacket(ctx, { ...packet, now, dark: this.dark });

    // Whoever is further down the sheet is drawn last, over the rest.
    const order = [...this.agents].sort((a, b) => poses.get(a.id).y - poses.get(b.id).y);
    for (const agent of order) {
      const pose = poses.get(agent.id);
      const desk = deskOf(agent);
      drawPerson(ctx, {
        agent, ...pose,
        chief: Boolean(desk.chief), accessory: desk.accessory,
        colour: STATUS_COLOR[isOffline(agent) ? "offline" : agent.status] ?? STATUS_COLOR.idle,
        offline: isOffline(agent), busy: isWorking(agent),
        dimmed: this._dimmed(agent, pose),
        selected: this.pinned === agent.id, hovered: this.hovered === agent.id,
        zoom: view.zoom, dark: this.dark, now,
      });
    }
    for (const agent of order) {
      if (isOffline(agent)) continue;
      const pose = poses.get(agent.id);
      if (this.filter !== "all" && this.pinned !== agent.id && !shownBy(this.filter, agent, pose)) continue;
      const task = String(agent.current_task ?? "").trim();
      // Somebody crossing the floor without a task still says what they are up to.
      const text = task || (pose.walking ? WALKING_NOTE : pose.home ? "" : STANDING_NOTE);
      if (!text) continue;
      drawBubble(ctx, {
        text, colour: STATUS_COLOR[agent.status] ?? "#38bdf8", x: pose.x, y: pose.y,
        dark: this.dark, dimmed: this._roomDimmed(agent),
      });
    }
    ctx.restore();
    this._mini(poses, packets);
  }

  /**
   * The sheet without its people, cached: it only changes with the theme,
   * the lighting, the selection, the roster or the head counts.
   */
  _layer() {
    // Zoomed well in, the cache is rasterised finer so its text stays sharp.
    const scale = Math.min(3, this.dpr * (this.view.tzoom > 1.4 ? 2 : 1));
    const counts = this._counts();
    const key = [
      this.dark, this.lighting, this.selected, scale, this.fontsReady,
      this.agents.map((a) => `${a.id}:${a.room_id}`).join(","),
      [...counts.values()].map((c) => c.label).join(","),
    ].join("|");
    if (key === this.layerKey) return this.layer;
    this.layerKey = key;
    this.layer ??= document.createElement("canvas");
    const w = Math.round((PLAN_W + BLEED * 2) * scale);
    const h = Math.round((PLAN_H + BLEED * 2) * scale);
    if (this.layer.width !== w || this.layer.height !== h) {
      this.layer.width = w;
      this.layer.height = h;
    }
    const ctx = this.layer.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(scale, 0, 0, scale, BLEED * scale, BLEED * scale);
    this._drawSheet(ctx, counts);
    return this.layer;
  }

  _drawSheet(ctx, counts) {
    const p = this.palette;
    drawSlab(ctx, p);
    for (const bay of BAYS) {
      drawRoom(ctx, bay, p, {
        focused: this.selected === bay.id,
        dimmed: this.selected != null && this.selected !== bay.id,
        badge: counts.get(bay.id),
      });
    }
    for (const desk of this._desks()) {
      drawDesk(ctx, desk, p, {
        kind: deskKind(desk.bay.id, desk.chief), chief: Boolean(desk.chief),
        dim: this.selected != null && this.selected !== desk.bay.id,
      });
    }
    this._lightWash(ctx);
  }

  /** A tint over the whole sheet for the lighting mood of the 3D office. */
  _lightWash(ctx) {
    const box = [10, 10, PLAN_W - 20, PLAN_H - 20];
    ctx.save();
    if (this.lighting === "sunset") {
      const warm = ctx.createLinearGradient(0, 0, PLAN_W, PLAN_H);
      warm.addColorStop(0, "rgba(255, 190, 118, 0.22)");
      warm.addColorStop(0.55, "rgba(251, 146, 60, 0.12)");
      warm.addColorStop(1, "rgba(254, 215, 170, 0.05)");
      ctx.fillStyle = warm;
      ctx.fillRect(...box);
      this._glow(ctx, 500, 260, 380, "253, 186, 116", 0.16, box);
    } else if (this.lighting === "night") {
      ctx.fillStyle = this.dark ? "rgba(14, 165, 233, 0.06)" : "rgba(15, 23, 42, 0.18)";
      ctx.fillRect(...box);
      this._glow(ctx, 500, 260, 290, "251, 191, 36", 0.14, box);
    } else if (this.lighting === "morning") {
      const cool = ctx.createLinearGradient(PLAN_W, 0, 0, PLAN_H);
      cool.addColorStop(0, "rgba(219, 234, 254, 0.16)");
      cool.addColorStop(1, "rgba(219, 234, 254, 0)");
      ctx.fillStyle = cool;
      ctx.fillRect(...box);
    }
    ctx.restore();
  }

  _glow(ctx, x, y, radius, rgb, alpha, box) {
    const glow = ctx.createRadialGradient(x, y, 20, x, y, radius);
    glow.addColorStop(0, `rgba(${rgb}, ${alpha})`);
    glow.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(...box);
  }

  _mini(poses, packets) {
    const ctx = this.miniCtx;
    const p = this.palette;
    const v = this.view;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = p.miniBg;
    ctx.fillRect(0, 0, 300, 196);
    ctx.setTransform(0.3, 0, 0, 0.3, 0, 0.5);
    for (const bay of BAYS) {
      const chosen = this.selected === bay.id;
      ctx.fillStyle = !chosen && this.selected != null ? p.miniRoomOff : p.miniRoom;
      ctx.strokeStyle = chosen ? bay.accent : p.miniEdge;
      ctx.lineWidth = chosen ? 6 : 3;
      roundRect(ctx, bay.x, bay.y, bay.width, bay.height, 6);
      ctx.fill();
      ctx.stroke();
    }
    ctx.lineWidth = 5;
    ctx.globalAlpha = 0.75;
    for (const { from, to, colour } of packets) {
      ctx.strokeStyle = colour;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const agent of this.agents) {
      const pose = poses.get(agent.id);
      const active = !isOffline(agent) && agent.status !== "idle";
      ctx.globalAlpha = agent.enabled === false ? 0.35 : 0.95;
      ctx.fillStyle = deskOf(agent).chief ? "#f59e0b" : active ? "#10b981" : agent.color || "#38bdf8";
      ctx.beginPath();
      ctx.arc(pose.x, pose.y, deskOf(agent).chief ? 17 : active ? 14 : 10, 0, Math.PI * 2);
      ctx.fill();
    }
    // The frame that is on screen right now.
    const x = Math.max(0, -v.x / v.zoom);
    const y = Math.max(0, -v.y / v.zoom);
    ctx.fillStyle = this.dark ? "rgba(56, 189, 248, 0.08)" : "rgba(2, 132, 199, 0.1)";
    ctx.strokeStyle = this.dark ? "#38bdf8" : "#0284c7";
    ctx.lineWidth = 7;
    const left = Math.max(0, -v.x / v.zoom);
    const top = Math.max(0, -v.y / v.zoom);
    const right = Math.min(PLAN_W, (this.width - v.x) / v.zoom);
    const bottom = Math.min(PLAN_H, (this.height - v.y) / v.zoom);
    roundRect(ctx, left, top, Math.max(0, right - left), Math.max(0, bottom - top), 8);
    ctx.fill();
    ctx.stroke();
  }

  /* ---------- The pointer ---------- */

  /** The card that follows the pointer while it rests on a figure. */
  _showCard(agent, at) {
    const card = this.card;
    if (this.cardAgent !== agent.id) {
      this.cardAgent = agent.id;
      const q = (selector) => card.querySelector(selector);
      const status = isOffline(agent) ? "offline" : agent.status;
      q(".mc-dot").style.background = agent.color || "#38bdf8";
      q(".mc-name b").textContent = agent.name;
      q(".mc-code").textContent = deskOf(agent).code;
      q(".mc-role").textContent = agent.role;
      q(".mc-status").className = `chip status mc-status ${stClass(status)}`;
      q(".mc-status-text").textContent = STATUS_TEXT[status] ?? "Ngoại tuyến";
      q(".mc-room").textContent = store.room(agent.room_id)?.name ?? "Phòng Hợp";
      q(".mc-stat").textContent =
        `CL ${Math.round((agent.quality || 0) * 100)}% · TC ${Math.round((agent.confidence || 0) * 100)}%`;
      const task = q(".mc-task");
      task.hidden = !agent.current_task;
      task.textContent = agent.current_task ? `“${agent.current_task}”` : "";
    }
    card.hidden = false;
    const x = clamp(at.x + 16, 12, Math.max(12, this.width - 252));
    const y = clamp(at.y - 14, 52, Math.max(52, this.height - 170));
    card.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  }

  _hideCard() {
    this.card.hidden = true;
    this.cardAgent = null;
  }

  _at(event) {
    const box = this.canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  _toPlan({ x, y }) {
    const v = this.view;
    return { x: (x - v.x) / v.zoom, y: (y - v.y) / v.zoom };
  }

  /** The figure nearest to a canvas position, if one is close enough to pick. */
  _agentAt(at) {
    const { x, y } = this._toPlan(at);
    let best = HIT_RADIUS;
    let found = null;
    for (const agent of this.agents) {
      const pose = this._pose(agent);
      const gap = Math.hypot(x - pose.x, y - pose.y);
      if (gap <= best) {
        best = gap;
        found = agent;
      }
    }
    return found;
  }

  _pointerDown(event) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    this.canvas.setPointerCapture(event.pointerId);
    this.canvas.focus({ preventScroll: true });
    this.pointers.set(event.pointerId, this._at(event));
    if (this.pointers.size === 1) {
      this.drag = { x: event.clientX, y: event.clientY, tx: this.view.tx, ty: this.view.ty, moved: false };
    } else if (this.pointers.size === 2) {
      // A second finger turns the drag into a pinch.
      this.drag = null;
      const [a, b] = [...this.pointers.values()];
      this.pinch = {
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        zoom: this.view.tzoom,
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        tx: this.view.tx,
        ty: this.view.ty,
      };
    }
    this._hideCard();
  }

  _pointerMove(event) {
    if (this.pointers.has(event.pointerId)) this.pointers.set(event.pointerId, this._at(event));
    if (this.pinch && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const zoom = clamp(this.pinch.zoom * (dist / this.pinch.dist), this.minZoom, MAX_ZOOM);
      // The plan point that was under the middle of the fingers stays there.
      const { x, y, zoom: was, tx, ty } = this.pinch;
      Object.assign(this.view, {
        tzoom: zoom,
        tx: (a.x + b.x) / 2 - ((x - tx) / was) * zoom,
        ty: (a.y + b.y) / 2 - ((y - ty) / was) * zoom,
      });
      this._clampPan();
      this.onZoom?.(zoom);
      return;
    }
    if (this.drag) {
      const dx = event.clientX - this.drag.x;
      const dy = event.clientY - this.drag.y;
      if (!this.drag.moved && Math.hypot(dx, dy) > 4) {
        this.drag.moved = true;
        this.canvas.classList.add("dragging");
        this.hovered = null;
      }
      if (this.drag.moved) {
        Object.assign(this.view, { tx: this.drag.tx + dx, ty: this.drag.ty + dy });
        this._clampPan();
        this.view.x = this.view.tx;
        this.view.y = this.view.ty;
      }
      return;
    }
    this.pointerAt = this._at(event);
    this._hover(this.pointerAt);
  }

  _pointerUp(event) {
    const drag = this.drag;
    this.pointers.delete(event.pointerId);
    if (this.pointers.size > 0) {
      // One finger of a pinch is still down: it does not become a drag.
      this.drag = null;
      return;
    }
    this.canvas.classList.remove("dragging");
    this.drag = null;
    this.pinch = null;
    this.pointerAt = this._at(event);
    if (drag && !drag.moved) this._tap(this.pointerAt);
    else if (drag?.moved) this._hover(this.pointerAt);
  }

  _hover(at) {
    const agent = this._agentAt(at);
    this.hovered = agent?.id ?? null;
    this.canvas.style.cursor = agent ? "pointer" : "grab";
    if (agent) this._showCard(agent, at);
    else this._hideCard();
  }

  /** A click on a figure opens its profile; anywhere else it selects the bay. */
  _tap(at) {
    const agent = this._agentAt(at);
    if (agent) return this.onAgentClick?.(agent);
    const { x, y } = this._toPlan(at);
    const bay = BAYS.find((b) => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height);
    if (bay) this.onRoomClick?.(bay.id);
  }

  _wheel(event) {
    event.preventDefault();
    const at = this._at(event);
    this._zoomAt(event.deltaY < 0 ? 1.1 : 1 / 1.1, at.x, at.y);
  }

  _keydown(event) {
    const step = 60;
    const pan = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[event.key];
    if (pan) {
      event.preventDefault();
      Object.assign(this.view, { tx: this.view.tx + pan[0], ty: this.view.ty + pan[1] });
      this._clampPan();
    } else if (event.key === "+" || event.key === "=") this.zoomBy(1.18);
    else if (event.key === "-" || event.key === "_") this.zoomBy(1 / 1.18);
    else if (event.key === "0") this.fit();
  }
}
