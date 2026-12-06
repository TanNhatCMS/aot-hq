// The people. Each agent is a small suited figure built from primitives —
// jacket, shirt and tie, six hair cuts, a badge and a head accessory — plus a
// status ring on the floor and the poses it takes while typing, walking or
// standing around. Every "random" choice (skin, hair, cut) is hashed from the
// agent id so a face never changes between reloads.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { hash } from "./plan.js";

const SKIN = ["#f4d2b8", "#ebbfa0", "#dfb08e", "#f7dcc6"];
const HAIR = ["#1f1712", "#3b271c", "#18181b", "#2c221e"];
const SHIRT = ["#ffffff", "#eff6ff", "#f8fafc", "#f1f5f9"];
const JACKET = ["#1e293b", "#334155", "#3f3f46", "#1e3a5f", "#44403c"];
const PANTS = ["#18181b", "#1e293b", "#27272a"];
const SHOES = ["#1a1412", "#291c15", "#141418"];

/* ---------- Shared primitives (one geometry per set of dimensions) ---------- */

const shapes = new Map();
function shape(key, make) {
  let geometry = shapes.get(key);
  if (!geometry) shapes.set(key, (geometry = make()));
  return geometry;
}

const TAU = Math.PI * 2;
const box = (w, h, d) => shape(`box:${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const round = (w, h, d, radius, segments = 2) => shape(`rbox:${w},${h},${d},${segments},${radius}`, () => new RoundedBoxGeometry(w, h, d, segments, radius));
const sphere = (r, width = 18, height = 12, phiStart = 0, phiLength = TAU, thetaStart = 0, thetaLength = Math.PI) =>
  shape(`sph:${r},${width},${height},${phiStart},${phiLength},${thetaStart},${thetaLength}`, () => new THREE.SphereGeometry(r, width, height, phiStart, phiLength, thetaStart, thetaLength));
const cylinder = (top, bottom, h, segments) => shape(`cyl:${top},${bottom},${h},${segments}`, () => new THREE.CylinderGeometry(top, bottom, h, segments));
const capsule = (r, length, capSegments, radialSegments) => shape(`cap:${r},${length},${capSegments},${radialSegments}`, () => new THREE.CapsuleGeometry(r, length, capSegments, radialSegments));
const cone = (r, h, segments) => shape(`cone:${r},${h},${segments}`, () => new THREE.ConeGeometry(r, h, segments));
const torus = (r, tube, radial, tubular, arc = TAU) => shape(`tor:${r},${tube},${radial},${tubular},${arc}`, () => new THREE.TorusGeometry(r, tube, radial, tubular, arc));
const ring = (inner, outer, segments, loops = 1, start = 0, length = TAU) =>
  shape(`ring:${inner},${outer},${segments},${loops},${start},${length}`, () => new THREE.RingGeometry(inner, outer, segments, loops, start, length));
const plane = (w, h) => shape(`plane:${w},${h}`, () => new THREE.PlaneGeometry(w, h));

/** A body material; `baseOpacity` is what the dim fade returns to. */
function paint(params) {
  const mat = new THREE.MeshStandardMaterial(params);
  mat.userData.baseOpacity = params.opacity ?? 1;
  return mat;
}

/** A mesh under `parent`. Parts that must not throw a shadow pass `cast: false`. */
function part(parent, geometry, mat, { x = 0, y = 0, z = 0, cast = true } = {}) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = cast;
  parent.add(mesh);
  return mesh;
}

/** Avatar colour narrowed to a range that reads as a tie. */
function tieColour(hex) {
  const color = new THREE.Color();
  try {
    color.set(hex);
  } catch {
    color.set("#0284c7");
  }
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl);
  return color.setHSL(hsl.h, Math.min(hsl.s, 0.72), Math.max(0.28, Math.min(hsl.l, 0.56)));
}

/* ---------- Hair: a scalp cap, a patch at the back, then one of six cuts ---------- */

function hair(cut, mat) {
  const g = new THREE.Group();
  const cap = part(g, sphere(4.14, 18, 12, 0, TAU, 0, Math.PI / 2), mat);
  cap.scale.set(0.95, 1.05, 0.98);
  cap.position.set(0, 3.1, -0.22);
  cap.rotation.x = -0.44;
  const nape = part(g, sphere(4.1, 16, 10, Math.PI * 0.92, Math.PI * 1.16, Math.PI * 0.22, Math.PI * 0.56), mat);
  nape.scale.set(0.95, 1.04, 0.98);
  nape.position.set(0, 3, -0.18);

  switch (cut) {
    case 0: {
      // Side part with a quiff.
      const quiff = part(g, round(5.6, 2, 6, 0.92, 3), mat, { x: 0.42, y: 6.42, z: 0.25 });
      quiff.rotation.set(0.06, 0.08, -0.14);
      const sweep = part(g, round(2.6, 1.45, 5, 0.65), mat, { x: -2.3, y: 5.88, z: 0.12 });
      sweep.rotation.set(0.05, -0.1, 0.26);
      for (const x of [-3.48, 3.48]) part(g, round(0.85, 2.8, 2.8, 0.36), mat, { x, y: 3.85, z: -0.35, cast: false });
      break;
    }
    case 1: {
      // Long and loose.
      const crown = part(g, sphere(4.2, 18, 12, 0, TAU, 0, Math.PI * 0.46), mat, { y: 3.22, z: -0.2 });
      crown.scale.set(0.97, 1.04, 0.99);
      crown.rotation.x = -0.36;
      for (const side of [-1, 1]) {
        const lock = part(g, round(1.65, 6.4, 4.2, 0.78, 3), mat, { x: side * 3.45, y: 1.95, z: -0.75 });
        lock.rotation.set(0.04, side * 0.08, side * 0.07);
      }
      part(g, round(7.3, 6.6, 2.5, 1.05, 3), mat, { y: 1.75, z: -2.95 }).rotation.x = 0.07;
      const fringe = part(g, round(5.5, 1.3, 2.1, 0.6), mat, { x: 0.55, y: 5.95, z: 2.15 });
      fringe.rotation.set(0.24, 0.14, -0.14);
      break;
    }
    case 2: {
      // Bun with a band.
      const crown = part(g, sphere(4.16, 18, 12, 0, TAU, 0, Math.PI * 0.46), mat, { y: 3.18, z: -0.24 });
      crown.scale.set(0.95, 1.04, 0.99);
      crown.rotation.x = -0.38;
      const bun = part(g, sphere(2.15, 14, 12), mat, { y: 6.8, z: -2.85 });
      bun.scale.set(1.06, 0.92, 0.98);
      const band = part(g, torus(1.52, 0.24, 8, 16), paint({ color: "#0f172a", roughness: 0.48, metalness: 0.15 }), { y: 6.05, z: -2.35, cast: false });
      band.rotation.x = Math.PI * 0.32;
      break;
    }
    case 3: {
      // Crop.
      part(g, round(5.9, 1.85, 5.8, 0.85, 3), mat, { y: 6.32, z: 0.05 });
      part(g, round(4.7, 1.32, 2.2, 0.58), mat, { y: 6.35, z: 2.1 }).rotation.x = -0.22;
      for (const x of [-3.46, 3.46]) part(g, round(0.75, 2.5, 2.8, 0.32), mat, { x, y: 4, z: -0.4, cast: false });
      break;
    }
    case 4: {
      // Roll in front, volume at the back.
      const top = part(g, round(6.1, 2.2, 6.4, 1.02, 3), mat, { x: -0.35, y: 6.55, z: 0.35 });
      top.rotation.set(-0.1, -0.06, 0.12);
      const roll = part(g, capsule(1.12, 3.3, 6, 10), mat, { x: 0.32, y: 6.62, z: 2.05 });
      roll.rotation.set(0, 0.18, Math.PI / 2 - 0.18);
      part(g, round(6.4, 3.6, 2.1, 0.9, 3), mat, { y: 3.45, z: -3.15 });
      break;
    }
    default: {
      // Ponytail.
      const crown = part(g, sphere(4.16, 18, 12, 0, TAU, 0, Math.PI * 0.46), mat, { y: 3.18, z: -0.22 });
      crown.scale.set(0.96, 1.04, 0.99);
      crown.rotation.x = -0.38;
      const tie = part(g, torus(1.1, 0.25, 8, 14), paint({ color: "#0f172a", roughness: 0.5, metalness: 0.12 }), { y: 2, z: -3.95, cast: false });
      tie.rotation.x = Math.PI * 0.42;
      part(g, capsule(1.15, 3.2, 6, 10), mat, { y: 0.2, z: -4.45 }).rotation.x = 0.18;
      part(g, cone(1.1, 2.4, 10), mat, { y: -2.15, z: -4.72 }).rotation.x = Math.PI + 0.14;
      break;
    }
  }
  return g;
}

/* ---------- Accessories ---------- */

/** Glasses or a headset, worn on the head. */
function headAccessory(parent, kind, avatarColor) {
  if (kind === "glasses") {
    const frame = paint({ color: "#1e293b", roughness: 0.26, metalness: 0.62 });
    const lens = paint({ color: "#e0f2fe", roughness: 0.08, metalness: 0.18, transparent: true, opacity: 0.24 });
    const g = new THREE.Group();
    g.position.set(0, 3.12, 4.04);
    for (const side of [-1, 1]) {
      const cx = side * 1.42;
      part(g, box(2.1, 0.18, 0.18), frame, { x: cx, y: 0.52, cast: false });
      part(g, box(2.1, 0.16, 0.18), frame, { x: cx, y: -0.52, cast: false });
      part(g, box(0.18, 1.12, 0.18), frame, { x: cx + side * 0.98, cast: false });
      part(g, box(0.16, 1.12, 0.18), frame, { x: cx - side * 0.98, cast: false });
      part(g, plane(1.86, 0.92), lens, { x: cx, z: 0.02, cast: false });
      const arm = part(g, box(0.15, 0.16, 4.3), frame, { x: side * 3, y: 0.14, z: -2.07, cast: false });
      arm.rotation.y = side * -0.26;
    }
    part(g, box(0.95, 0.16, 0.18), frame, { y: 0.15, z: 0.02, cast: false });
    parent.add(g);
    return;
  }
  if (kind === "headset") {
    const band = paint({ color: "#1e293b", roughness: 0.34, metalness: 0.55 });
    const cup = paint({ color: "#0f172a", roughness: 0.72, metalness: 0.08 });
    const tip = paint({ color: avatarColor, emissive: avatarColor, emissiveIntensity: 0.45, roughness: 0.3 });
    const g = new THREE.Group();
    const arch = part(g, torus(4.15, 0.26, 8, 22, Math.PI), band, { y: 3.35, z: -0.1, cast: false });
    for (const side of [-1, 1]) {
      const pad = part(g, cylinder(1.05, 1.05, 0.72, 12), cup, { x: side * 3.92, y: 2.95, z: -0.1, cast: false });
      pad.rotation.z = Math.PI / 2;
      const cap = part(g, cylinder(0.55, 0.55, 0.78, 10), band, { x: side * 3.96, y: 2.95, z: -0.1, cast: false });
      cap.rotation.z = Math.PI / 2;
    }
    // Boom from the left ear cup to a capsule beside the mouth.
    const from = new THREE.Vector3(-3.82, 2.75, -0.05);
    const to = new THREE.Vector3(-1.95, 1.85, 3.38);
    const span = new THREE.Vector3().subVectors(to, from);
    const boom = part(g, cylinder(0.11, 0.11, span.length(), 6), band, { cast: false });
    boom.position.copy(from).addScaledVector(span, 0.5);
    boom.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), span.clone().normalize());
    part(g, sphere(0.28, 8, 6), tip, { x: to.x, y: to.y, z: to.z, cast: false });
    parent.add(g);
    return;
  }
  if (kind === "crown") {
    const gold = paint({ color: "#f59e0b", emissive: "#b45309", emissiveIntensity: 0.22, metalness: 0.82, roughness: 0.24 });
    const g = new THREE.Group();
    g.position.set(0, 7.65, 0.15);
    const circlet = part(g, torus(1.75, 0.18, 8, 20), gold, { cast: false });
    circlet.rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) {
      const a = ((i - 1) * Math.PI) / 4.2 + Math.PI / 2;
      part(g, cone(0.32, 0.95, 5), gold, { x: Math.cos(a) * 1.65, y: 0.45, z: Math.sin(a) * 1.65, cast: false });
    }
    parent.add(g);
  }
}

/** The pin on the lapel: a different emblem for every badge in plan.js. */
function lapelBadge(parent, kind, avatarColor, chief) {
  const gold = paint({ color: "#f59e0b", emissive: "#92400e", emissiveIntensity: 0.18, metalness: 0.8, roughness: 0.24 });
  const silver = paint({ color: "#e2e8f0", metalness: 0.78, roughness: 0.25 });
  const green = paint({ color: "#10b981", emissive: "#047857", emissiveIntensity: 0.35, roughness: 0.32, metalness: 0.15 });
  const tint = paint({ color: avatarColor, roughness: 0.34, metalness: 0.28 });
  const g = new THREE.Group();
  g.position.set(2.15, 9.55, 2.86);
  parent.add(g);

  if (chief) {
    // A sprouting seed on a coin.
    const coin = part(g, cylinder(0.36, 0.36, 0.2, 10), gold, { x: -0.35, y: 0.25, z: 0.04, cast: false });
    coin.rotation.x = Math.PI / 2;
    part(g, cylinder(0.09, 0.1, 0.95, 6), green, { x: 0.55, y: 0.05, z: 0.08, cast: false });
    for (const [x, tilt] of [[0.22, 0.52], [0.88, -0.52]]) {
      const leaf = part(g, sphere(0.42, 8, 6), green, { x, y: 0.52, z: 0.1, cast: false });
      leaf.scale.set(1.35, 0.55, 0.45);
      leaf.rotation.z = tilt;
    }
    part(g, box(1.45, 0.36, 0.18), gold, { x: 0.75, y: -1.25, z: 0.04, cast: false }).rotation.z = 0.08;
    return;
  }
  switch (kind) {
    case "sprout": {
      part(g, cylinder(0.08, 0.09, 0.85, 6), green, { x: 0.15, z: 0.06, cast: false });
      for (const [x, tilt] of [[-0.15, 0.48], [0.45, -0.48]]) {
        const leaf = part(g, sphere(0.36, 8, 6), green, { x, y: 0.42, z: 0.08, cast: false });
        leaf.scale.set(1.3, 0.52, 0.45);
        leaf.rotation.z = tilt;
      }
      break;
    }
    case "shield": {
      const plate = part(g, cylinder(0.48, 0.32, 0.18, 6), silver, { cast: false });
      plate.rotation.x = Math.PI / 2;
      part(g, box(0.42, 0.52, 0.22), tint, { cast: false });
      break;
    }
    case "chart": {
      [0.42, 0.68, 0.92].forEach((height, i) => {
        part(g, box(0.22, height, 0.16), i === 2 ? gold : tint, { x: (i - 1) * 0.3, y: height * 0.5 - 0.35, z: 0.04, cast: false });
      });
      break;
    }
    case "pen":
      part(g, cylinder(0.12, 0.08, 1.35, 6), gold, { x: 0.55, y: -0.85, z: 0.06, cast: false }).rotation.z = -0.12;
      break;
    case "crown":
    case "gavel":
    case "briefcase":
    case "hardhat":
    case "microscope":
    case "megaphone": {
      const disc = part(g, cylinder(0.42, 0.42, 0.16, 12), gold, { cast: false });
      disc.rotation.x = Math.PI / 2;
      const centre = part(g, cylinder(0.28, 0.28, 0.2, 12), tint, { cast: false });
      centre.rotation.x = Math.PI / 2;
      break;
    }
    default:
      part(g, box(1.3, 0.3, 0.16), tint, { x: 0.65, y: -1.2, z: 0.03, cast: false }).rotation.z = 0.06;
      break;
  }
}

/* ---------- The figure ---------- */

/**
 * Build an agent. The figure is modelled facing +z; `figure` is turned by half
 * a turn so a root yaw of π faces the desk (away from the default camera).
 * Returns the rig the animation drives.
 */
export function createCharacter(agent, { chief = false, accessory = "glasses" } = {}) {
  const h = hash(agent.id);
  const avatarColor = agent.color || "#38bdf8";
  const cut = chief ? 0 : h % 6;
  const pick = (list, shift) => list[(h >>> shift) % list.length];
  const skin = paint({ color: pick(SKIN, 3), roughness: 0.62, metalness: 0.02 });
  const hairMat = paint({ color: chief ? "#18181b" : pick(HAIR, 5), roughness: 0.56, metalness: 0.06 });
  const shirt = paint({ color: chief ? "#ffffff" : pick(SHIRT, 7), roughness: 0.68, metalness: 0.02 });
  const jacket = paint({ color: chief ? "#0f172a" : pick(JACKET, 9), roughness: 0.72, metalness: 0.04 });
  const lapel = paint({ color: new THREE.Color(chief ? "#0f172a" : pick(JACKET, 9)).multiplyScalar(0.86), roughness: 0.64, metalness: 0.06 });
  const pants = paint({ color: chief ? "#0f172a" : pick(PANTS, 11), roughness: 0.74, metalness: 0.04 });
  const shoes = paint({ color: chief ? "#141418" : pick(SHOES, 13), roughness: 0.34, metalness: 0.14 });
  const sole = paint({ color: "#1c1917", roughness: 0.38, metalness: 0.15 });
  const buckle = paint({ color: chief ? "#f59e0b" : "#cbd5e1", roughness: 0.25, metalness: 0.8 });
  const accent = paint({ color: chief ? "#d97706" : tieColour(avatarColor), roughness: 0.44, metalness: 0.1 });
  const eye = paint({ color: "#1c1917", roughness: 0.25, metalness: 0.1 });
  const brow = paint({ color: new THREE.Color(chief ? "#18181b" : pick(HAIR, 5)).lerp(new THREE.Color("#1c1917"), 0.35), roughness: 0.68, metalness: 0.02 });
  const collar = paint({ color: "#18181b", roughness: 0.85 });
  const wearsTie = chief || (h >>> 2) % 3 !== 0;

  const root = new THREE.Group();
  root.userData.agentId = agent.id;
  root.userData.fade = 1;

  // Floor rings: status (always), orbit arc while working, pulse, selection.
  const radius = chief ? 17 : 13.5;
  const flat = { side: THREE.DoubleSide, transparent: true, depthWrite: false };
  const statusRingMat = new THREE.MeshBasicMaterial({ ...flat, color: avatarColor, opacity: 0.45 });
  const statusRing = part(root, ring(radius - 1.15, radius, 36), statusRingMat, { y: 0.35, cast: false });
  statusRing.rotation.x = -Math.PI / 2;
  const orbitArcMat = new THREE.MeshBasicMaterial({ ...flat, color: "#38bdf8", opacity: 0 });
  const orbitArc = part(root, ring(radius + 0.9, radius + 2.1, 24, 1, 0, Math.PI * 0.62), orbitArcMat, { y: 0.55, cast: false });
  orbitArc.rotation.x = -Math.PI / 2;
  orbitArc.visible = false;
  const pulseRingMat = new THREE.MeshBasicMaterial({ ...flat, color: chief ? "#f59e0b" : "#38bdf8", opacity: 0 });
  const pulseRing = part(root, ring(radius + 0.4, radius + 1.4, 36), pulseRingMat, { y: 0.45, cast: false });
  pulseRing.rotation.x = -Math.PI / 2;
  const selectionRing = part(root, ring(radius + 2.4, radius + 4, 36), new THREE.MeshBasicMaterial({ ...flat, color: chief ? "#f59e0b" : "#0284c7", opacity: 0.9 }), { y: 0.65, cast: false });
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.visible = false;

  const figure = new THREE.Group();
  figure.scale.setScalar(chief ? 1.06 : 1);
  figure.rotation.y = Math.PI;
  root.add(figure);

  const hips = new THREE.Group();
  hips.position.y = 22.5;
  figure.add(hips);
  part(hips, round(8.2, 3.6, 5.2, 1.35, 3), pants, { y: 0.55 });
  part(hips, round(8.45, 0.95, 5.38, 0.3), sole, { y: 1.85, cast: false });
  part(hips, box(1.25, 0.72, 0.25), buckle, { y: 1.85, z: 2.72, cast: false });

  const leg = (x) => {
    const hip = new THREE.Group();
    hip.position.x = x;
    hips.add(hip);
    part(hip, sphere(1.82, 10, 8), pants);
    part(hip, cylinder(1.82, 1.5, 11, 12), pants, { y: -5.5 });
    const knee = new THREE.Group();
    knee.position.y = -11;
    hip.add(knee);
    part(knee, sphere(1.48, 10, 8), pants);
    part(knee, cylinder(1.46, 1.1, 9.5, 12), pants, { y: -4.75 });
    part(knee, cylinder(1.02, 1, 1.2, 10), collar, { y: -9.6, cast: false });
    part(knee, round(2.35, 1.7, 4.45, 0.65), shoes, { y: -10.42, z: 0.85 });
    part(knee, round(2.45, 0.42, 4.65, 0.14), sole, { y: -11.29, z: 0.88, cast: false });
    return { hip, knee };
  };
  const leftLeg = leg(-2.12);
  const rightLeg = leg(2.12);

  const waist = new THREE.Group();
  waist.position.y = 1.5;
  hips.add(waist);
  part(waist, round(8.6, 5.9, 5.15, 1.35, 3), jacket, { y: 3.05 });
  part(waist, round(9.6, 7.6, 5.5, 1.55, 3), jacket, { y: 8.65 });
  part(waist, round(3.5, 5.2, 0.6, 0.2), shirt, { y: 9.85, z: 2.52, cast: false });
  part(waist, cylinder(1.92, 2.22, 1.25, 14), shirt, { y: 12.6, z: 0.12, cast: false });
  for (const side of [-1, 1]) {
    part(waist, round(1.35, 5.8, 0.48, 0.18), lapel, { x: side * 1.55, y: 9.75, z: 2.66, cast: false }).rotation.z = -side * 0.25;
  }
  for (const y of [6.1, 4.4]) {
    part(waist, cylinder(0.24, 0.24, 0.16, 8), sole, { y, z: 2.75, cast: false }).rotation.x = Math.PI / 2;
  }
  if (wearsTie) {
    part(waist, round(0.95, 0.85, 0.42, 0.18), accent, { y: 11.72, z: 2.76, cast: false });
    part(waist, round(0.88, 4.3, 0.24, 0.12), accent, { y: 9.35, z: 2.82, cast: false });
  } else {
    // No tie: a collar loop in the accent colour instead.
    const loop = part(waist, torus(1.92, 0.34, 8, 18, Math.PI * 1.15), accent, { y: 12.1, z: 0.25, cast: false });
    loop.rotation.set(Math.PI * 0.46, 0, -Math.PI * 0.08);
  }
  lapelBadge(waist, accessory, avatarColor, chief);

  const arm = (x) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(x, 12, 0);
    waist.add(shoulder);
    part(shoulder, sphere(1.55, 10, 8), jacket);
    part(shoulder, cylinder(1.44, 1.2, 6.4, 10), jacket, { y: -3.2 });
    const elbow = new THREE.Group();
    elbow.position.y = -6.4;
    shoulder.add(elbow);
    part(elbow, sphere(1.18, 10, 8), jacket);
    part(elbow, cylinder(1.16, 0.94, 5.2, 10), jacket, { y: -2.6 });
    part(elbow, cylinder(0.96, 0.92, 0.65, 10), shirt, { y: -5.3, cast: false });
    part(elbow, round(1.38, 1.95, 1.08, 0.42), skin, { y: -6.45, z: 0.12 });
    return { shoulder, elbow };
  };
  const leftArm = arm(-5.65);
  const rightArm = arm(5.65);

  part(waist, cylinder(1.42, 1.68, 2.9, 12), skin, { y: 13.7, z: 0.05 });

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 14.5, 0.05);
  waist.add(headGroup);
  const skull = part(headGroup, sphere(4, 18, 14), skin, { y: 3 });
  skull.scale.set(0.92, 1.06, 0.96);
  for (const side of [-1, 1]) {
    const ear = part(headGroup, sphere(0.74, 8, 8), skin, { x: side * 3.62, y: 2.88, z: -0.12, cast: false });
    ear.scale.set(0.46, 1, 0.72);
    const eyeBall = part(headGroup, sphere(0.32, 10, 8), eye, { x: side * 1.28, y: 3.12, z: 3.56, cast: false });
    eyeBall.scale.set(1, 1, 0.55);
    part(headGroup, round(1.12, 0.2, 0.22, 0.08), brow, { x: side * 1.28, y: 3.84, z: 3.5, cast: false }).rotation.z = side * -0.06;
  }
  part(headGroup, round(0.52, 1.12, 0.56, 0.22), skin, { y: 2.68, z: 3.74, cast: false }).rotation.x = -0.16;
  headGroup.add(hair(cut, hairMat));
  headAccessory(headGroup, accessory, avatarColor);

  // An invisible cylinder over the figure is what the mouse ray hits.
  const hitProxy = new THREE.Mesh(cylinder(9.5, 9.5, 52, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
  hitProxy.position.y = 26;
  root.add(hitProxy);

  const bodyMaterials = new Set();
  root.traverse((obj) => {
    obj.userData.agentId = agent.id;
    if (!obj.isMesh) return;
    for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
      if (mat.isMeshStandardMaterial) bodyMaterials.add(mat);
    }
  });

  return {
    id: agent.id,
    root,
    hitProxy,
    figure,
    hips,
    waist,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    bodyMaterials: [...bodyMaterials],
    statusRingMat,
    orbitArc,
    orbitArcMat,
    pulseRing,
    pulseRingMat,
    selectionRing,
    chief,
    seed: (h % 100) * 0.17,
  };
}

/** Free everything a character owns (the shared primitives stay). */
export function disposeCharacter(rig) {
  rig.root.traverse((obj) => obj.isMesh && obj.material && obj.material.dispose());
  rig.root.removeFromParent();
}

const IDLE = { shoulderZ: [-0.05, 0.05], elbowX: -0.14 };

/**
 * Pose a character for one frame and ease it toward that pose.
 * `pose` carries: t, dt, walking, seated, working, offline, onDuty (at the
 * desk), huddle (standing elsewhere), facingYaw, statusColor, dimmed,
 * selected, pulse (a ring spreading outward).
 */
export function animateCharacter(rig, pose) {
  const dt = Math.min(Math.max(pose.dt, 0.001), 0.1);
  const ease = 1 - Math.exp(-dt * 12); // body
  const quick = 1 - Math.exp(-dt * 18); // arms while typing
  const turn = 1 - Math.exp(-dt * 10); // facing
  const fade = 1 - Math.exp(-dt * 8); // rings and transparency
  const t = pose.t;
  const seed = rig.seed;
  const breathe = pose.offline ? 0 : Math.sin(t * 2.1 + seed);

  let yaw = pose.facingYaw - rig.figure.rotation.y;
  yaw = ((yaw + Math.PI) % TAU + TAU) % TAU - Math.PI;
  rig.figure.rotation.y += yaw * turn;

  // The target pose. Anything left at zero is a neutral joint.
  const target = {
    hipsY: 22.5, hipX: [0, 0], hipZ: [0, 0], kneeX: [0, 0],
    waistX: 0, waistY: 0, waistZ: 0,
    shoulderX: [0, 0], shoulderZ: [...IDLE.shoulderZ], elbowX: [IDLE.elbowX, IDLE.elbowX],
    headX: 0, headY: 0, headZ: 0,
  };
  let typing = false;

  if (pose.walking) {
    const step = Math.sin(t * 9.8 + seed);
    target.hipsY = 22.5 + Math.abs(step) * 1.55;
    target.hipX = [step * 0.6, -step * 0.6];
    target.kneeX = [Math.max(0, -step * 0.56) + 0.06, Math.max(0, step * 0.56) + 0.06];
    target.waistX = 0.045;
    target.waistY = -step * 0.09;
    target.waistZ = step * 0.025;
    target.shoulderX = [-step * 0.46, step * 0.46];
    target.elbowX = [-0.26 - Math.max(0, step * 0.16), -0.26 - Math.max(0, -step * 0.16)];
    target.headY = Math.sin(t * 1.15 + seed) * 0.07;
    target.headX = -0.02 + Math.abs(step) * 0.02;
  } else if (pose.seated) {
    target.hipsY = 13.2 + breathe * 0.06;
    target.hipX = [-1.48, -1.48];
    target.hipZ = [-0.03, 0.03];
    target.kneeX = [1.48, 1.48];
    if (pose.offline) {
      // Slumped over the desk.
      target.waistX = 0.07;
      target.shoulderX = [-0.48, -0.48];
      target.shoulderZ = [0.06, -0.06];
      target.elbowX = [-0.78, -0.78];
      target.headX = 0.14;
    } else if (pose.working) {
      typing = true;
      const drive = 0.74 + 0.26 * Math.sin(t * 2.6 + seed * 1.7);
      const tap = Math.sin(t * 16 + seed) * 0.13 * drive;
      const tapRight = Math.sin(t * 16 + seed + Math.PI * 0.88) * 0.13 * drive;
      target.waistX = 0.095 + Math.sin(t * 2.9 + seed) * 0.016;
      target.waistY = Math.sin(t * 0.95 + seed) * 0.04;
      target.shoulderX = [-0.62 + tap * 0.25, -0.62 + tapRight * 0.25];
      target.shoulderZ = [0.1, -0.1];
      target.elbowX = [-0.78 + tap, -0.78 + tapRight];
      target.headY = Math.sin(t * 1.45 + seed) * 0.18;
      target.headX = 0.04 + Math.sin(t * 2.1 + seed) * 0.028;
      target.headZ = Math.sin(t * 0.88 + seed) * 0.024;
    } else if (pose.onDuty) {
      // At the desk but not on a job: type, drift, look around in a slow cycle.
      const phase = (((t * 0.14 + seed * 0.37) % 1) + 1) % 1;
      if (phase < 0.5) {
        typing = true;
        const tap = Math.sin(t * 12.5 + seed) * 0.11;
        const tapRight = Math.sin(t * 12.5 + seed + Math.PI * 0.9) * 0.11;
        target.waistX = 0.085 + breathe * 0.01;
        target.waistY = Math.sin(t * 0.8 + seed) * 0.03;
        target.shoulderX = [-0.6 + tap * 0.27, -0.6 + tapRight * 0.27];
        target.shoulderZ = [0.09, -0.09];
        target.elbowX = [-0.78 + tap, -0.78 + tapRight];
        target.headY = Math.sin(t * 1.1 + seed) * 0.16;
        target.headX = 0.035 + breathe * 0.015;
        target.headZ = Math.sin(t * 0.7 + seed) * 0.018;
      } else if (phase < 0.72) {
        // One hand on the mouse, thinking.
        const drift = Math.sin(t * 5.2 + seed);
        target.waistX = 0.065 + breathe * 0.01;
        target.waistY = -0.03 + Math.sin(t * 0.9 + seed) * 0.02;
        target.shoulderX = [-0.54, -0.58 + drift * 0.025];
        target.shoulderZ = [0.08, -0.16];
        target.elbowX = [-0.76 + Math.sin(t * 1.8 + seed) * 0.02, -0.74 + drift * 0.04];
        target.headZ = 0.04;
        target.headY = -0.14 + Math.sin(t * 1.2 + seed) * 0.04;
        target.headX = 0.04 + breathe * 0.014;
      } else if (phase < 0.88) {
        // Hands down, glancing aside.
        target.waistX = 0.02 + breathe * 0.008;
        target.waistY = Math.sin(t * 0.65 + seed) * 0.035;
        target.shoulderX = [-0.45, -0.45];
        target.shoulderZ = [0.05, -0.05];
        target.elbowX = [-0.72 + breathe * 0.02, -0.72 - breathe * 0.02];
        target.headX = 0.03 + Math.sin(t * 3.1 + seed) * 0.055;
        target.headY = Math.sin(t * 0.8 + seed) * 0.12;
        target.headZ = Math.sin(t * 0.6 + seed) * 0.022;
      } else {
        // Reach for the mug.
        const reach = Math.sin(((phase - 0.88) / 0.12) * Math.PI);
        target.waistX = 0.065 - reach * 0.02;
        target.waistY = -0.07 * reach;
        target.shoulderX = [-0.5, -0.58 + (-0.82 - -0.58) * reach];
        target.shoulderZ = [0.06, -0.1 + (-0.18 - -0.1) * reach];
        target.elbowX = [-0.74, -0.74 + (-0.58 - -0.74) * reach];
        target.headY = -0.12 * reach + Math.sin(t * 0.9 + seed) * 0.05;
        target.headX = 0.03 - reach * 0.02;
        target.headZ = -0.022 * reach;
      }
    } else {
      // Seated somewhere else (a meeting).
      const sway = Math.sin(t * 2.4 + seed);
      target.waistX = 0.055 + breathe * 0.012;
      target.waistY = Math.sin(t * 0.75 + seed) * 0.045;
      target.shoulderX = [-0.46 + sway * 0.04, -0.46 - sway * 0.04];
      target.shoulderZ = [0.06, -0.06];
      target.elbowX = [-0.74 + sway * 0.05, -0.74 - sway * 0.05];
      target.headY = Math.sin(t * 0.95 + seed) * 0.15;
      target.headX = 0.02 + Math.sin(t * 2.5 + seed) * 0.042;
      target.headZ = Math.sin(t * 0.7 + seed) * 0.02;
    }
  } else if ((pose.huddle || pose.working) && !pose.offline) {
    // Standing and talking: weight shifts, hands gesture.
    const rock = Math.sin(t * 1.15 + seed);
    const gesture = Math.sin(t * 3.8 + seed);
    target.hipsY = 22.5 + breathe * 0.16 + Math.abs(rock) * 0.18;
    target.hipZ = [-0.025 + rock * 0.018, 0.025 + rock * 0.018];
    target.waistX = 0.02 + breathe * 0.015;
    target.waistY = Math.sin(t * 1.4 + seed) * 0.08;
    target.waistZ = -rock * 0.025;
    target.shoulderX = [-0.34 + gesture * 0.14, -0.38 - gesture * 0.14];
    target.shoulderZ = [0.04 + Math.sin(t * 2.1 + seed) * 0.03, -0.04 - Math.sin(t * 2.1 + seed) * 0.03];
    target.elbowX = [-0.62 + gesture * 0.16, -0.66 - gesture * 0.16];
    target.headX = 0.02 + Math.sin(t * 2.8 + seed) * 0.06;
    target.headY = Math.sin(t * 1.35 + seed) * 0.15;
    target.headZ = Math.sin(t * 1.05 + seed) * 0.03;
  } else {
    // Standing at ease.
    target.hipsY = 22.5 + breathe * 0.16;
    target.waistX = breathe * 0.015;
    target.waistY = pose.offline ? 0 : Math.sin(t * 0.7 + seed) * 0.04;
    target.shoulderX = [breathe * 0.03, -breathe * 0.03];
    target.headY = pose.offline ? 0 : Math.sin(t * 0.75 + seed) * 0.11;
    target.headX = pose.offline ? 0.12 : breathe * 0.02;
  }

  const lerp = (current, goal, k) => current + (goal - current) * k;
  rig.hips.position.y = lerp(rig.hips.position.y, target.hipsY, ease);
  rig.leftLeg.hip.rotation.x = lerp(rig.leftLeg.hip.rotation.x, target.hipX[0], ease);
  rig.rightLeg.hip.rotation.x = lerp(rig.rightLeg.hip.rotation.x, target.hipX[1], ease);
  rig.leftLeg.hip.rotation.z = lerp(rig.leftLeg.hip.rotation.z, target.hipZ[0], ease);
  rig.rightLeg.hip.rotation.z = lerp(rig.rightLeg.hip.rotation.z, target.hipZ[1], ease);
  rig.leftLeg.knee.rotation.x = lerp(rig.leftLeg.knee.rotation.x, target.kneeX[0], ease);
  rig.rightLeg.knee.rotation.x = lerp(rig.rightLeg.knee.rotation.x, target.kneeX[1], ease);
  rig.waist.rotation.x = lerp(rig.waist.rotation.x, target.waistX, ease);
  rig.waist.rotation.y = lerp(rig.waist.rotation.y, target.waistY, ease);
  rig.waist.rotation.z = lerp(rig.waist.rotation.z, target.waistZ, ease);
  const armK = typing ? quick : ease;
  rig.leftArm.shoulder.rotation.x = lerp(rig.leftArm.shoulder.rotation.x, target.shoulderX[0], armK);
  rig.rightArm.shoulder.rotation.x = lerp(rig.rightArm.shoulder.rotation.x, target.shoulderX[1], armK);
  rig.leftArm.shoulder.rotation.z = lerp(rig.leftArm.shoulder.rotation.z, target.shoulderZ[0], ease);
  rig.rightArm.shoulder.rotation.z = lerp(rig.rightArm.shoulder.rotation.z, target.shoulderZ[1], ease);
  rig.leftArm.elbow.rotation.x = lerp(rig.leftArm.elbow.rotation.x, target.elbowX[0], armK);
  rig.rightArm.elbow.rotation.x = lerp(rig.rightArm.elbow.rotation.x, target.elbowX[1], armK);
  rig.headGroup.rotation.x = lerp(rig.headGroup.rotation.x, target.headX, ease);
  rig.headGroup.rotation.y = lerp(rig.headGroup.rotation.y, target.headY, ease);
  rig.headGroup.rotation.z = lerp(rig.headGroup.rotation.z, target.headZ, ease);

  // Rings.
  if (rig.statusRingMat.userData.color !== pose.statusColor) {
    rig.statusRingMat.color.set(pose.statusColor);
    rig.statusRingMat.userData.color = pose.statusColor;
  }
  const glow = pose.dimmed ? 0.14 : pose.offline ? 0.22 : pose.selected || pose.working ? 0.85 : pose.huddle ? 0.6 : 0.45;
  const glowStep = glow - rig.statusRingMat.opacity;
  rig.statusRingMat.opacity = Math.abs(glowStep) > 0.004 ? rig.statusRingMat.opacity + glowStep * fade : glow;

  if (pose.working && !pose.offline) {
    rig.orbitArcMat.color.set(pose.statusColor);
    rig.orbitArcMat.opacity = pose.dimmed ? 0.14 : 0.85;
    rig.orbitArc.visible = true;
    rig.orbitArc.rotation.z = -(t * 2.6 + seed);
  } else {
    rig.orbitArcMat.opacity = 0;
    rig.orbitArc.visible = false;
  }

  if (pose.pulse) {
    const spread = ((t * 0.9 + seed) % 1 + 1) % 1;
    rig.pulseRing.scale.setScalar(1 + spread * 0.85);
    rig.pulseRingMat.color.set(pose.statusColor);
    rig.pulseRingMat.opacity = (pose.dimmed ? 0.2 : 1) * (1 - spread) * 0.78;
  } else {
    rig.pulseRingMat.opacity = 0;
  }
  rig.selectionRing.visible = Boolean(pose.selected);

  // Dim or offline bodies go translucent; everything else is opaque.
  const bodyFade = pose.dimmed ? 0.22 : pose.offline ? 0.48 : 1;
  if (rig.root.userData.fade !== bodyFade) {
    let settled = true;
    for (const mat of rig.bodyMaterials) {
      const goal = (typeof mat.userData.baseOpacity === "number" ? mat.userData.baseOpacity : 1) * bodyFade;
      const next = mat.opacity + (goal - mat.opacity) * fade;
      if (Math.abs(next - goal) < 0.008) mat.opacity = goal;
      else {
        mat.opacity = next;
        settled = false;
      }
      const seeThrough = mat.opacity < 0.99;
      if (mat.transparent !== seeThrough) {
        mat.transparent = seeThrough;
        mat.depthWrite = !seeThrough;
        mat.needsUpdate = true;
      }
    }
    if (settled) rig.root.userData.fade = bodyFade;
  }
}
