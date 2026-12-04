// Agent figures: low-poly capsule people with a status ring. Positions lerp
// toward the server-reported waypoint — the client never invents movement.
import * as THREE from "three";

const STATUS_COLORS = {
  idle: 0x94a3b8,
  planning: 0x8b5cf6,
  working: 0x06b6d4,
  reviewing: 0xf59e0b,
  blocked: 0xef4444,
  completed: 0x22c55e,
};

export class AgentMeshes {
  constructor(scene, reducedMotion) {
    this.scene = scene;
    this.reducedMotion = reducedMotion;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.meshes = new Map(); // agent id -> { group, ring, ringMat, target }
    this.pickables = [];
  }

  _makeFigure(agent) {
    const color = new THREE.Color(agent.color ?? "#64748b");
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.25 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.5, 6, 12), bodyMat);
    body.position.y = 0.62;
    body.castShadow = true;
    g.add(body);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.21, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.3 }),
    );
    head.position.y = 1.18;
    head.castShadow = true;
    g.add(head);
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.07, 0.05),
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x06b6d4,
        emissiveIntensity: 1.6,
      }),
    );
    visor.position.set(0, 1.2, 0.19);
    g.add(visor);
    const ringMat = new THREE.MeshBasicMaterial({
      color: STATUS_COLORS[agent.status] ?? 0x94a3b8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 32), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    g.add(ring);
    g.userData.agentId = agent.id;
    g.userData.bodyMat = bodyMat;
    g.scale.setScalar(1.15);
    return { group: g, ring, ringMat };
  }

  sync(agents) {
    const seen = new Set();
    for (const agent of agents) {
      seen.add(agent.id);
      const existing = this.meshes.get(agent.id);
      if (!existing) {
        const parts = this._makeFigure(agent);
        parts.group.position.set(agent.x ?? agent.home_x ?? 0, 0, agent.z ?? agent.home_z ?? 0);
        parts.group.rotation.y = Math.PI; // face the desk / monitor (north)
        this.group.add(parts.group);
        this.meshes.set(agent.id, {
          ...parts,
          target: new THREE.Vector3(agent.x ?? 0, 0, agent.z ?? 0),
          status: agent.status,
        });
        this.pickables.push(parts.group);
      } else {
        existing.target.set(agent.x ?? 0, 0, agent.z ?? 0);
        if (existing.status !== agent.status) {
          existing.status = agent.status;
          existing.ringMat.color.setHex(STATUS_COLORS[agent.status] ?? 0x94a3b8);
        }
      }
    }
    for (const [id, parts] of this.meshes) {
      if (!seen.has(id)) {
        this.group.remove(parts.group);
        this.meshes.delete(id);
      }
    }
    this.pickables = [...this.meshes.values()].map((m) => m.group);
  }

  update(dt, time) {
    for (const parts of this.meshes.values()) {
      const g = parts.group;
      // Smooth glide toward the server waypoint (~2.2 m/s, never frantic).
      const dist = g.position.distanceTo(parts.target);
      if (dist > 0.02) {
        const step = Math.min(dist, 2.2 * dt);
        g.position.lerp(parts.target, step / dist);
        g.rotation.y = Math.atan2(
          parts.target.x - g.position.x,
          parts.target.z - g.position.z,
        );
      }
      // Status pulse: gentle breathing ring, frozen when reduced motion.
      if (!this.reducedMotion && parts.status !== "idle") {
        const pulse = 0.45 + 0.25 * Math.sin(time * 2.2);
        parts.ringMat.opacity = pulse;
        const s = 1 + 0.06 * Math.sin(time * 2.2);
        parts.ring.scale.setScalar(s);
      } else {
        parts.ringMat.opacity = parts.status === "idle" ? 0.25 : 0.55;
        parts.ring.scale.setScalar(1);
      }
    }
  }

  setHover(agentId) {
    for (const [id, parts] of this.meshes) {
      parts.group.userData.bodyMat.emissive.setHex(id === agentId ? 0x334155 : 0x000000);
      parts.group.userData.bodyMat.emissiveIntensity = id === agentId ? 0.9 : 0;
    }
  }

  dispose() {
    for (const parts of this.meshes.values()) {
      parts.group.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
    }
    this.meshes.clear();
  }
}
