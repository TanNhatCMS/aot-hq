// Furniture and fittings. Loose pieces come from Kenney's CC0 Furniture Kit
// (GLB, re-tinted per theme); everything bespoke — desks, racks, the boardroom
// table, the reception counter, the welcome totem, the ficus — is built from
// primitives. All positions are plan pixels (see plan.js).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { BAYS, FLOOR_Y, VACANT_DESKS, bayOf, deskOf, hash, screenOf, toX, toZ } from "./plan.js";
import * as tex from "./textures.js";

const KIT = [
  "bookcaseClosed", "chairDesk", "chairModernCushion", "kitchenCabinet",
  "kitchenCoffeeMachine", "kitchenFridgeSmall", "lampRoundFloor", "loungeDesignChair",
  "loungeSofa", "plantSmall1", "pottedPlant", "tableCoffee", "tableRound",
];
const FURNITURE_URL = "/vendor/models/furniture/";

/** Load the kit once; each entry is re-centred so it stands on y = 0. */
export async function loadFurniture() {
  const loader = new GLTFLoader();
  const results = await Promise.allSettled(
    KIT.map(async (name) => {
      const gltf = await loader.loadAsync(`${FURNITURE_URL}${name}.glb`);
      gltf.scene.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(gltf.scene);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      bounds.getSize(size);
      bounds.getCenter(center);
      const root = new THREE.Group();
      gltf.scene.position.set(-center.x, -bounds.min.y, -center.z);
      root.add(gltf.scene);
      root.updateMatrixWorld(true);
      return [name, { root, size: { x: Math.max(0.001, size.x), y: Math.max(0.001, size.y), z: Math.max(0.001, size.z) } }];
    }),
  );
  const kit = new Map();
  const geometries = new Set();
  for (const result of results) {
    if (result.status !== "fulfilled") {
      console.error("furniture model failed to load", result.reason);
      continue;
    }
    kit.set(...result.value);
    result.value[1].root.traverse((obj) => obj.isMesh && geometries.add(obj.geometry));
  }
  return { kit, geometries, dispose: () => geometries.forEach((g) => g.dispose()) };
}

export function buildProps(furniture, materials, agents, dark) {
  return new Workshop(furniture, materials, agents, dark).build();
}

class Workshop {
  constructor(furniture, m, agents, dark) {
    this.furniture = furniture;
    this.kit = furniture.kit;
    this.m = m;
    this.agents = agents;
    this.dark = dark;
    this.light = !dark;
    this.tinted = new Map(); // shared re-tinted clones of the kit's materials
    this.shapes = new Map(); // geometry cache, keyed by dimensions
    this.owned = new Set(); // materials and geometries made here
    this.screens = new Map(); // agent id -> its monitors and their two states
    this.leds = []; // rack lights that blink
    this.animated = []; // { object, tick(t, dt, active) }
  }

  material(params) {
    const mat = new THREE.MeshStandardMaterial(params);
    this.owned.add(mat);
    return mat;
  }

  cached(key, make) {
    let shape = this.shapes.get(key);
    if (!shape) {
      shape = make();
      this.shapes.set(key, shape);
      this.owned.add(shape);
    }
    return shape;
  }

  box(w, h, d) {
    return this.cached(`box:${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
  }

  rbox(w, h, d, segments = 2, radius = 0.6) {
    return this.cached(`rbox:${w},${h},${d},${segments},${radius}`, () => new RoundedBoxGeometry(w, h, d, segments, radius));
  }

  cylinder(top, bottom, height, segments) {
    return this.cached(`cyl:${top},${bottom},${height},${segments}`, () => new THREE.CylinderGeometry(top, bottom, height, segments));
  }

  torus(radius, tube, radial, tubular) {
    return this.cached(`torus:${radius},${tube},${radial},${tubular}`, () => new THREE.TorusGeometry(radius, tube, radial, tubular));
  }

  /** A mesh at (x, y, z); shadows are opt-in because most parts only receive. */
  mesh(parent, shape, mat, x = 0, y = 0, z = 0, { cast = false, receive = false } = {}) {
    const mesh = new THREE.Mesh(shape, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    parent.add(mesh);
    return mesh;
  }

  /** A box of w × h × d centred on (x, y, z), like the one in building.js. */
  slab(parent, w, h, d, x, y, z, mat, shadows) {
    return this.mesh(parent, this.box(w, h, d), mat, x, y, z, shadows);
  }

  textured(canvas, params, { emissiveTint = "#ffffff" } = {}) {
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    this.owned.add(map);
    const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: emissiveTint, ...params });
    this.owned.add(mat);
    return mat;
  }

  /**
   * Kit material after the theme wash: woods, carpets, metals and plants take
   * the palette's colour, then a per-piece `tint` (by material name) and an
   * `emissive` override are applied.
   */
  tint(src, { tint, env, emissive } = {}) {
    const key = `${src.uuid}|${this.dark ? 1 : 0}|${env ?? ""}|${JSON.stringify(tint ?? null)}|${JSON.stringify(emissive ?? null)}`;
    const cached = this.tinted.get(key);
    if (cached) return cached;
    const mat = src.clone();
    this.tinted.set(key, mat);
    if (!mat.isMeshStandardMaterial) return mat;
    const c = this.light;
    mat.envMapIntensity = env ?? (c ? 0.55 : 0.78);
    const name = (src.name || "").toLowerCase();
    const wood = (color, cap, roughness) => {
      mat.color.set(color);
      mat.roughness = roughness;
      mat.metalness = 0.04;
      mat.envMapIntensity = Math.min(mat.envMapIntensity, cap);
    };
    if (name.includes("wooddark")) wood(c ? "#634328" : "#2e241d", 0.4, 0.62);
    else if (name.includes("wood")) wood(c ? "#a07448" : "#3d3026", 0.45, 0.58);
    else if (name.includes("plant")) {
      mat.color.set(c ? "#245935" : "#1c5430");
      mat.roughness = 0.84;
      mat.metalness = 0.01;
      mat.envMapIntensity = 0.25;
    } else if (name.includes("carpetwhite")) {
      mat.color.set(c ? "#eceae4" : "#cbd5e1");
      mat.roughness = 0.68;
      mat.envMapIntensity = 0.35;
    } else if (name.includes("carpetblue")) {
      mat.color.set(c ? "#4e5f75" : "#334155");
      mat.roughness = 0.84;
      mat.envMapIntensity = 0.3;
    } else if (name.includes("carpet")) {
      mat.color.set(c ? "#5d6a7c" : "#2d3748");
      mat.roughness = 0.86;
      mat.envMapIntensity = 0.3;
    } else if (name.includes("metaldark")) {
      mat.color.set(c ? "#263143" : "#0f172a");
      mat.roughness = 0.38;
      mat.metalness = 0.62;
    } else if (name.includes("metallight")) {
      mat.color.set(c ? "#cfd8e3" : "#64748b");
      mat.roughness = 0.28;
      mat.metalness = 0.72;
    } else if (name.includes("metalmedium")) {
      mat.color.set(c ? "#475569" : "#334155");
      mat.roughness = 0.34;
      mat.metalness = 0.65;
    } else if (name.includes("metal")) {
      mat.color.set(c ? "#8c9bb0" : "#475569");
      mat.roughness = 0.32;
      mat.metalness = 0.68;
    } else if (name.includes("lamp")) {
      mat.color.set("#fff7e6");
      mat.emissive.set("#ffcf87");
      mat.emissiveIntensity = this.dark ? 1.15 : 0.58;
      mat.roughness = 0.42;
    } else if (name.includes("glass")) {
      mat.color.set("#bae6fd");
      mat.roughness = 0.1;
      mat.metalness = 0.2;
      mat.transparent = true;
      mat.opacity = 0.42;
    }
    if (tint) {
      // Longer names win, so `woodDark` is not caught by `wood`.
      const rules = Object.entries(tint).sort((a, b) => b[0].length - a[0].length);
      for (const [needle, value] of rules) {
        if (!name.includes(needle.toLowerCase())) continue;
        if (typeof value === "string") mat.color.set(value);
        else {
          if (value.color !== undefined) mat.color.set(value.color);
          if (value.roughness !== undefined) mat.roughness = value.roughness;
          if (value.metalness !== undefined) mat.metalness = value.metalness;
          if (value.envMapIntensity !== undefined) mat.envMapIntensity = value.envMapIntensity;
        }
        break;
      }
    }
    if (emissive) {
      for (const [needle, value] of Object.entries(emissive)) {
        if (name.includes(needle.toLowerCase())) {
          mat.emissive.set(value.color);
          mat.emissiveIntensity = value.intensity;
        }
      }
    }
    return mat;
  }

  /** Drop a kit model at local (x, y, z), stretched to w × h × d. */
  piece(parent, name, x, y, z, w, h, d, rot = 0, opts) {
    const model = this.kit.get(name);
    if (!model) return null;
    const item = model.root.clone(true);
    item.traverse((obj) => {
      if (!obj.isMesh) return;
      const paint = (src) => this.tint(src, opts);
      obj.material = Array.isArray(obj.material) ? obj.material.map(paint) : paint(obj.material);
      obj.castShadow = true;
      obj.receiveShadow = true;
    });
    item.scale.set(w / model.size.x, h / model.size.y, d / model.size.z);
    item.position.set(x, y, z);
    item.rotation.y = rot;
    parent.add(item);
    return item;
  }

  /** The same at plan pixel (px, py) on the floor. */
  at(parent, name, px, py, w, h, d, rot = 0, opts) {
    return this.piece(parent, name, toX(px), FLOOR_Y, toZ(py), w, h, d, rot, opts);
  }

  /* ---------- Loose furniture ---------- */

  deskChair(parent, x, y, z, rot) {
    const c = this.light;
    return this.piece(parent, "chairDesk", x, y, z, 22, 31, 22, rot, {
      tint: { carpet: c ? "#272e3b" : "#1e293b", metalMedium: c ? "#334155" : "#475569" },
      env: 1.1,
    });
  }

  sofa(parent, px, py, rot, w = 56, h = 22, d = 24) {
    const c = this.light;
    return this.at(parent, "loungeSofa", px, py, w, h, d, rot, {
      tint: {
        carpet: { color: c ? "#5d6a7c" : "#334155", roughness: 0.86, envMapIntensity: 0.3 },
        wood: { color: c ? "#8c6139" : "#3d2f24", roughness: 0.62, envMapIntensity: 0.35 },
      },
      env: 0.45,
    });
  }

  loungeChair(parent, px, py, rot) {
    const c = this.light;
    return this.at(parent, "loungeDesignChair", px, py, 26, 21, 22, rot, {
      tint: {
        carpetBlue: { color: c ? "#4a5c72" : "#3b4c63", roughness: 0.85, envMapIntensity: 0.3 },
        metal: { color: c ? "#64748b" : "#475569", roughness: 0.34, metalness: 0.68 },
      },
    });
  }

  coffeeTable(parent, px, py, rot, w = 32, h = 11.5, d = 18) {
    return this.at(parent, "tableCoffee", px, py, w, h, d, rot, {
      tint: { wood: { color: this.light ? "#96693f" : "#3d3025", roughness: 0.6, envMapIntensity: 0.38 } },
    });
  }

  bookcase(parent, px, py, rot, w = 42, h = 66, d = 18) {
    return this.at(parent, "bookcaseClosed", px, py, w, h, d, rot, {
      tint: { wood: { color: this.light ? "#7a5332" : "#38281c", roughness: 0.62, metalness: 0.04, envMapIntensity: 0.35 } },
    });
  }

  floorLamp(parent, px, py) {
    return this.at(parent, "lampRoundFloor", px, py, 16, 56, 16, 0, {
      tint: { metal: { color: "#334155", roughness: 0.34, metalness: 0.68 }, lamp: { color: "#fff8eb", roughness: 0.42, envMapIntensity: 0.35 } },
      emissive: { lamp: { color: "#ffd28a", intensity: this.dark ? 1.25 : 0.58 } },
    });
  }

  plant(parent, px, py, height, small = false) {
    const c = this.light;
    const footprint = height * (small ? 0.62 : 0.56);
    const seed = hash(`${px}-${py}`);
    return this.at(parent, small ? "plantSmall1" : "pottedPlant", px, py, footprint, height, footprint, (seed % 628) / 100, {
      tint: {
        plant: { color: c ? "#245935" : "#1c5430", roughness: 0.84, metalness: 0.01, envMapIntensity: 0.25 },
        woodDark: { color: c ? "#4a3222" : "#334155", roughness: 0.88, envMapIntensity: 0.22 },
        wood: { color: c ? "#d6cec2" : "#334155", roughness: 0.64, metalness: 0.02, envMapIntensity: 0.32 },
      },
    });
  }

  /** Café table with a cushion chair on either side. */
  cafeTable(parent, px, py) {
    const c = this.light;
    this.at(parent, "tableRound", px, py, 30, 21, 30, 0, { tint: { wood: c ? "#d6b184" : "#3d3025" } });
    for (const side of [-Math.PI / 2, Math.PI / 2]) {
      const cx = px + Math.cos(side) * 20;
      const cy = py + Math.sin(side) * 20;
      this.at(parent, "chairModernCushion", cx, cy, 17, 29, 17, Math.atan2(px - cx, py - cy), {
        tint: { carpetBlue: c ? "#475569" : "#334155", metal: "#94a3b8" },
      });
    }
  }

  rug(parent, px, py, w, d) {
    return this.mesh(parent, this.rbox(w, 0.65, d, 2, 0.25), this.m.rug, toX(px), FLOOR_Y + 0.34, toZ(py), { receive: true });
  }

  /* ---------- Bespoke pieces ---------- */

  serverRack(parent, px, py, rot, led) {
    const { m } = this;
    const g = new THREE.Group();
    this.mesh(g, this.rbox(22, 68, 26, 2, 0.9), m.mullion, 0, 34, 0, { cast: true, receive: true });
    const blade = this.material({ color: "#0f172a", roughness: 0.42, metalness: 0.6 });
    for (let i = 0; i < 7; i++) {
      const y = 10 + i * 8;
      this.mesh(g, this.box(1.4, 5.4, 21.6), blade, 10.8, y, 0);
      const light = new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? led : i % 3 === 1 ? "#10b981" : "#38bdf8", transparent: true });
      this.owned.add(light);
      this.leds.push(light);
      this.mesh(g, this.box(0.8, 1.3, 3.2), light, 11.5, y + 0.6, -6.5 + (i % 3) * 6.5);
    }
    this.mesh(g, this.cached("plane:22.8,63", () => new THREE.PlaneGeometry(22.8, 63)), m.curtainGlass, 11.95, 34, 0).rotation.y = Math.PI / 2;
    this.mesh(g, this.box(0.9, 14, 0.9), m.steel, 12.4, 68 * 0.52, 10);
    g.position.set(toX(px), FLOOR_Y, toZ(py));
    g.rotation.y = rot;
    parent.add(g);
  }

  /** The atrium ficus: an oak planter with a lit ring, a forked trunk and 76 leaves. */
  ficus(parent, px, py) {
    const { m } = this;
    const c = this.light;
    const g = new THREE.Group();
    this.mesh(g, this.cylinder(12.2, 12.8, 2.4, 32), m.mullion, 0, 1.2, 0);
    const ring = this.mesh(
      g,
      this.torus(12.8, 0.72, 10, 36),
      this.material({ color: "#fde68a", emissive: "#fbbf24", emissiveIntensity: c ? 1.1 : 1.6, roughness: 0.28 }),
      0,
      2.4,
      0,
    );
    ring.rotation.x = Math.PI / 2;
    this.mesh(g, this.cylinder(13.8, 13.1, 11, 32), this.material({ color: c ? "#efece6" : "#1e2636", roughness: 0.48, metalness: 0.05, envMapIntensity: 0.42 }), 0, 7.9, 0, { cast: true, receive: true });
    const rim = this.mesh(g, this.torus(13.8, 1.5, 12, 36), m.deskOak, 0, 13.5, 0, { cast: true, receive: true });
    rim.rotation.x = Math.PI / 2;
    this.mesh(g, this.cylinder(12.5, 12.5, 1.4, 28), this.material({ color: "#2b241c", roughness: 0.94, envMapIntensity: 0.15 }), 0, 12.9, 0, { receive: true });

    const bark = this.material({ color: "#4a3222", roughness: 0.9, metalness: 0.02, envMapIntensity: 0.2 });
    const trunk = this.mesh(g, this.cylinder(2.3, 3.6, 28, 10), bark, 0, 26, 0, { cast: true, receive: true });
    trunk.rotation.z = 0.04;
    const fork = this.mesh(g, this.cylinder(1.4, 2.4, 26, 10), bark, -0.7, 50, 0.4, { cast: true, receive: true });
    fork.rotation.z = -0.06;
    for (const b of [
      { x: -7.5, y: 49, z: 5.5, len: 22, rx: 0.42, rz: 0.56, rTop: 0.65, rBot: 1.45 },
      { x: 8.2, y: 52, z: -4.8, len: 24, rx: -0.36, rz: -0.52, rTop: 0.65, rBot: 1.45 },
      { x: 5.5, y: 47, z: 7.4, len: 20, rx: 0.5, rz: -0.35, rTop: 0.6, rBot: 1.25 },
      { x: -6.8, y: 56, z: -6.5, len: 22, rx: -0.46, rz: 0.44, rTop: 0.6, rBot: 1.3 },
      { x: -2.2, y: 66, z: 4.5, len: 18, rx: 0.3, rz: 0.22, rTop: 0.55, rBot: 1.05 },
      { x: 3.6, y: 68, z: -3.2, len: 18, rx: -0.25, rz: -0.28, rTop: 0.55, rBot: 1.05 },
      { x: -8.6, y: 62, z: -1.4, len: 17, rx: -0.1, rz: 0.62, rTop: 0.5, rBot: 1 },
      { x: 7.4, y: 64, z: 3.8, len: 17, rx: 0.28, rz: -0.54, rTop: 0.5, rBot: 1 },
    ]) {
      const limb = this.mesh(g, this.cylinder(b.rTop, b.rBot, b.len, 7), bark, b.x, b.y, b.z, { cast: true });
      limb.rotation.set(b.rx, 0, b.rz);
    }

    const leafGeo = this.cached("dodec:1:0", () => new THREE.DodecahedronGeometry(1, 0));
    const leafMats = ["#1b4332", "#23533a", "#2d6a4f", "#336636", "#1e4620", "#3d753f"].map((color) =>
      this.material({ color, roughness: 0.86, metalness: 0.01, envMapIntensity: 0.22 }),
    );
    const GOLDEN = 2.399963229728653;
    const COUNT = 76;
    for (let i = 0; i < COUNT; i++) {
      const t = i / (COUNT - 1);
      const y = 45 + t * 47.5 + Math.sin(i * 2.3) * 2.4;
      const bulge = Math.sin(Math.pow(t, 0.74) * Math.PI * 0.94 + 0.12);
      const girth = i % 4 === 0 ? 0.42 : i % 4 === 1 ? 0.72 : i % 4 === 2 ? 0.94 : 1.12;
      const radius = (3.8 + bulge * 20.5) * girth;
      const angle = i * GOLDEN + (i % 5) * 0.14;
      const size = 2.4 + (1 - Math.abs(t - 0.5)) * 1.65 + ((i * 7) % 5) * 0.18;
      const index = t < 0.3 ? (i % 3 === 0 ? 0 : i % 3 === 1 ? 4 : 1) : t > 0.72 ? (i % 3) + 2 : i % 6;
      const leaf = new THREE.Mesh(leafGeo, leafMats[index]);
      leaf.scale.set(size * (1.15 + (i % 4) * 0.1), size * (0.58 + ((i + 1) % 4) * 0.08), size * (0.96 + ((i + 2) % 4) * 0.11));
      leaf.position.set(Math.cos(angle) * radius + Math.sin(i * 3.7) * 1.9, y, Math.sin(angle) * radius + Math.cos(i * 2.9) * 1.9);
      leaf.rotation.set(i * 0.67, i * 1.13, i * 0.41);
      leaf.castShadow = leaf.receiveShadow = true;
      g.add(leaf);
    }
    g.position.set(toX(px), FLOOR_Y, toZ(py));
    parent.add(g);
  }

  /** Curved reception counter: white drum, oak top, brand panel and monitors. */
  reception(parent, px, py) {
    const { m } = this;
    const c = this.light;
    const g = new THREE.Group();
    const arc = (outer, inner, a0, a1) => {
      const shape = new THREE.Shape();
      shape.absarc(0, 0, outer, a0, a1, false);
      shape.absarc(0, 0, inner, a1, a0, true);
      shape.closePath();
      return shape;
    };
    /** An arc-shaped slab hanging downward from y; `bevel` is [thickness, size] or null. */
    const slab = (shape, depth, y, mat, bevel, shadows) => {
      const geo = new THREE.ExtrudeGeometry(
        shape,
        bevel
          ? { depth, bevelEnabled: true, bevelThickness: bevel[0], bevelSize: bevel[1], bevelSegments: 2, curveSegments: 30 }
          : { depth, bevelEnabled: false, curveSegments: 28 },
      );
      geo.rotateX(Math.PI / 2);
      this.owned.add(geo);
      return this.mesh(g, geo, mat, 0, y, 0, shadows);
    };
    const a0 = Math.PI * 0.12;
    const a1 = Math.PI * 0.72;
    const white = this.material({ color: c ? "#f4f2ee" : "#1e2636", roughness: 0.34, metalness: 0.06, envMapIntensity: 0.55 });
    slab(arc(30.2, 20.6, a0, a1), 2.4, 2.4, m.mullion, null, {});
    slab(arc(30.9, 29.2, a0 + 0.02, a1 - 0.02), 1.2, 3.2, this.material({ color: "#fde68a", emissive: "#fbbf24", emissiveIntensity: c ? 1.2 : 1.75, roughness: 0.24 }), null, {});
    slab(arc(31.8, 19.6, a0, a1), 18.6, 21.2, white, [0.45, 0.35], { cast: true, receive: true });
    slab(arc(32.5, 19.2, a0 - 0.01, a1 + 0.01), 2, 23.2, m.deskOak, [0.3, 0.25], { cast: true, receive: true });
    slab(arc(32.1, 27.6, a0 + 0.06, a1 - 0.06), 4, 27.2, white, [0.35, 0.25], { cast: true });

    const facing = Math.PI / 2 - (a0 + a1) / 2;
    const brandSpan = Math.PI * 0.34;
    this.mesh(
      g,
      this.cached("cyl:brand", () => new THREE.CylinderGeometry(32.45, 32.45, 11.4, 24, 1, true, facing - brandSpan / 2, brandSpan)),
      this.textured(tex.logoCard(this.dark), { emissiveIntensity: c ? 0.22 : 0.42, roughness: 0.25, metalness: 0.08, transparent: true }),
      0,
      12.2,
      0,
    );
    const bannerSpan = Math.PI * 0.3;
    this.mesh(
      g,
      this.cached("cyl:banner", () => new THREE.CylinderGeometry(30.3, 30.3, 9.2, 24, 1, true, facing - bannerSpan / 2, bannerSpan)),
      this.textured(tex.receptionBanner(this.dark), {
        emissiveTint: "#7dd3fc",
        emissiveIntensity: c ? 0.78 : 1.15,
        transparent: true,
        opacity: c ? 0.88 : 0.92,
        roughness: 0.1,
        metalness: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      0,
      32.8,
      0,
    );
    for (const offset of [-bannerSpan * 0.44, bannerSpan * 0.44]) {
      const a = facing + offset;
      this.mesh(g, this.cylinder(0.42, 0.52, 2.2, 8), m.steel, Math.sin(a) * 30.3, 28, Math.cos(a) * 30.3);
    }
    const haloMat = new THREE.MeshBasicMaterial({ color: "#38bdf8" });
    this.owned.add(haloMat);
    for (const [i, a] of [Math.PI * 0.28, Math.PI * 0.56].entries()) {
      const set = new THREE.Group();
      this.slab(set, 5.6, 0.7, 4.4, 0, 0.35, 0, m.steel, {});
      this.slab(set, 1.5, 5.6, 1.2, 0, 3, -0.8, m.steel, {});
      this.mesh(set, this.rbox(17.5, 10.4, 1.2, 2, 0.35), m.mullion, 0, 8.6, 0, { cast: true });
      this.mesh(set, this.cached("plane:16.3,9.2", () => new THREE.PlaneGeometry(16.3, 9.2)), m.screen(i === 0 ? "ceo" : "analytics", true), 0, 8.6, 0.65);
      this.mesh(set, this.cached("plane:10.5,1", () => new THREE.PlaneGeometry(10.5, 1)), haloMat, 0, 8.6, -0.65).rotation.y = Math.PI;
      const x = Math.cos(a) * 23.8;
      const z = Math.sin(a) * 23.8;
      set.position.set(x, 23.2, z);
      set.rotation.y = Math.atan2(-x, -z);
      g.add(set);
    }
    this.deskChair(g, 2, 0, 7.5, 0.38);
    g.position.set(toX(px), FLOOR_Y, toZ(py));
    parent.add(g);
  }

  /** Slim free-standing screen beside the reception, turned toward the viewer. */
  totem(parent, px, py) {
    const { m } = this;
    const c = this.light;
    const g = new THREE.Group();
    this.mesh(g, this.rbox(30, 5.2, 13, 3, 0.9), this.material({ color: c ? "#f8fafc" : "#1e2636", roughness: 0.28, metalness: 0.14, envMapIntensity: 1.2 }), 0, 2.6, 0, { cast: true, receive: true });
    this.slab(g, 26, 1, 2.4, 0, 5.4, 0, this.material({ color: "#7dd3fc", emissive: "#0ea5e9", emissiveIntensity: c ? 1.45 : 2 }), {});
    for (const side of [-14.2, 14.2]) this.slab(g, 1.5, 48, 2.2, side, 29.5, 0, m.steel, { cast: true });
    this.slab(g, 30, 1.4, 2.2, 0, 53.5, 0, m.steel, {});
    this.mesh(
      g,
      this.cached("plane:27.2,46.5", () => new THREE.PlaneGeometry(27.2, 46.5)),
      this.textured(tex.totem(this.dark), {
        emissiveTint: "#7dd3fc",
        emissiveIntensity: c ? 0.95 : 1.35,
        transparent: true,
        opacity: c ? 0.84 : 0.9,
        roughness: 0.08,
        metalness: 0.15,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      0,
      29.5,
      0,
    );
    g.position.set(toX(px), FLOOR_Y, toZ(py));
    g.rotation.y = -0.34;
    parent.add(g);
  }

  /** One desk monitor: steel foot and neck, dark bezel, lit screen. */
  monitor(w, h, kind, on) {
    const { m } = this;
    const g = new THREE.Group();
    this.slab(g, Math.min(9.5, w * 0.45), 0.7, 5.2, 0, 0.35, 0.4, m.steel, { receive: true });
    this.slab(g, 1.5, 5.4, 1.1, 0, 2.9, -1, m.steel, { receive: true }).rotation.x = 0.08;
    const y = 5.4 + h * 0.5;
    this.mesh(g, this.rbox(w, h, 1.2, 2, 0.35), m.mullion, 0, y, 0, { cast: true, receive: true });
    const active = m.screen(kind, true);
    const standby = m.screen(kind, false);
    const screen = this.mesh(g, this.cached(`plane:${w - 1.2},${h - 1.2}`, () => new THREE.PlaneGeometry(w - 1.2, h - 1.2)), on ? active : standby, 0, y, 0.64);
    return { group: g, screen, active, standby };
  }

  /**
   * A workstation: oak top on dark legs, monitors, keyboard, mug and lamp.
   * `agent` may be a stand-in for a vacant desk (status "idle", `vacant`).
   */
  workstation(parent, agent, spot) {
    const { m } = this;
    const c = this.light;
    const bay = spot.bay;
    const chief = Boolean(spot.chief);
    const busy = !spot.vacant && agent.status !== "idle" && agent.status !== "offline";
    const seed = hash(agent.id);
    const g = new THREE.Group();

    const base = chief ? 4.8 : FLOOR_Y; // the chief's desk stands on a stage
    const legH = 21;
    const width = chief ? 76 : 52;
    const depth = chief ? 26 : 24;
    const topT = 2.4;
    const topY = base + legH;

    this.mesh(g, this.rbox(width, topT, depth, 3, 0.65), chief ? m.deskWalnut : m.deskOak, 0, topY - topT / 2, 0, { cast: true, receive: true });
    const post = this.box(1.9, legH - topT, 2);
    const railShape = this.box(2, 1.4, depth - 3.4);
    const offset = width / 2 - 3.6;
    for (const side of [-1, 1]) {
      for (const z of [depth / 2 - 2.6, -depth / 2 + 2.6]) {
        this.mesh(g, post, m.mullion, side * offset, base + (legH - topT) / 2, z, { cast: true });
      }
      this.mesh(g, railShape, m.mullion, side * offset, base + 0.7, 0, { cast: true });
    }
    this.slab(g, width - 10, 9.2, 1.1, 0, topY - topT - 4.8, -depth / 2 + 2.4, chief ? m.deskWalnut : m.mullion, { cast: true });
    if (chief) {
      this.slab(g, width - 6, 0.8, 0.8, 0, topY - 1.2, -depth / 2 - 0.1, this.material({ color: "#f59e0b", emissive: "#d97706", emissiveIntensity: 0.7, metalness: 0.75, roughness: 0.25 }), {});
    }
    this.deskChair(g, 0, base, 16, Math.PI);

    const slots = [];
    const mount = (x, z, rot, w, h, kind, on) => {
      const set = this.monitor(w, h, kind, on);
      set.group.position.set(x, topY, z);
      set.group.rotation.y = rot;
      g.add(set.group);
      slots.push({ mesh: set.screen, active: set.active, standby: set.standby });
    };
    if (chief) {
      mount(-22.5, -3.2, 0.28, 19.5, 12, "code", true);
      mount(0, -5.6, 0, 22.5, 12.8, "ceo", true);
      mount(22.5, -3.2, -0.28, 19.5, 12, "analytics", true);
      // The chief's screens never dim.
      for (const slot of slots) slot.standby = slot.active;
    } else if (bay && (bay.id === "engineering" || bay.id === "research")) {
      const left = bay.id === "engineering" ? "code" : "analytics";
      const right = bay.id === "engineering" ? "ops" : "code";
      mount(-10.1, -4.6, 0.16, 19.5, 12, left, busy);
      mount(10.1, -4.6, -0.16, 19.5, 12, right, busy);
    } else {
      mount(0, -4.8, 0, 30.5, 12.2, screenOf(bay?.id), busy);
    }
    if (!spot.vacant && slots.length) this.screens.set(agent.id, { slots });

    this.slab(g, chief ? 28 : 23, 0.25, 9.6, 0, topY + 0.14, 3.6, this.material({ color: c ? "#334155" : "#0f172a", roughness: 0.9 }), { receive: true });
    this.mesh(g, this.rbox(14.5, 0.7, 4.4, 2, 0.2), m.steel, -1.2, topY + 0.55, 3.8, { receive: true });
    this.mesh(g, this.rbox(2.3, 0.85, 3.6, 2, 0.35), m.mullion, 8.8, topY + 0.55, 4, { receive: true });

    // Mug and lamp take turns so neighbouring desks do not look stamped.
    const side = seed % 2 === 0 ? 1 : -1;
    const mugColour = ["#f8fafc", "#dbeafe", "#fef3c7"][seed % 3];
    this.mesh(g, this.cylinder(1.4, 1.25, 3, 12), this.material({ color: mugColour, roughness: 0.28 }), side * width * 0.36, topY + 1.5, 4.2, { receive: true });
    if (chief || seed % 2 === 0) {
      const x = -side * width * 0.38;
      const z = -3.8;
      this.mesh(g, this.cylinder(2.2, 2.5, 0.8, 12), m.mullion, x, topY + 0.4, z, { receive: true });
      this.mesh(g, this.cylinder(0.42, 0.48, 10.5, 8), m.mullion, x, topY + 5.2, z - 0.6, { receive: true }).rotation.x = 0.2;
      this.mesh(
        g,
        this.cached("cone:2.4,2.8,12", () => new THREE.ConeGeometry(2.4, 2.8, 12)),
        this.material({ color: c ? "#1e293b" : "#334155", emissive: "#fde68a", emissiveIntensity: this.dark ? 0.65 : 0.25, roughness: 0.35 }),
        x,
        topY + 10.2,
        z + 0.8,
      ).rotation.x = 0.35;
    }
    g.position.set(toX(spot.x), 0, toZ(spot.y - 19));
    parent.add(g);
  }

  /** The boardroom: walnut drum table, eight chairs, a wall screen and a hologram. */
  boardroom(parent) {
    const { m } = this;
    const c = this.light;
    const table = new THREE.Group();
    this.mesh(table, this.cylinder(50, 50, 2.8, 40), m.deskWalnut, 0, 19.6, 0, { cast: true, receive: true }).scale.set(1.4, 1, 1);
    const rim = this.mesh(table, this.torus(50.1, 0.75, 10, 44), m.steel, 0, 19.6, 0);
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(1.4, 1, 1);
    this.slab(table, 58, 0.4, 6.5, 0, 21.1, 0, this.material({ color: "#0284c7", emissive: "#38bdf8", emissiveIntensity: c ? 0.55 : 0.9, roughness: 0.18, metalness: 0.45 }), {});
    for (const x of [-32, 32]) {
      this.mesh(table, this.cylinder(6.5, 9.2, 18.2, 18), m.steel, x, 9.1, 0, { cast: true, receive: true });
    }
    table.position.set(toX(500), FLOOR_Y, toZ(322));
    parent.add(table);

    for (const [x, y] of [[500, 250], [416, 288], [584, 288], [416, 350], [584, 350], [462, 386], [538, 386], [500, 392]]) {
      this.deskChair(parent, toX(x), FLOOR_Y, toZ(y), Math.atan2(500 - x, 322 - y));
    }

    const wall = new THREE.Group();
    this.mesh(wall, this.rbox(56, 30, 1.8, 2, 0.5), m.mullion, 0, 0, 0, { cast: true });
    this.mesh(wall, this.cached("plane:53,27", () => new THREE.PlaneGeometry(53, 27)), m.screen("ceo", true), 0, 0, 0.96);
    wall.position.set(toX(358), 46, toZ(368));
    wall.rotation.y = Math.PI / 2;
    parent.add(wall);

    const holo = new THREE.Group();
    this.mesh(
      holo,
      this.cached("octa:8.5", () => new THREE.OctahedronGeometry(8.5, 0)),
      this.material({ color: "#0ea5e9", emissive: "#0284c7", emissiveIntensity: 0.9, wireframe: true }),
    );
    const amber = this.mesh(holo, this.torus(13.5, 0.55, 8, 32), this.material({ color: "#f59e0b", emissive: "#f59e0b", emissiveIntensity: 0.78 }));
    amber.rotation.x = Math.PI / 2.6;
    const green = this.mesh(holo, this.torus(11.2, 0.45, 8, 28), this.material({ color: "#10b981", emissive: "#10b981", emissiveIntensity: 0.78 }));
    green.rotation.x = -Math.PI / 3;
    green.rotation.y = Math.PI / 4;
    holo.position.set(toX(500), 36, toZ(322));
    parent.add(holo);
    this.animated.push({
      object: holo,
      /** Spins and rises while any agent is working; drifts slowly otherwise. */
      tick(t, dt, busy) {
        holo.rotation.y += dt * (busy ? 1.85 : 0.48);
        holo.position.y = (busy ? 44 : 36) + Math.sin(t * (busy ? 3.2 : 1.4)) * 2.2;
        holo.scale.setScalar(busy ? 1.12 : 0.78);
      },
    });
  }

  /** Everything that is not a desk: one block per bay, in plan coordinates. */
  bayProps(parent) {
    const { m } = this;
    const c = this.light;
    const bay = (id) => BAYS.find((b) => b.id === id);
    const sign = (b) => {
      const s = b.sign;
      const group = m.backlitSign(s.title, s.sub, b.accent, s.w, s.h);
      group.position.set(toX(s.at[0]), s.at[1], toZ(s.at[2]));
      group.rotation.y = s.rot ?? 0;
      parent.add(group);
    };

    // Atrium.
    this.ficus(parent, 500, 214);
    this.reception(parent, 448, 226);
    this.totem(parent, 562, 224);

    // Command bay: a stage for the chief, an emblem floating above it.
    this.rug(parent, 500, 80, 148, 86);
    const stageH = 4.8 - FLOOR_Y;
    this.mesh(
      parent,
      this.rbox(122, stageH, 68, 3, 0.7),
      this.material({ color: c ? "#f4f2ee" : "#1a202e", roughness: 0.34, metalness: 0.08, envMapIntensity: 0.5 }),
      toX(500),
      FLOOR_Y + stageH / 2,
      toZ(78),
      { cast: true, receive: true },
    );
    this.slab(parent, 123.4, 0.55, 69.4, toX(500), 4.15, toZ(78), this.material({ color: "#d97706", emissive: "#b45309", emissiveIntensity: c ? 0.55 : 0.9, metalness: 0.72, roughness: 0.28 }), {});
    const emblem = new THREE.Group();
    const halo = this.mesh(emblem, this.torus(9.2, 0.85, 10, 32), this.material({ color: "#f59e0b", emissive: "#f59e0b", emissiveIntensity: 0.72, metalness: 0.75, roughness: 0.22 }), 0, -22, 0);
    halo.rotation.x = Math.PI / 2;
    this.mesh(emblem, this.cached("icosa:4.6", () => new THREE.IcosahedronGeometry(4.6, 0)), this.material({ color: "#10b981", emissive: "#10b981", emissiveIntensity: 0.82, metalness: 0.25, roughness: 0.2 }), 0, -22, 0);
    emblem.scale.setScalar(0.62);
    emblem.position.set(toX(564), 74, toZ(44));
    parent.add(emblem);
    this.animated.push({
      object: emblem,
      tick(t, dt) {
        emblem.rotation.y += dt * 0.85;
        emblem.position.y = 74 + Math.sin(t * 2) * 1.4;
      },
    });
    sign(bay("command"));
    this.bookcase(parent, 408, 36, 0, 40, 66, 18);
    this.bookcase(parent, 592, 36, 0, 40, 66, 18);
    this.plant(parent, 370, 44, 52);
    this.plant(parent, 630, 44, 52);
    this.floorLamp(parent, 574, 72);

    // Boardroom.
    this.boardroom(parent);
    this.plant(parent, 372, 406, 46);
    this.plant(parent, 628, 406, 46);

    // Engineering: a rack wall, then a bookshelf corner.
    this.serverRack(parent, 40, 70, 0, "#38bdf8");
    this.serverRack(parent, 40, 114, 0, "#10b981");
    this.serverRack(parent, 40, 158, 0, "#f59e0b");
    sign(bay("engineering"));
    this.bookcase(parent, 290, 38, 0, 44, 66, 18);
    this.plant(parent, 42, 204, 48);
    this.plant(parent, 312, 204, 44);

    // Creative: a lounge corner and a café table.
    sign(bay("creative"));
    this.rug(parent, 728, 66, 86, 56);
    this.sofa(parent, 726, 44, 0, 54, 22, 23);
    this.coffeeTable(parent, 726, 74, 0, 30, 11.5, 18);
    this.floorLamp(parent, 768, 44);
    this.bookcase(parent, 916, 38, 0, 40, 66, 18);
    this.cafeTable(parent, 932, 98);
    this.plant(parent, 958, 46, 50);
    this.plant(parent, 958, 204, 52);

    // Growth: lounge along the left wall.
    sign(bay("growth"));
    this.rug(parent, 52, 344, 46, 98);
    this.sofa(parent, 44, 344, Math.PI / 2, 52, 22, 22);
    this.coffeeTable(parent, 66, 344, Math.PI / 2, 26, 11.5, 15);
    this.loungeChair(parent, 54, 270, 0.35);
    this.plant(parent, 44, 424, 50);
    this.plant(parent, 312, 424, 48);
    this.plant(parent, 312, 260, 42, true);

    // Research: two racks against the right rail.
    this.serverRack(parent, 954, 286, Math.PI, "#a855f7");
    this.serverRack(parent, 954, 332, Math.PI, "#38bdf8");
    this.bookcase(parent, 722, 258, 0, 44, 66, 18);
    sign(bay("research"));
    this.plant(parent, 684, 260, 44);
    this.plant(parent, 958, 424, 52);
    this.plant(parent, 684, 424, 46);

    // Operations: a kitchenette and a break-time lounge.
    sign(bay("operations"));
    this.at(parent, "kitchenFridgeSmall", 44, 478, 22, 32, 18);
    for (const x of [72, 98]) {
      this.at(parent, "kitchenCabinet", x, 478, 25, 24, 20, 0, {
        tint: { wood: c ? "#f1f5f9" : "#273040", woodDark: c ? "#c99f6d" : "#3a2d22", metal: "#94a3b8" },
      });
    }
    this.piece(parent, "kitchenCoffeeMachine", toX(74), FLOOR_Y + 24, toZ(478), 14, 15, 15);
    const cup = this.material({ color: "#ffffff", roughness: 0.25 });
    for (const x of [94, 102]) {
      this.mesh(parent, this.cylinder(1.5, 1.3, 3, 12), cup, toX(x), FLOOR_Y + 25.5, toZ(480), { receive: true });
    }
    this.rug(parent, 218, 498, 124, 48);
    this.sofa(parent, 204, 484, 0, 56, 22, 23);
    this.loungeChair(parent, 268, 496, -0.78);
    this.coffeeTable(parent, 210, 512, 0, 32, 11.5, 18);
    this.bookcase(parent, 474, 496, -Math.PI / 2, 40, 66, 18);
    this.plant(parent, 40, 610, 54);
    this.plant(parent, 470, 610, 48);
    this.plant(parent, 140, 482, 32, true);

    // QA: mirror lounge on the right.
    sign(bay("qa"));
    this.rug(parent, 816, 498, 126, 48);
    this.sofa(parent, 802, 484, 0, 56, 22, 23);
    this.loungeChair(parent, 868, 496, -0.82);
    this.coffeeTable(parent, 808, 512, 0, 32, 11.5, 18);
    this.floorLamp(parent, 746, 482);
    this.bookcase(parent, 526, 508, Math.PI / 2, 40, 66, 18);
    this.plant(parent, 534, 608, 50);
    this.plant(parent, 954, 484, 48);
    this.plant(parent, 954, 608, 54);
  }

  /** Swap a desk's monitors between their lit and standby pictures. */
  setBusy(agentId, busy) {
    const entry = this.screens.get(agentId);
    if (!entry) return;
    for (const slot of entry.slots) {
      const mat = busy ? slot.active : slot.standby;
      if (slot.mesh.material !== mat) slot.mesh.material = mat;
    }
  }

  build() {
    const group = new THREE.Group();
    this.bayProps(group);
    for (const agent of this.agents) this.workstation(group, agent, deskOf(agent));
    for (const spot of VACANT_DESKS) {
      this.workstation(group, { id: `vacant:${spot.bay}:${spot.x}`, status: "idle", vacant: true }, { ...spot, bay: bayOf(spot.bay) });
    }

    // Nothing in here moves except the holograms, so freeze every transform
    // once and let the renderer skip the per-frame matrix updates.
    const moving = new Set(this.animated.map((piece) => piece.object));
    group.updateMatrixWorld(true);
    group.traverse((obj) => {
      for (let node = obj; node; node = node.parent) {
        if (moving.has(node)) return;
      }
      obj.matrixAutoUpdate = false;
    });

    return {
      group,
      setBusy: (id, busy) => this.setBusy(id, busy),
      /** Blink the rack lights and turn the holograms; `busy` = any agent working. */
      tick: (t, dt, busy) => {
        for (let i = 0; i < this.leds.length; i++) {
          this.leds[i].opacity = Math.sin(t * 3.1 + i * 1.45) > -0.2 ? 1 : 0.25;
        }
        for (const piece of this.animated) piece.tick(t, dt, busy);
      },
      dispose: () => {
        for (const resource of this.owned) resource.dispose();
        for (const mat of this.tinted.values()) mat.dispose();
        // Kit geometries belong to the loader and outlive this build.
        group.traverse((obj) => obj.isMesh && obj.geometry && !this.furniture.geometries.has(obj.geometry) && obj.geometry.dispose());
      },
    };
  }
}
