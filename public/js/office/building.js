// The shell of the headquarters: white plinth, marble atrium, the parquet or
// marble bays and the walls around them — plaster with windows on the outside,
// glass partitions with doorways between the bays, and low glass rails along
// the open front edge.
import * as THREE from "three";
import { BAYS, DOORS, PLAN_W, PLAN_H, toX, toZ } from "./plan.js";

const OUTER_WALL_H = 92;
const PARTITION_H = 88;
const RAIL_H = 52;
const RAIL_BASE = 5;
const MULLION = 8.5;
const SHEET_EDGE = 25; // a wall within this many px of the border is "outside"
const DOOR_RAIL = 74; // top of the glass door leaves

/** A box of w × h × d centred on (x, y, z). */
export function box(parent, w, h, d, x, y, z, material, { cast = false, receive = false } = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

function endpoints(x1, y1, x2, y2) {
  const horizontal = Math.abs(y2 - y1) < 0.5;
  const from = horizontal ? Math.min(x1, x2) : Math.min(y1, y2);
  const to = horizontal ? Math.max(x1, x2) : Math.max(y1, y2);
  // `at` turns a position along the wall (plus an offset to its right) into x/z.
  const at = (pos, offset = 0) =>
    horizontal ? [toX(pos), toZ(y1 + offset)] : [toX(x1 + offset), toZ(pos)];
  return { horizontal, from, to, length: to - from, mid: (from + to) / 2, at };
}

/**
 * Outside wall: plaster with a window in the middle of long stretches, an
 * oak-slat panel either side of the window and a dark rail along the floor.
 */
function outerWall(group, x1, y1, x2, y2, m, wideCentre = false) {
  const { horizontal, from, to, length, mid, at } = endpoints(x1, y1, x2, y2);
  if (length < 4) return;
  const h = OUTER_WALL_H;
  const parts = [];
  const side = wideCentre ? 60 : length >= 250 ? 54 : 48;
  const margin = length >= 250 ? 28 : 14;
  if (length >= 135) {
    const a = from + margin;
    const b = mid - side - margin;
    const c = mid + side + margin;
    const d = to - margin;
    const minPane = length >= 250 ? 32 : 22;
    parts.push({ a: from, b: a, kind: "solid" });
    if (b - a > minPane) {
      parts.push({ a, b, kind: "window" }, { a: b, b: mid - side, kind: "slat" });
    } else if (mid - side > a) {
      parts.push({ a, b: mid - side, kind: "solid" });
    }
    parts.push({ a: mid - side, b: mid + side, kind: "solid" });
    if (d - c > minPane) {
      parts.push({ a: mid + side, b: c, kind: "slat" }, { a: c, b: d, kind: "window" });
    } else if (d > mid + side) {
      parts.push({ a: mid + side, b: d, kind: "solid" });
    }
    parts.push({ a: d, b: to, kind: "solid" });
  } else {
    parts.push({ a: from, b: to, kind: "solid" });
  }

  const span = (len, thick) => (horizontal ? [len, thick] : [thick, len]);
  for (const part of parts) {
    const len = part.b - part.a;
    if (len < 2) continue;
    const [cx, cz] = at((part.a + part.b) / 2);
    if (part.kind === "solid" || part.kind === "slat") {
      const [w, d] = span(len, MULLION);
      box(group, w, h, d, cx, h / 2, cz, m.plaster, { cast: true, receive: true });
      const [rx, rz] = at((part.a + part.b) / 2, MULLION * 0.85);
      const [rw, rd] = span(len, 1);
      box(group, rw, 2.2, rd, rx, 2.2, rz, m.mullion);
      if (part.kind === "slat") {
        const [sx, sz] = at((part.a + part.b) / 2, MULLION);
        const inner = Math.max(4, len - 2);
        const [sw, sd] = span(inner, 1.8);
        box(group, sw, h - 10, sd, sx, 4 + (h - 10) / 2, sz, m.slats, { cast: true, receive: true });
      }
      continue;
    }
    // Window: a low sill, a lintel, glass and a slim frame around the panes.
    const glassTop = h - 9;
    const glassH = glassTop - 11;
    const [sw, sd] = span(len, MULLION);
    box(group, sw, 11, sd, cx, 11 / 2, cz, m.plaster, { cast: true, receive: true });
    box(group, sw, 9, sd, cx, h - 4.5, cz, m.plaster, { cast: true, receive: true });
    const [gw, gd] = span(len - 2, 1.35);
    box(group, gw, glassH, gd, cx, 11 + glassH / 2, cz, m.curtainGlass);
    const frame = MULLION * 0.42;
    for (const y of [11.7, glassTop - 0.7]) {
      const [fw, fd] = span(len, frame);
      box(group, fw, 1.35, fd, cx, y, cz, m.mullion);
    }
    const panes = len > 62 ? 2 : 1;
    for (let i = 0; i <= panes; i++) {
      const [px, pz] = at(part.a + (len * i) / panes);
      const [pw, pd] = span(1.4, frame);
      box(group, pw, glassH + 0.6, pd, px, 11 + glassH / 2, pz, m.mullion);
    }
  }
  const [cx, cz] = at(mid);
  const [cw, cd] = span(length + MULLION, MULLION + 0.8);
  box(group, cw, 2.2, cd, cx, h + 1.1, cz, m.wallCap, { receive: true });
}

/**
 * Glass partition between two bays. Doorways cut it into glass runs; each
 * doorway gets posts, a glazed leaf with a top rail, and a pair of pull handles.
 */
function partition(group, x1, y1, x2, y2, doors, m, { accent, focused }) {
  const { horizontal, from, to, length, mid, at } = endpoints(x1, y1, x2, y2);
  if (length < 4) return;
  const h = PARTITION_H;
  const span = (len, thick) => (horizontal ? [len, thick] : [thick, len]);
  const cuts = doors.filter((d) => d.pos > from + 4 && d.pos < to - 4).sort((a, b) => a.pos - b.pos);
  const runs = [];
  let cursor = from;
  for (const door of cuts) {
    const lo = Math.max(cursor, door.pos - door.width / 2);
    const hi = Math.min(to, door.pos + door.width / 2);
    if (lo - cursor > 3) runs.push([cursor, lo]);
    for (const edge of [lo, hi]) {
      const [px, pz] = at(edge);
      box(group, 2, h, 2, px, h / 2, pz, m.mullion);
    }
    const width = hi - lo;
    const [cx, cz] = at((lo + hi) / 2);
    if (width <= 96) {
      for (const [y, thick] of [[DOOR_RAIL, 1.7], [h - 0.65, 1.8]]) {
        const [w, d] = span(width, thick);
        box(group, w, 1.3, d, cx, y, cz, m.mullion);
      }
      const leaf = Math.max(2, width - 2);
      const [gw, gd] = span(leaf, 1.2);
      box(group, gw, DOOR_RAIL - 2, gd, cx, DOOR_RAIL + (h - DOOR_RAIL - 0.8) / 2, cz, m.curtainGlass);
    }
    if (width <= 78) {
      for (const side of [-1, 1]) {
        const px = side < 0 ? lo + 4.5 : hi - 4.5;
        const [hx, hz] = at(px, 2.2);
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 16, 8), m.steel);
        bar.position.set(hx, 34, hz);
        group.add(bar);
        for (const y of [28.5, 39.5]) {
          const [ax, az] = at(px, 1.1);
          const [w, d] = span(0.8, 2);
          box(group, w, 0.8, d, ax, y, az, m.steel);
        }
      }
    }
    cursor = hi;
  }
  if (to - cursor > 3) runs.push([cursor, to]);
  for (const end of [from, to]) {
    const [px, pz] = at(end);
    box(group, 2, h, 2, px, h / 2, pz, m.mullion);
  }
  for (const [a, b] of runs) {
    const len = b - a;
    const [cx, cz] = at((a + b) / 2);
    for (const y of [1.75, h - 0.65]) {
      const [w, d] = span(len, 1.8);
      box(group, w, 1.3, d, cx, y, cz, m.mullion, { receive: y < 2 });
    }
    const glassH = h - 3;
    const [gw, gd] = span(len, 1.2);
    box(group, gw, glassH, gd, cx, 2.4 + glassH / 2, cz, m.curtainGlass);
    if (len > 28) {
      const [fw, fd] = span(len - 2, 1.45);
      box(group, fw, 13, fd, cx, 40, cz, m.frosted);
    }
    if (len > 115) {
      const n = Math.floor(len / 115);
      for (let i = 1; i <= n; i++) {
        const [px, pz] = at(a + (len * i) / (n + 1));
        box(group, 1.35, h - 1.5, 1.6, px, h / 2, pz, m.mullion);
      }
    }
  }
  if (focused) {
    const [cx, cz] = at(mid);
    const [w, d] = span(length, 2.6);
    const glow = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.85, roughness: 0.3 });
    box(group, w, 1.8, d, cx, h + 0.9, cz, glow);
  }
}

/** Low glass rail along the open front: a plaster kerb, a dark sill, glass and posts. */
function frontRail(group, x1, y1, x2, y2, m) {
  const { horizontal, from, to, length, mid, at } = endpoints(x1, y1, x2, y2);
  if (length < 4) return;
  const h = RAIL_H;
  const span = (len, thick) => (horizontal ? [len, thick] : [thick, len]);
  const [cx, cz] = at(mid);
  const [kw, kd] = span(length + 3, 4.2);
  box(group, kw, RAIL_BASE, kd, cx, RAIL_BASE / 2, cz, m.plaster, { cast: true, receive: true });
  const [sw, sd] = span(length + 2, 1.9);
  box(group, sw, 1.1, sd, cx, RAIL_BASE + 0.55, cz, m.mullion);
  const glassBottom = RAIL_BASE + 1.1;
  const glassH = h - glassBottom;
  const [gw, gd] = span(length - 1, 1);
  box(group, gw, glassH, gd, cx, glassBottom + glassH / 2, cz, m.frontGlass);
  const posts = Math.max(1, Math.round(length / 118));
  for (let i = 0; i <= posts; i++) {
    const [px, pz] = at(from + (length * i) / posts);
    const size = i === 0 || i === posts ? 2 : 1.35;
    box(group, size, h, size, px, h / 2, pz, m.mullion);
  }
}

const doorsOn = (bay, side) =>
  DOORS.filter((d) => d.bay === bay.id)
    .filter((d) => side === "top" ? d.horizontal && Math.abs(d.y - bay.y) < 4
      : side === "bottom" ? d.horizontal && Math.abs(d.y - (bay.y + bay.height)) < 4
      : side === "left" ? !d.horizontal && Math.abs(d.x - bay.x) < 4
      : !d.horizontal && Math.abs(d.x - (bay.x + bay.width)) < 4)
    .map((d) => ({ pos: side === "top" || side === "bottom" ? d.x : d.y, width: d.width }));

const touches = {
  top: (bay) => bay.y <= SHEET_EDGE,
  left: (bay) => bay.x <= SHEET_EDGE,
  bottom: (bay) => bay.y + bay.height >= PLAN_H - SHEET_EDGE,
  right: (bay) => bay.x + bay.width >= PLAN_W - SHEET_EDGE,
};

/** The four walls of one bay; `focus` carries the accent of the focused bay. */
function bayWalls(group, bay, m, focused) {
  const { x, y, width, height } = bay;
  const opts = { accent: bay.accent, focused };
  const stub = { wideCentre: bay.id === "command" };
  if (touches.top(bay)) outerWall(group, x, y, x + width, y, m, stub.wideCentre);
  else partition(group, x, y, x + width, y, doorsOn(bay, "top"), m, opts);
  if (touches.left(bay)) outerWall(group, x, y, x, y + height, m);
  else partition(group, x, y, x, y + height, doorsOn(bay, "left"), m, opts);
  if (touches.bottom(bay)) frontRail(group, x, y + height, x + width, y + height, m);
  else partition(group, x, y + height, x + width, y + height, doorsOn(bay, "bottom"), m, opts);
  if (touches.right(bay)) frontRail(group, x + width, y, x + width, y + height, m);
  else partition(group, x + width, y, x + width, y + height, doorsOn(bay, "right"), m, opts);
}

/** Short wall stubs that close the gaps between neighbouring outer walls. */
function wallStubs(group, m) {
  outerWall(group, 335, 20, 350, 20, m);
  outerWall(group, 650, 20, 665, 20, m);
  outerWall(group, 20, 225, 20, 240, m);
  outerWall(group, 20, 445, 20, 460, m);
  frontRail(group, 980, 225, 980, 240, m);
  frontRail(group, 980, 445, 980, 460, m);
  frontRail(group, 490, 630, 510, 630, m);
}

/**
 * Build the whole shell. Returns the group plus `setFocus(bayId | null)`:
 * with a bay selected the others get a washed-out veil and its own walls glow.
 */
export function buildBuilding(m) {
  const root = new THREE.Group();
  const statics = new THREE.Group();
  const overlays = new Map();
  root.add(statics);

  box(statics, PLAN_W + 28, 14, PLAN_H + 28, 0, -7, 0, m.plinthTop, { cast: true, receive: true });
  box(statics, PLAN_W + 18, 5, PLAN_H + 18, 0, -16.5, 0, m.mullion, { receive: true });
  box(statics, PLAN_W + 38, 8, PLAN_H + 38, 0, -23, 0, m.plinthSide, { receive: true });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(PLAN_W + 230, PLAN_H + 230),
    new THREE.MeshBasicMaterial({ map: m.dropShadow, transparent: true, opacity: m.dark ? 0.76 : 0.56, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -28;
  statics.add(shadow);

  box(statics, PLAN_W - 12, 0.5, PLAN_H - 12, 0, 0.25, 0, m.corridorMarble, { receive: true });
  for (const strip of [
    { x: 342.5, y: 248, w: 1.2, d: 404 },
    { x: 657.5, y: 248, w: 1.2, d: 404 },
    { x: 500, y: 452, w: 924, d: 1.2 },
  ]) {
    box(statics, strip.w, 0.24, strip.d, toX(strip.x), 0.55, toZ(strip.y), m.steel, { receive: true });
  }

  const floors = []; // one clickable plate per bay
  for (const bay of BAYS) {
    const cx = toX(bay.x + bay.width / 2);
    const cz = toZ(bay.y + bay.height / 2);
    const floor = box(statics, bay.width - 2, 0.9, bay.height - 2, cx, 0.65, cz, bay.marble ? m.marbleTile : m.parquet, {
      receive: true,
    });
    floor.userData.bayId = bay.id;
    floors.push(floor);
    bayWalls(statics, bay, m, false);

    const glow = new THREE.Group();
    const accentMat = new THREE.MeshBasicMaterial({ color: bay.accent, transparent: true, opacity: 0.72 });
    const N = 2.8;
    box(glow, bay.width - 6, 0.35, N, cx, 1.25, toZ(bay.y + 4), accentMat);
    box(glow, bay.width - 6, 0.35, N, cx, 1.25, toZ(bay.y + bay.height - 4), accentMat);
    box(glow, N, 0.35, bay.height - 6, toX(bay.x + 4), 1.25, cz, accentMat);
    box(glow, N, 0.35, bay.height - 6, toX(bay.x + bay.width - 4), 1.25, cz, accentMat);
    const topMat = new THREE.MeshStandardMaterial({ color: bay.accent, emissive: bay.accent, emissiveIntensity: 0.85, roughness: 0.3 });
    const rail = (w, d, x, z) => box(glow, w, 1.8, d, x, PARTITION_H + 0.9, z, topMat);
    if (!touches.top(bay)) rail(bay.width, 2.6, cx, toZ(bay.y));
    if (!touches.bottom(bay)) rail(bay.width, 2.6, cx, toZ(bay.y + bay.height));
    if (!touches.left(bay)) rail(2.6, bay.height, toX(bay.x), cz);
    if (!touches.right(bay)) rail(2.6, bay.height, toX(bay.x + bay.width), cz);

    const veil = new THREE.Mesh(
      new THREE.PlaneGeometry(bay.width - 3, bay.height - 3),
      new THREE.MeshBasicMaterial({ color: m.dark ? "#020617" : "#e2e8f0", transparent: true, opacity: m.dark ? 0.48 : 0.34, depthWrite: false }),
    );
    veil.rotation.x = -Math.PI / 2;
    veil.position.set(cx, 1.24, cz);
    glow.visible = veil.visible = false;
    overlays.set(bay.id, { glow, veil });
    root.add(glow, veil);
  }
  wallStubs(statics, m);

  return {
    group: root,
    floors,
    setFocus(bayId) {
      for (const [id, { glow, veil }] of overlays) {
        glow.visible = bayId != null && id === bayId;
        veil.visible = bayId != null && id !== bayId;
      }
    },
  };
}
