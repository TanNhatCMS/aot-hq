// The 3D headquarters: one floor, seven departments, desks, glowing screens,
// room signs and the agent figures. Primitive geometry only — no models.
import * as THREE from "three";
import { AgentMeshes } from "./agents.js";
import { CameraRig } from "./camera.js";
import { store } from "./store.js";

function roomLabelTexture(name, color) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "rgba(7,11,20,0.82)";
  ctx.beginPath();
  ctx.roundRect(6, 14, 500, 100, 18);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(56, 64, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#e6edf7";
  ctx.font = "600 44px system-ui, sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText(name, 84, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function darken(hex, f) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return c;
}

export class OfficeScene {
  constructor(canvas, { onRoomClick, onAgentClick }) {
    this.canvas = canvas;
    this.onRoomClick = onRoomClick;
    this.onAgentClick = onAgentClick;
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.lowPower =
      window.matchMedia("(pointer: coarse)").matches ||
      (navigator.hardwareConcurrency ?? 8) <= 4;
    this.disposed = false;
    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.hoveredAgent = null;
    this.roomMeshes = [];
    this.roomMats = new Map();

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.lowPower });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.lowPower ? 1 : 2));
    this.renderer.shadowMap.enabled = !this.lowPower;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.cameraRig = new CameraRig(canvas, this.scene, {
      reducedMotion: this.reducedMotion,
      lowPower: this.lowPower,
    });
    this.agents = new AgentMeshes(this.scene, this.reducedMotion);

    this._buildFloor();
    this._buildRooms();
    this._bindPointer();
    this._resize();
    this._onResize = () => this._resize();
    window.addEventListener("resize", this._onResize);
    this._onVisibility = () => {
      if (document.hidden) this._stop();
      else this._start();
    };
    document.addEventListener("visibilitychange", this._onVisibility);
  }

  _buildFloor() {
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(42, 0.4, 30),
      new THREE.MeshStandardMaterial({ color: 0x0d1526, roughness: 0.9, metalness: 0.05 }),
    );
    floor.position.set(0, -0.2, 1);
    floor.receiveShadow = true;
    this.scene.add(floor);
    // Central walkway.
    const walk = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.06, 28),
      new THREE.MeshStandardMaterial({ color: 0x16233d, roughness: 0.8 }),
    );
    walk.position.set(0, 0.03, 1);
    walk.receiveShadow = true;
    this.scene.add(walk);
    const walk2 = new THREE.Mesh(
      new THREE.BoxGeometry(40, 0.06, 2.4),
      new THREE.MeshStandardMaterial({ color: 0x16233d, roughness: 0.8 }),
    );
    walk2.position.set(0, 0.03, -3.5);
    walk2.receiveShadow = true;
    this.scene.add(walk2);
  }

  _roomPlate(room) {
    const mat = new THREE.MeshStandardMaterial({
      color: darken(room.color, 0.32),
      roughness: 0.85,
      metalness: 0.05,
    });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(room.width, 0.18, room.depth), mat);
    plate.position.set(room.x, 0.09, room.z);
    plate.receiveShadow = true;
    plate.userData.roomId = room.id;
    this.scene.add(plate);
    this.roomMeshes.push(plate);
    this.roomMats.set(room.id, mat);
    // Glowing edge frame.
    const edge = new THREE.Mesh(
      new THREE.BoxGeometry(room.width + 0.3, 0.06, room.depth + 0.3),
      new THREE.MeshStandardMaterial({
        color: room.color,
        emissive: room.color,
        emissiveIntensity: 0.55,
        roughness: 0.4,
      }),
    );
    edge.position.set(room.x, 0.03, room.z);
    this.scene.add(edge);
    // Low back + side walls (front stays open so the room reads from above).
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1b2947, roughness: 0.8 });
    const mkWall = (w, d, x, z) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, d), wallMat);
      wall.position.set(x, 0.55, z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.scene.add(wall);
    };
    mkWall(room.width, 0.22, room.x, room.z - room.depth / 2);
    mkWall(0.22, room.depth, room.x - room.width / 2, room.z);
    mkWall(0.22, room.depth, room.x + room.width / 2, room.z);
    // Room sign floating above the back wall.
    const sign = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: roomLabelTexture(room.name, room.color), transparent: true }),
    );
    sign.scale.set(5.4, 1.35, 1);
    sign.position.set(room.x, 3.6, room.z - room.depth / 2 + 0.4);
    this.scene.add(sign);
  }

  _desk(x, z, roomColor) {
    const g = new THREE.Group();
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.09, 1.1),
      new THREE.MeshStandardMaterial({ color: 0x24344f, roughness: 0.6, metalness: 0.2 }),
    );
    top.position.y = 0.78;
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(top);
    for (const dx of [-1, 1]) {
      const leg = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.78, 0.9),
        new THREE.MeshStandardMaterial({ color: 0x16233d, roughness: 0.7 }),
      );
      leg.position.set(dx, 0.39, 0);
      g.add(leg);
    }
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.62, 0.06),
      new THREE.MeshStandardMaterial({
        color: 0x0b1220,
        emissive: roomColor,
        emissiveIntensity: 0.9,
        roughness: 0.3,
      }),
    );
    screen.position.set(0, 1.22, -0.32);
    screen.rotation.x = -0.08;
    g.add(screen);
    const stand = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.4, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x16233d }),
    );
    stand.position.set(0, 0.98, -0.32);
    g.add(stand);
    // Chair.
    const chair = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.09, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 }),
    );
    chair.position.set(0, 0.46, 0.85);
    g.add(chair);
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.6, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 }),
    );
    back.position.set(0, 0.8, 1.1);
    g.add(back);
    // Small plant for warmth.
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.09, 0.18, 10),
      new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.8 }),
    );
    pot.position.set(0.95, 0.91, -0.3);
    g.add(pot);
    const leaves = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.42, 8),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.7 }),
    );
    leaves.position.set(0.95, 1.2, -0.3);
    g.add(leaves);
    g.position.set(x, 0, z);
    this.scene.add(g);
  }

  _buildRooms() {
    for (const room of store.rooms) {
      this._roomPlate(room);
      const agents = [...store.agents.values()].filter((a) => a.room_id === room.id);
      for (const agent of agents) {
        // Desk just behind the agent's home position.
        this._desk(agent.home_x, agent.home_z - 1.5, room.color);
      }
    }
    this.agents.sync([...store.agents.values()]);
  }

  _bindPointer() {
    let downAt = null;
    this.canvas.addEventListener("pointerdown", (e) => {
      downAt = { x: e.clientX, y: e.clientY };
    });
    this.canvas.addEventListener("pointerup", (e) => {
      if (!downAt) return;
      const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
      downAt = null;
      if (moved > 6) return; // it was a drag, not a click
      const hit = this._pick(e);
      if (hit?.agentId) {
        const agent = store.agent(hit.agentId);
        if (agent) this.onAgentClick(agent);
      } else if (hit?.roomId) {
        const room = store.room(hit.roomId);
        if (room) this.onRoomClick(room);
      }
    });
    this.canvas.addEventListener("pointermove", (e) => {
      const hit = this._pick(e);
      const agentId = hit?.agentId ?? null;
      if (agentId !== this.hoveredAgent) {
        this.hoveredAgent = agentId;
        this.agents.setHover(agentId);
        this.canvas.style.cursor = agentId || hit?.roomId ? "pointer" : "";
      }
    });
  }

  _pick(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointer, this.cameraRig.camera);
    const agentHits = this.raycaster.intersectObjects(this.agents.pickables, true);
    if (agentHits.length > 0) {
      let obj = agentHits[0].object;
      while (obj && !obj.userData.agentId) obj = obj.parent;
      if (obj) return { agentId: obj.userData.agentId };
    }
    const roomHits = this.raycaster.intersectObjects(this.roomMeshes, false);
    if (roomHits.length > 0) return { roomId: roomHits[0].object.userData.roomId };
    return null;
  }

  _resize() {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.cameraRig.resize(w, h);
  }

  /** Public resize (call after the app becomes visible). */
  resize() {
    this._resize();
  }

  focusRoom(room) {
    this.cameraRig.focusRoom(room);
  }

  focusAgent(agent) {
    this.cameraRig.focusPoint(agent.x ?? agent.home_x, agent.z ?? agent.home_z);
  }

  resetView() {
    this.cameraRig.reset();
  }

  setTheme(name) {
    this.cameraRig.setTheme(name);
  }

  _frame = () => {
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;
    this.cameraRig.update(dt);
    this.agents.update(dt, t);
    this.renderer.render(this.scene, this.cameraRig.camera);
    this.raf = requestAnimationFrame(this._frame);
  };

  _start() {
    if (this.raf || this.disposed) return;
    this.clock.getDelta();
    this.raf = requestAnimationFrame(this._frame);
  }

  _stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  start() {
    this._start();
  }

  dispose() {
    this.disposed = true;
    this._stop();
    window.removeEventListener("resize", this._onResize);
    document.removeEventListener("visibilitychange", this._onVisibility);
    this.agents.dispose();
    this.scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m.map) m.map.dispose();
          m.dispose();
        }
      }
    });
    this.renderer.dispose();
  }
}
