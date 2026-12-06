// The office material library for one theme (`dark` false = daylight, true =
// dark ops). Every texture is procedural (textures.js) and every material is
// shared, so switching theme means building one new set and disposing the old.
import * as THREE from "three";
import * as tex from "./textures.js";

export function createMaterials(dark, anisotropy = 8) {
  const textures = new Set();
  const materials = new Set();
  const std = (params) => track(new THREE.MeshStandardMaterial(params), materials);

  function texture(canvas, { srgb = true, repeat = null, aniso = anisotropy } = {}) {
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) {
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(repeat[0], repeat[1]);
    } else {
      map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
    }
    map.anisotropy = aniso;
    map.needsUpdate = true;
    textures.add(map);
    return map;
  }

  const parquet = tex.parquet(dark);
  const atrium = tex.marble(dark, true);
  const corridor = tex.marble(dark, false);
  const weave = tex.rug(dark);
  const oak = tex.veneer(dark, "oak");
  const walnut = tex.veneer(dark, "walnut");
  const glassMap = texture(tex.glassTint(dark));

  const m = {
    dark,
    parquet: std({
      map: texture(parquet.color, { repeat: [2.5, 2] }),
      bumpMap: texture(parquet.bump, { srgb: false, repeat: [2.5, 2] }),
      bumpScale: dark ? 0.3 : 0.38,
      roughness: dark ? 0.3 : 0.56,
      metalness: dark ? 0.08 : 0.04,
      envMapIntensity: dark ? 1.05 : 0.45,
    }),
    marbleTile: std({
      map: texture(atrium.color, { repeat: [3, 2] }),
      bumpMap: texture(atrium.bump, { srgb: false, repeat: [3, 2] }),
      bumpScale: 0.16,
      roughness: 0.14,
      metalness: dark ? 0.16 : 0.1,
      envMapIntensity: dark ? 1.45 : 1.35,
    }),
    corridorMarble: std({
      map: texture(corridor.color, { repeat: [10, 6.5] }),
      bumpMap: texture(corridor.bump, { srgb: false, repeat: [10, 6.5] }),
      bumpScale: 0.16,
      roughness: 0.15,
      metalness: dark ? 0.15 : 0.1,
      envMapIntensity: dark ? 1.35 : 1.3,
    }),
    rug: std({
      map: texture(weave.color, { repeat: [2, 2] }),
      bumpMap: texture(weave.bump, { srgb: false, repeat: [2, 2] }),
      bumpScale: 0.5,
      roughness: 0.92,
      metalness: 0,
      envMapIntensity: 0.35,
    }),
    plaster: std({
      map: texture(tex.plaster(dark), { repeat: [3, 1.5] }),
      color: "#ffffff",
      roughness: dark ? 0.55 : 0.78,
      metalness: dark ? 0.06 : 0.02,
      envMapIntensity: dark ? 0.55 : 0.48,
    }),
    wallCap: std({
      color: dark ? "#334155" : "#e2e8f0",
      roughness: 0.5,
      metalness: dark ? 0.12 : 0.05,
      envMapIntensity: 0.65,
    }),
    slats: (() => {
      const t = tex.slats(dark);
      return std({
        map: texture(t.color, { repeat: [2, 1] }),
        bumpMap: texture(t.bump, { srgb: false, repeat: [2, 1] }),
        bumpScale: 0.72,
        roughness: 0.42,
        metalness: 0.04,
        envMapIntensity: dark ? 0.85 : 0.75,
      });
    })(),
    mullion: std({
      color: dark ? "#0f172a" : "#2b3648",
      metalness: 0.62,
      roughness: dark ? 0.32 : 0.36,
      envMapIntensity: dark ? 1.1 : 0.85,
    }),
    steel: std({
      map: texture(tex.steel(), { repeat: [2, 2] }),
      color: dark ? "#94a3b8" : "#cbd5e1",
      metalness: 0.85,
      roughness: 0.25,
      envMapIntensity: 1.35,
    }),
    deskOak: std({
      map: texture(oak.color),
      bumpMap: texture(oak.bump, { srgb: false }),
      bumpScale: 0.18,
      roughness: dark ? 0.36 : 0.46,
      metalness: 0.03,
      envMapIntensity: dark ? 0.85 : 0.55,
    }),
    deskWalnut: std({
      map: texture(walnut.color),
      bumpMap: texture(walnut.bump, { srgb: false }),
      bumpScale: 0.18,
      roughness: 0.26,
      metalness: 0.06,
      envMapIntensity: 1.05,
    }),
    plinthTop: std({
      color: dark ? "#141923" : "#ffffff",
      roughness: 0.38,
      metalness: dark ? 0.08 : 0.04,
      envMapIntensity: 0.72,
    }),
    plinthSide: std({
      color: dark ? "#0f172a" : "#cbd5e1",
      roughness: 0.46,
      metalness: dark ? 0.22 : 0.08,
      envMapIntensity: 0.78,
    }),
    dropShadow: texture(tex.dropShadow(dark), { aniso: 4 }),
  };

  // Glass: a tinted sheet with strong reflections; nothing is transmitted.
  const glass = (color, opacity) =>
    track(
      new THREE.MeshPhysicalMaterial({
        color,
        map: glassMap,
        transparent: true,
        opacity,
        roughness: 0.05,
        metalness: 0.08,
        ior: 1.52,
        reflectivity: 0.95,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        envMapIntensity: 2.2,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      materials,
    );
  m.curtainGlass = glass(dark ? "#a5d8ff" : "#dcf2ff", dark ? 0.21 : 0.22);
  m.frontGlass = glass(dark ? "#a5d8ff" : "#dcf2ff", dark ? 0.13 : 0.14);
  m.frosted = track(
    new THREE.MeshPhysicalMaterial({
      color: dark ? "#cbd5e1" : "#f1f8ff",
      map: texture(tex.frost(dark), { repeat: [2, 1] }),
      transparent: true,
      opacity: 0.34,
      roughness: 0.45,
      metalness: 0.02,
      clearcoat: 0.25,
      clearcoatRoughness: 0.38,
      envMapIntensity: 0.95,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    materials,
  );

  // Monitor pictures: the same drawing is used as colour and emission map.
  const screens = new Map();
  m.screen = (kind, on) => {
    const key = `${kind}:${on ? "on" : "idle"}`;
    if (screens.has(key)) return screens.get(key);
    const map = texture(tex.screen(kind, on));
    const mat = std({
      map,
      emissiveMap: map,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: dark ? (on ? 1.45 : 0.95) : on ? 1.35 : 1.05,
      roughness: 0.16,
      metalness: 0.12,
      envMapIntensity: 0.75,
    });
    screens.set(key, mat);
    return mat;
  };

  const glows = new Map();
  const glowOf = (accent) => {
    if (!glows.has(accent)) glows.set(accent, texture(tex.glow(accent), { aniso: 2 }));
    return glows.get(accent);
  };

  /** A lit sign that hangs on a wall and faces +z. */
  m.backlitSign = (title, subtitle, accent, width = 64, height = 22) => {
    const group = new THREE.Group();
    group.name = `BacklitWallSign_${title}`;
    const add = (geometry, material, z, shadows = false) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.z = z;
      mesh.castShadow = shadows;
      mesh.receiveShadow = shadows;
      group.add(mesh);
      return mesh;
    };
    add(
      new THREE.PlaneGeometry(width + 12, height + 9),
      track(
        new THREE.MeshBasicMaterial({
          map: glowOf(accent),
          transparent: true,
          opacity: dark ? 0.72 : 0.58,
          depthWrite: false,
          blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending,
        }),
        materials,
      ),
      0.25,
    );
    add(
      new THREE.BoxGeometry(width * 0.92, height * 0.78, 0.65),
      std({ color: accent, emissive: accent, emissiveIntensity: dark ? 1.55 : 1.15, roughness: 0.25, metalness: 0.1 }),
      0.72,
    );
    add(
      new THREE.BoxGeometry(width, height, 1.1),
      track(
        new THREE.MeshPhysicalMaterial({
          color: dark ? "#0c2142" : "#0f172a",
          transparent: true,
          opacity: 0.94,
          roughness: 0.16,
          metalness: 0.12,
          clearcoat: 1,
          clearcoatRoughness: 0.08,
          envMapIntensity: 1.05,
        }),
        materials,
      ),
      1.85,
      true,
    );
    const face = texture(tex.sign(title, subtitle, accent, dark, width / Math.max(1, height)));
    add(
      new THREE.PlaneGeometry(width - 0.6, height - 0.6),
      std({
        map: face,
        emissiveMap: face,
        emissive: new THREE.Color("#ffffff"),
        emissiveIntensity: dark ? 0.95 : 0.76,
        transparent: true,
        roughness: 0.2,
        metalness: 0.06,
        envMapIntensity: 0.65,
      }),
      2.46,
    );
    for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 2.3, 10), m.mullion);
      pin.rotation.x = Math.PI / 2;
      pin.position.set(sx * width * 0.44, sy * height * 0.35, 1.18);
      group.add(pin);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.35, 10), m.steel);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(sx * width * 0.44, sy * height * 0.35, 2.52);
      group.add(cap);
    }
    return group;
  };

  m.dispose = () => {
    for (const t of textures) t.dispose();
    for (const mat of materials) mat.dispose();
    textures.clear();
    materials.clear();
  };
  return m;
}

function track(resource, set) {
  set.add(resource);
  return resource;
}
