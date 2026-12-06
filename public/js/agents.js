// The agents on the floor: one low-poly figure each (office/character.js),
// walking between its desk and a nearby spot, sitting down to type, and
// easing into whichever pose its status calls for.
import * as THREE from "three";
import { createCharacter, animateCharacter, disposeCharacter } from "./office/character.js";
import { WALK_SPEED, bayOf, deskOf, hash, strollSpot, toX, toZ } from "./office/plan.js";

export const STATUS_COLOR = {
  idle: "#94a3b8",
  planning: "#8b5cf6",
  working: "#06b6d4",
  reviewing: "#f59e0b",
  blocked: "#ef4444",
  completed: "#22c55e",
  offline: "#475569",
};
const WORKING = new Set(["planning", "working", "reviewing"]);

// Where someone standing around looks when no colleague is close by.
const FOCAL = [
  [82, 505], // kitchenette
  [915, 175], // creative lounge
  [915, 560], // QA lounge
  [500, 196], // atrium
];

const wrap = (angle) => ((angle + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;

export const isOffline = (agent) => agent.enabled === false || agent.status === "offline";
export const isWorking = (agent) => !isOffline(agent) && WORKING.has(agent.status);

/** Whether the figure passes the filter chips: all / moving / working. */
export function shownBy(filter, agent, state) {
  if (filter === "all") return true;
  if (isOffline(agent)) return false;
  if (filter === "working") return isWorking(agent);
  return Boolean(state && (state.walking || !state.atDesk));
}

function focalPoint(x, y) {
  if (y >= 445 && x < 500) return FOCAL[0];
  if (x > 660 && y < 260) return FOCAL[1];
  if (y >= 445 && x >= 500) return FOCAL[2];
  return FOCAL[3];
}

export class AgentCrowd {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.meshes = new Map(); // agent id -> state
    this.pickables = []; // invisible cylinders the mouse ray hits
    this.hovered = null;
    this.pinned = null;
    this.filter = "all";
    this.focusBay = null; // bay id while one department is in focus
    this.time = 0;
  }

  _spawn(agent) {
    const desk = deskOf(agent);
    const chief = Boolean(desk.chief);
    const rig = createCharacter(agent, { chief, accessory: desk.accessory });
    // Everyone starts at their desk; only strolls the stream reports from now
    // on are played out.
    const state = {
      agent,
      rig,
      desk,
      chief,
      x: desk.x,
      y: desk.y,
      vx: 0,
      vy: 0,
      facingYaw: Math.PI,
      targetX: desk.x,
      targetY: desk.y,
      walking: false,
      atDesk: true,
      awayUntil: 0,
      spot: null,
      anchor: new THREE.Vector3(toX(desk.x), chief ? 4.8 : 1.1, toZ(desk.y - 3)),
    };
    // Arrive already seated instead of folding into the chair on frame one.
    for (let i = 0; i < 16; i++) this._pose(state, 0, 0.1, []);
    this.group.add(rig.root);
    this.pickables.push(rig.hitProxy);
    this.meshes.set(agent.id, state);
    return state;
  }

  /** A stroll from the server: walk out to a spot, stay a few seconds, come back. */
  _sendStrolling(state, agent) {
    state.spot = strollSpot(state.desk, agent.x - agent.home_x, agent.z - agent.home_z);
    state.awayUntil = this.time + 4 + (hash(`${agent.id}:${Math.round(this.time)}`) % 7);
  }

  _retarget(state) {
    const away = state.awayUntil > this.time && state.spot;
    const goal = away ? state.spot : state.desk;
    if (Math.hypot(goal.x - state.targetX, goal.y - state.targetY) > 2) {
      state.targetX = goal.x;
      state.targetY = goal.y;
    }
  }

  /**
   * Add, update and remove figures to match `agents`. `liveId` is the agent
   * a stream update is about, which is where a new stroll shows up.
   */
  sync(agents, { liveId = null } = {}) {
    const seen = new Set();
    for (const agent of agents) {
      seen.add(agent.id);
      let state = this.meshes.get(agent.id);
      const fresh = !state;
      state ??= this._spawn(agent);
      state.agent = agent;
      const strolling = agent.status === "idle" && !state.chief && (agent.x !== agent.home_x || agent.z !== agent.home_z);
      if (!fresh && agent.id === liveId && strolling) this._sendStrolling(state, agent);
      this._retarget(state);
    }
    for (const [id, state] of this.meshes) {
      if (seen.has(id)) continue;
      disposeCharacter(state.rig);
      this.pickables = this.pickables.filter((proxy) => proxy !== state.rig.hitProxy);
      this.meshes.delete(id);
    }
  }

  setHover(agentId) {
    this.hovered = agentId;
  }

  setPinned(agentId) {
    this.pinned = agentId;
  }

  setFilter(filter) {
    this.filter = filter;
  }

  setFocus(bayId) {
    this.focusBay = bayId;
  }

  /** True when at least one agent is on a job (the holograms spin faster). */
  get busy() {
    for (const { agent } of this.meshes.values()) if (isWorking(agent)) return true;
    return false;
  }

  update(dt, time) {
    this.time = time;
    const standing = [];
    for (const state of this.meshes.values()) {
      const { desk, agent } = state;
      this._retarget(state);

      state.vx = state.vy = 0;
      let remaining = Math.hypot(state.targetX - state.x, state.targetY - state.y);
      if (remaining > 0.01) {
        const step = Math.min(WALK_SPEED * dt, remaining);
        state.x += ((state.targetX - state.x) / remaining) * step;
        state.y += ((state.targetY - state.y) / remaining) * step;
        state.vx = ((state.targetX - state.x) / Math.max(remaining, 1e-6)) * WALK_SPEED;
        state.vy = ((state.targetY - state.y) / Math.max(remaining, 1e-6)) * WALK_SPEED;
        remaining = Math.hypot(state.targetX - state.x, state.targetY - state.y);
      }
      state.walking = remaining > 0.5;
      state.atDesk = !state.walking && Math.hypot(state.x - desk.x, state.y - desk.y) < 12;
      if (!state.walking && !state.atDesk) standing.push(state);
    }

    for (const state of this.meshes.values()) this._pose(state, time, dt, standing);
  }

  /** Place one figure, turn it and ease it into the pose its status calls for. */
  _pose(state, time, dt, standing) {
    const { agent, rig } = state;
    const offline = isOffline(agent);
    const working = isWorking(agent);
    const huddle = !state.walking && !state.atDesk && !offline;

    // Facing: the way they walk, the desk, or whoever is nearest.
    let yaw = Math.PI;
    if (state.walking) yaw = Math.atan2(state.vx, state.vy);
    else if (!state.atDesk) {
      let mate = null;
      let best = 74;
      for (const other of standing) {
        if (other === state) continue;
        const gap = Math.hypot(other.x - state.x, other.y - state.y);
        if (gap > 2 && gap < best) {
          best = gap;
          mate = other;
        }
      }
      const [fx, fy] = mate ? [mate.x, mate.y] : focalPoint(state.x, state.y);
      yaw = Math.atan2(fx - state.x, fy - state.y);
    }
    state.facingYaw += wrap(yaw - state.facingYaw) * Math.min(1, dt * 10);

    const ground = state.chief ? 4.8 : 1.1;
    const drawY = state.atDesk ? state.y - 3 : state.y;
    rig.root.position.set(toX(state.x), ground, toZ(drawY));
    state.anchor.set(toX(state.x), ground + (state.atDesk ? 42 : 52) * (state.chief ? 1.06 : 1), toZ(drawY));

    const id = agent.id;
    const held = this.hovered === id || this.pinned === id;
    const outOfFocus = (this.focusBay != null && this.focusBay !== agent.room_id) || !shownBy(this.filter, agent, state);
    animateCharacter(rig, {
      t: time,
      dt,
      walking: state.walking,
      seated: state.atDesk,
      working,
      offline,
      onDuty: state.atDesk && !offline,
      huddle,
      facingYaw: state.facingYaw,
      statusColor: STATUS_COLOR[offline ? "offline" : agent.status] ?? STATUS_COLOR.idle,
      dimmed: outOfFocus && !held,
      selected: held,
      pulse: agent.status === "blocked",
    });
  }

  dispose() {
    for (const state of this.meshes.values()) disposeCharacter(state.rig);
    this.meshes.clear();
    this.pickables = [];
    this.group.removeFromParent();
  }
}
