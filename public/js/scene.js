// The 3D headquarters: a 1000 × 650 sheet (office/plan.js) carrying the
// building shell, the furniture and the agent figures, under a narrow-lens
// orbit camera. Four lighting moods blend into one another; the materials
// come in a daylight and a night set that follows the UI theme.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { OrbitCamera } from "./camera.js";
import { AgentCrowd, isWorking } from "./agents.js";
import { createMaterials } from "./office/materials.js";
import { buildBuilding } from "./office/building.js";
import { buildProps, loadFurniture } from "./office/props.js";
import { BAYS, LIGHT_POOLS, bayOf, toX, toZ } from "./office/plan.js";
import { store } from "./store.js";

/** The void behind and below the model, per material set. */
const VOID = { daylight: "#eaf0f8", dark: "#07090d" };

/**
 * Lighting moods. Each takes the material set (`day` = daylight) and returns
 * plain values that can be blended: `null` for `bg` means the theme's void.
 */
const MOODS = {
  day: (day) => ({
    bg: null,
    fog: day ? 35e-6 : 65e-6,
    exposure: day ? 0.88 : 1.08,
    env: day ? 0.5 : 0.72,
    ambient: day ? 0.04 : 0.14,
    hemiSky: day ? "#dbeafe" : "#7aa2d4",
    hemiGround: day ? "#9a7248" : "#1e293b",
    hemi: day ? 0.48 : 0.4,
    keyColor: day ? "#fff6e6" : "#c7dcf5",
    key: day ? 1.85 : 0.85,
    keyPos: [460, 680, 360],
    rimColor: day ? "#bae6fd" : "#38bdf8",
    rim: day ? 0.22 : 0.55,
    poolFocal: "#ffd291",
    poolCool: "#ffd291",
    poolWarm: "#ffd291",
    focal: day ? 2.8 : 38,
    wing: day ? 1.4 : 24,
    distance: day ? 220 : 290,
    decay: day ? 1.6 : 1.2,
    dual: false,
    boost: 1,
  }),
  morning: (day) => ({
    bg: day ? "#e4effa" : null,
    fog: day ? 35e-6 : 65e-6,
    exposure: day ? 0.93 : 1.06,
    env: day ? 0.62 : 0.74,
    ambient: day ? 0.07 : 0.16,
    hemiSky: "#dbeafe",
    hemiGround: day ? "#9aa8ba" : "#27364b",
    hemi: day ? 0.62 : 0.52,
    keyColor: "#f0f7ff",
    key: day ? 2.02 : 1.25,
    keyPos: [630, 560, 175],
    rimColor: "#e0f2fe",
    rim: day ? 0.36 : 0.58,
    poolFocal: "#fff4db",
    poolCool: "#e0f2fe",
    poolWarm: "#fff4db",
    focal: day ? 3.2 : 24,
    wing: day ? 1.8 : 15,
    distance: 240,
    decay: 1.45,
    dual: false,
    boost: 1.05,
  }),
  sunset: (day) => ({
    bg: day ? "#f3e5d0" : "#140e0b",
    fog: day ? 45e-6 : 6e-5,
    exposure: day ? 0.94 : 1.08,
    env: day ? 0.54 : 0.65,
    ambient: day ? 0.08 : 0.12,
    hemiSky: "#fde68a",
    hemiGround: day ? "#8f5930" : "#422714",
    hemi: day ? 0.58 : 0.48,
    keyColor: "#ffbe76",
    key: day ? 2.15 : 1.55,
    keyPos: [-590, 295, 410],
    rimColor: "#fb923c",
    rim: day ? 0.44 : 0.62,
    poolFocal: "#ffb357",
    poolCool: "#ffc273",
    poolWarm: "#ffb85c",
    focal: day ? 26 : 42,
    wing: day ? 16 : 26,
    distance: 285,
    decay: 1.28,
    dual: false,
    boost: 1.4,
  }),
  night: () => ({
    bg: "#09101d",
    fog: 55e-6,
    exposure: 1.06,
    env: 0.24,
    ambient: 0.09,
    hemiSky: "#1e3a5f",
    hemiGround: "#0f172a",
    hemi: 0.28,
    keyColor: "#7dd3fc",
    key: 0.55,
    keyPos: [-380, 610, -400],
    rimColor: "#38bdf8",
    rim: 0.65,
    poolFocal: "#ffbe6b",
    poolCool: "#60a5fa",
    poolWarm: "#fbbf24",
    focal: 46,
    wing: 29,
    distance: 320,
    decay: 1.15,
    dual: true,
    boost: 1.85,
  }),
};

const COLOR_KEYS = ["bg", "hemiSky", "hemiGround", "keyColor", "rimColor", "poolFocal", "poolCool", "poolWarm"];

/** A mood as live THREE objects (colors, vectors) that can be lerped. */
function moodState(name, set) {
  const raw = (MOODS[name] ?? MOODS.day)(set === "daylight");
  const state = { ...raw, keyPos: new THREE.Vector3(...raw.keyPos) };
  for (const key of COLOR_KEYS) state[key] = new THREE.Color(raw[key] ?? VOID[set] ?? VOID.daylight);
  state.void = raw.bg == null;
  return state;
}

const nearly = (a, b, tolerance) =>
  Math.abs(a.r - b.r) <= tolerance && Math.abs(a.g - b.g) <= tolerance && Math.abs(a.b - b.b) <= tolerance;

export class OfficeScene {
  constructor(canvas, { onRoomClick, onAgentClick, onFrame, onInteract }) {
    this.canvas = canvas;
    this.onRoomClick = onRoomClick ?? null;
    this.onAgentClick = onAgentClick ?? null;
    this.onFrame = onFrame ?? null;
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.disposed = false;
    this.paused = false;
    this.raf = 0;
    this.time = 0;
    this.frameNo = 0;
    this.shadowsDirty = true;
    this.selectedBay = null; // bay chosen in the UI (gets the veil)
    this.veilId = null;
    this.focusId = null; // department the camera is looking at (figures fade)
    this.set = "daylight"; // which material set is built
    this.mood = "day";
    this.built = false; // furniture + shell are in the scene
    this._busy = new Map(); // agent id -> its screens are lit
    this._listeners = new AbortController();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Shadows are re-rendered only when something that casts them moved.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;

    this.scene = new THREE.Scene();
    this.world = new THREE.Group();
    this.scene.add(this.world);
    this.emissive = []; // [material, base intensity] for the mood's glow boost

    // Soft studio reflections for the glass and the metal.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envMap = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();
    this.scene.environment = this.envMap;

    this._lights();
    this.rig = new OrbitCamera(canvas, { onInteract, reducedMotion: this.reducedMotion });
    this.agents = new AgentCrowd(this.scene);
    this._bindPointer();
    this._resize();
    this._onResize = () => this._resize();
    window.addEventListener("resize", this._onResize);
    this._onVisibility = () => (document.hidden ? this._stop() : this._start());
    document.addEventListener("visibilitychange", this._onVisibility);

    // `ready` settles once the kit has loaded and the shell is standing.
    this.ready = this._build();
  }

  _lights() {
    this.ambient = new THREE.AmbientLight("#ffffff", 0.04);
    this.hemi = new THREE.HemisphereLight("#dbeafe", "#9a7248", 0.48);
    this.key = new THREE.DirectionalLight("#fff6e6", 1.85);
    this.key.position.set(460, 680, 360);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1536, 1536);
    this.key.shadow.radius = 2;
    this.key.shadow.bias = -5e-4;
    this.key.shadow.normalBias = 0.02;
    Object.assign(this.key.shadow.camera, { near: 120, far: 2400, left: -740, right: 740, top: 560, bottom: -560 });
    this.key.shadow.camera.updateProjectionMatrix();
    this.rim = new THREE.DirectionalLight("#bae6fd", 0.22);
    this.rim.position.set(-450, 380, -380);
    this.scene.add(this.ambient, this.hemi, this.key, this.rim);
    this.pools = LIGHT_POOLS.map((spec) => {
      const light = new THREE.PointLight("#ffd291", spec.focal ? 2.8 : 1.4, 220, 1.6);
      light.position.set(toX(spec.x), spec.y3d, toZ(spec.y));
      this.scene.add(light);
      return { light, spec };
    });
  }

  async _build() {
    this.furniture = await loadFurniture();
    this._buildWorld();
    this.agents.sync([...store.agents.values()]);
    this.light = moodState(this.mood, this.set);
    this.goal = moodState(this.mood, this.set);
    this.blending = false;
    this._pushLighting();
    this.built = true;
    return true;
  }

  /** (Re)build the shell and the furniture for the current material set. */
  _buildWorld() {
    this._disposeWorld();
    this.materials = createMaterials(this.set === "dark", this.renderer.capabilities.getMaxAnisotropy());
    this.building = buildBuilding(this.materials);
    this.world.add(this.building.group);
    this.props = buildProps(this.furniture, this.materials, [...store.agents.values()], this.set === "dark");
    this.world.add(this.props.group);
    this.building.setFocus(this.veilId);
    this.agents.setFocus(this.focusId);
    this.emissive = [];
    this.world.traverse((obj) => {
      if (!obj.isMesh) return;
      for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
        if (mat?.isMeshStandardMaterial && (mat.emissiveMap || mat.emissiveIntensity > 0.15)) {
          this.emissive.push([mat, mat.emissiveIntensity]);
        }
      }
    });
    this._busy.clear();
    this.shadowsDirty = true;
  }

  _disposeWorld() {
    if (!this.props) return;
    const { geometries: kit } = this.furniture;
    this.props.dispose();
    this.materials.dispose();
    for (const group of [this.props.group, this.building.group]) {
      this.world.remove(group);
      group.traverse((obj) => {
        if (!obj.isMesh) return;
        // Kit geometries belong to the loader and are used again.
        if (obj.geometry && !kit.has(obj.geometry)) obj.geometry.dispose();
        for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) mat?.dispose();
      });
    }
    this.props = this.building = null;
  }

  /* ---------- Lighting ---------- */

  /** Switch the material set (daylight / dark) without touching the lights. */
  setMood(set) {
    if (set !== "dark" && set !== "daylight") set = "daylight";
    if (set === this.set && this.building) return;
    this.set = set;
    if (!this.furniture) return; // still loading: _build() picks it up
    this._buildWorld();
    // The void colour belongs to the set, so a mood pointing at it follows.
    if (this.light?.void) {
      this.light.bg.set(VOID[set]);
      this.goal.bg.set(VOID[set]);
      this._pushLighting();
    }
  }

  /** Choose a lighting mood; it eases in over the next frames. */
  setLighting(name) {
    if (!MOODS[name]) name = "day";
    this.mood = name;
    if (!this.light) return; // _build() applies it directly
    this.goal = moodState(name, this.set);
    this.blending = !this.reducedMotion;
    if (!this.blending) {
      this.light = moodState(name, this.set);
      this._pushLighting();
    }
  }

  _blendLighting(dt) {
    if (!this.blending) return;
    const now = this.light;
    const goal = this.goal;
    const k = 1 - Math.exp(-7.5 * dt);
    let settled = true;
    for (const key of COLOR_KEYS) {
      if (nearly(now[key], goal[key], 5e-4)) now[key].copy(goal[key]);
      else {
        now[key].lerp(goal[key], k);
        settled = false;
      }
    }
    for (const key of ["fog", "exposure", "env", "ambient", "hemi", "key", "rim", "focal", "wing", "distance", "decay", "boost"]) {
      if (Math.abs(now[key] - goal[key]) <= 1e-6) now[key] = goal[key];
      else {
        now[key] += (goal[key] - now[key]) * k;
        settled = false;
      }
    }
    if (now.keyPos.distanceTo(goal.keyPos) > 1e-4) {
      now.keyPos.lerp(goal.keyPos, k);
      settled = false;
    } else now.keyPos.copy(goal.keyPos);
    now.dual = goal.dual;
    now.void = goal.void;
    this._pushLighting();
    if (settled) this.blending = false;
  }

  _pushLighting() {
    const L = this.light;
    const { renderer, scene } = this;
    renderer.setClearColor(L.bg, 1);
    scene.background = L.bg;
    if (scene.fog) {
      scene.fog.color.copy(L.bg);
      scene.fog.density = L.fog;
    } else scene.fog = new THREE.FogExp2(L.bg.getHex(), L.fog);
    renderer.toneMappingExposure = L.exposure;
    scene.environmentIntensity = L.env;
    this.ambient.intensity = L.ambient;
    this.hemi.color.copy(L.hemiSky);
    this.hemi.groundColor.copy(L.hemiGround);
    this.hemi.intensity = L.hemi;
    this.key.color.copy(L.keyColor);
    this.key.intensity = L.key;
    this.key.position.copy(L.keyPos);
    this.rim.color.copy(L.rimColor);
    this.rim.intensity = L.rim;
    for (const { light, spec } of this.pools) {
      light.color.copy(spec.focal ? L.poolFocal : L.dual && spec.cool ? L.poolCool : L.poolWarm);
      light.intensity = spec.focal ? L.focal : L.wing;
      light.distance = L.distance;
      light.decay = L.decay;
    }
    for (const [mat, base] of this.emissive) mat.emissiveIntensity = base * L.boost;
    this.shadowsDirty = true;
  }

  /* ---------- World state driven by the UI ---------- */

  focusRoom(room) {
    const bay = bayOf(room?.id);
    if (bay) this.focusBay(bay);
  }

  /** Frame one bay (the boardroom has no room of its own). */
  focusBay(bay) {
    this.selectedBay = bay.id;
    this.rig.focusBay(bay);
  }

  /** A named camera preset; `focus` is the point a follow preset tracks. */
  viewPreset(name, focus = null) {
    this.selectedBay = null;
    this.rig.go(name, focus);
  }

  resetView() {
    this.selectedBay = null;
    this.rig.go("overview");
  }

  focusAgent(agent) {
    const state = this.agents.meshes.get(agent?.id);
    if (!state) return;
    this.rig.focusPoint(toX(state.x), toZ(state.atDesk ? state.y - 3 : state.y));
  }

  /** Keep the camera on an agent; `null` releases it. */
  setFollowAgent(agentId) {
    this.rig.setFollow(agentId ? () => this.agents.meshes.get(agentId)?.anchor ?? null : null);
  }

  setPinned(agentId) {
    this.agents.setPinned(agentId);
  }

  setFilter(filter) {
    this.agents.setFilter(filter);
  }

  setSpin(on) {
    if (on) this.rig.go("orbit");
    else this.rig.spinning = false;
  }

  get spinning() {
    return this.rig.spinning;
  }

  zoomBy(factor) {
    this.rig.zoomBy(factor);
  }

  /** Close enough for every agent tag to be readable. */
  isNear() {
    return this.rig.view.distance <= 1350;
  }

  /** Close enough that the bay under the camera target takes the focus. */
  isClose() {
    return this.rig.view.distance <= 1050;
  }

  resize() {
    this._resize();
  }

  _resize() {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.rig.resize(w, h);
  }

  /* ---------- Picking ---------- */

  _bindPointer() {
    const el = this.canvas;
    const on = (type, fn) => el.addEventListener(type, fn, { signal: this._listeners.signal });
    let downAt = null;
    on("pointerdown", (e) => {
      downAt = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
    });
    on("pointerup", (e) => {
      if (!downAt) return;
      const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
      downAt = null;
      if (moved > 5) return; // that was a drag
      const hit = this._pick(e);
      if (hit?.agentId) {
        const agent = store.agent(hit.agentId);
        if (agent) this.onAgentClick?.(agent);
      } else if (hit?.bayId) {
        const room = store.room(hit.bayId);
        if (room) this.onRoomClick?.(room);
      }
    });
    on("pointermove", (e) => {
      const hit = this._pick(e);
      const agentId = hit?.agentId ?? null;
      if (agentId !== this.agents.hovered) {
        this.agents.setHover(agentId);
        el.style.cursor = agentId || hit?.bayId ? "pointer" : "";
      }
    });
    on("pointerleave", () => {
      this.agents.setHover(null);
      el.style.cursor = "";
    });
  }

  _pick(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointer, this.rig.camera);
    const figure = this.raycaster.intersectObjects(this.agents.pickables, false);
    if (figure.length > 0) return { agentId: figure[0].object.userData.agentId };
    if (this.building) {
      const floor = this.raycaster.intersectObjects(this.building.floors, false);
      if (floor.length > 0) return { bayId: floor[0].object.userData.bayId };
    }
    return null;
  }

  /* ---------- Frame loop ---------- */

  /** Desk screens follow their agent; a change is applied once. */
  _syncScreens() {
    for (const [id, state] of this.agents.meshes) {
      const lit = isWorking(state.agent);
      if (this._busy.get(id) !== lit) {
        this._busy.set(id, lit);
        this.props.setBusy(id, lit);
      }
    }
  }

  /**
   * Two kinds of focus. The veil (other bays washed out) follows the bay the
   * user selected; figures and labels outside the department the camera is
   * looking at — a preset, or the bay under the target when zoomed in — fade.
   */
  _updateFocus() {
    if (this.selectedBay !== this.veilId) {
      this.veilId = this.selectedBay;
      this.building.setFocus(this.veilId);
    }
    let id = this.selectedBay;
    if (!id && this.rig.preset === "ceo") id = "command";
    if (!id && this.rig.preset === "boardroom") id = "boardroom";
    if (!id && this.rig.view.distance <= 1050) {
      const target = this.rig.view.target;
      const bay = BAYS.find((b) => target.x - toX(0) >= b.x && target.x - toX(0) <= b.x + b.width && target.z - toZ(0) >= b.y && target.z - toZ(0) <= b.y + b.height);
      id = bay?.id ?? null;
    }
    if (id === this.focusId) return;
    this.focusId = id;
    this.agents.setFocus(id);
  }

  _frame = (now) => {
    if (this.disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this._last) / 1000));
    this._last = now;
    this.time += dt;
    this.frameNo++;
    this.rig.update(dt);
    this._blendLighting(dt);
    let walking = false;
    if (this.built) {
      this.agents.update(dt, this.time);
      for (const state of this.agents.meshes.values()) walking ||= state.walking;
      this._syncScreens();
      this._updateFocus();
      this.props.tick(this.time, dt, this.agents.busy);
    }
    // Labels project with the camera matrices, which render() would update
    // only afterwards.
    this.rig.camera.updateMatrixWorld();
    this.onFrame?.(this.rig.camera);
    if (this.shadowsDirty || (walking && this.frameNo % 2 === 0) || this.frameNo % 10 === 0) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowsDirty = false;
    }
    this.renderer.render(this.scene, this.rig.camera);
    this.raf = requestAnimationFrame(this._frame);
  };

  _start() {
    if (this.raf || this.disposed || this.paused) return;
    this._last = performance.now();
    this.shadowsDirty = true;
    this.raf = requestAnimationFrame(this._frame);
  }

  _stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  start() {
    this._start();
  }

  /** Pause/resume the render loop (the 2D map is showing). */
  pause() {
    this.paused = true;
    this._stop();
  }

  resume() {
    this.paused = false;
    this._start();
  }

  /** Advance the figures while the 2D map is showing and this loop is paused. */
  stepAgents(dt) {
    if (!this.built || this.disposed) return;
    this.time += dt;
    this.agents.update(dt, this.time);
  }

  dispose() {
    this.disposed = true;
    this._stop();
    window.removeEventListener("resize", this._onResize);
    document.removeEventListener("visibilitychange", this._onVisibility);
    this._listeners.abort();
    this.rig.dispose();
    this.agents.dispose();
    this._disposeWorld();
    this.furniture?.dispose();
    this.envMap.dispose();
    this.renderer.dispose();
  }
}

