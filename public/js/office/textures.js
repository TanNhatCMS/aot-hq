// Procedural canvas textures for the office: parquet, marble, rugs, plaster,
// glass, monitor screens and the backlit signs. No image files ship with the
// app — everything is painted once at start-up from a fixed seed.
const FONT = '"Inter", "Segoe UI", -apple-system, BlinkMacSystemFont, "Roboto", sans-serif';
const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

/** Small fast seeded generator, so every grain line is identical on each load. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 1831565813) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")];
}

function roundedRect(c, x, y, w, h, r) {
  const k = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + k, y);
  c.lineTo(x + w - k, y);
  c.quadraticCurveTo(x + w, y, x + w, y + k);
  c.lineTo(x + w, y + h - k);
  c.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
  c.lineTo(x + k, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - k);
  c.lineTo(x, y + k);
  c.quadraticCurveTo(x, y, x + k, y);
  c.closePath();
}

function hexToRgb(hex) {
  const h = String(hex).replace("#", "").trim();
  const full = h.length === 3 ? `${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}` : h.padEnd(6, "0").slice(0, 6);
  const n = Number.parseInt(full, 16);
  if (Number.isNaN(n)) return [56, 189, 248];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const rgba = (hex, a) => {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
};

const lighten = (hex, k) => {
  const [r, g, b] = hexToRgb(hex);
  const mix = (v) => Math.min(255, Math.round(v + (255 - v) * k));
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
};

function polyline(c, pts, color, width, cap = "round") {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = cap;
  c.lineJoin = "round";
  c.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
  c.stroke();
}

/* ---------- Floors ---------- */

const PARQUET = {
  light: {
    planks: ["#b98a56", "#a87946", "#c49662", "#b0824f", "#bd8f5b", "#a27341"],
    grainDark: "rgba(74, 44, 18, 0.28)",
    grainLight: "rgba(246, 224, 192, 0.18)",
    seam: "rgba(54, 32, 14, 0.72)",
    bevel: "rgba(255, 240, 218, 0.18)",
  },
  dark: {
    planks: ["#231d19", "#1d1814", "#2a231e", "#201b17", "#2e2620", "#1b1613"],
    grainDark: "rgba(10, 7, 5, 0.45)",
    grainLight: "rgba(140, 108, 78, 0.14)",
    seam: "rgba(6, 5, 4, 0.85)",
    bevel: "rgba(160, 128, 96, 0.12)",
  },
};

/** Oak parquet: eight staggered rows of planks with wavy grain and knots. */
export function parquet(dark) {
  const [color, c] = canvas(512, 512);
  const [bump, b] = canvas(512, 512);
  const pal = PARQUET[dark ? "dark" : "light"];
  const rand = rng(104729);
  const rows = 8;
  const rowH = 512 / rows;
  const cols = 2;
  const plankLen = 512 / cols;

  c.fillStyle = pal.planks[0];
  c.fillRect(0, 0, 512, 512);
  b.fillStyle = "#8a8a8a";
  b.fillRect(0, 0, 512, 512);

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const stagger = (r * 96) % plankLen;
    for (let k = -1; k <= cols; k++) {
      const x = k * plankLen + stagger;
      const slot = ((k % cols) + cols) % cols;
      const idx = (r * 31 + slot * 17 + 7) % pal.planks.length;
      const base = pal.planks[idx];

      c.save();
      c.beginPath();
      c.rect(x, y, plankLen, rowH);
      c.clip();
      const level = 128 + ((idx * 7) % 24) - 12;
      b.save();
      b.beginPath();
      b.rect(x, y, plankLen, rowH);
      b.clip();
      b.fillStyle = `rgb(${level}, ${level}, ${level})`;
      b.fillRect(x, y, plankLen, rowH);

      const tone = c.createLinearGradient(x, y, x + plankLen, y + rowH * 0.35);
      tone.addColorStop(0, base);
      tone.addColorStop(0.55, base);
      tone.addColorStop(1, pal.planks[(idx + 2) % pal.planks.length]);
      c.fillStyle = tone;
      c.fillRect(x, y, plankLen, rowH);

      const phase = rand() * Math.PI * 2;
      const amp = 2.2 + rand() * 3.8;
      for (let j = 0; j < 18; j++) {
        const gy = y + (j / 18) * rowH + (rand() - 0.5) * 3;
        const soft = j % 4 === 0;
        c.strokeStyle = soft ? pal.grainLight : pal.grainDark;
        c.lineWidth = soft ? 1.1 : 0.85 + rand() * 1.15;
        b.strokeStyle = soft ? "rgba(192, 192, 192, 0.25)" : "rgba(72, 72, 72, 0.28)";
        b.lineWidth = c.lineWidth;
        c.beginPath();
        b.beginPath();
        for (let s = 0; s <= 16; s++) {
          const t = s / 16;
          const gx = x + t * plankLen;
          const wobble =
            Math.sin(t * Math.PI * 2 + phase + j * 0.42) * amp * 0.6 +
            Math.cos(t * Math.PI * 4 + j * 0.7) * 0.9;
          if (s === 0) {
            c.moveTo(gx, gy + wobble);
            b.moveTo(gx, gy + wobble);
          } else {
            c.lineTo(gx, gy + wobble);
            b.lineTo(gx, gy + wobble);
          }
        }
        c.stroke();
        b.stroke();
      }
      if (rand() > 0.52) {
        const kx = x + 42 + rand() * (plankLen - 84);
        const ky = y + 16 + rand() * (rowH - 32);
        c.strokeStyle = pal.grainDark;
        c.lineWidth = 0.9;
        for (let ring = 1; ring <= 4; ring++) {
          c.beginPath();
          c.ellipse(kx, ky, ring * 9, ring * 2.4, 0, 0, Math.PI * 2);
          c.stroke();
        }
      }
      c.fillStyle = pal.bevel;
      c.fillRect(x + 2, y + 1.5, plankLen - 4, 1.5);
      b.fillStyle = "#b8b8b8";
      b.fillRect(x + 2, y + 2, plankLen - 4, 1.5);
      c.fillStyle = pal.seam;
      c.fillRect(x, y, 2.2, rowH);
      c.fillRect(x, y, plankLen, 2);
      b.fillStyle = "#161616";
      b.fillRect(x, y, 2.8, rowH);
      b.fillRect(x, y, plankLen, 2.6);
      c.restore();
      b.restore();
    }
  }
  return { color, bump };
}

/** Polished marble: a 2 × 2 sheet of tiles with soft blotches and veins. */
export function marble(dark, atrium) {
  const [color, c] = canvas(512, 512);
  const [bump, b] = canvas(512, 512);
  const rand = rng(atrium ? 55109 : 88231);
  const tiles = dark
    ? ["#12161f", "#151a24", "#10141c", "#171c27"]
    : atrium
      ? ["#f7f4ee", "#f5f1ea", "#faf8f3", "#f3efe7"]
      : ["#f4f2ed", "#f1eee9", "#f6f4ef", "#efece6"];
  const veinWide = dark ? "rgba(217, 184, 128, 0.14)" : "rgba(222, 216, 204, 0.62)";
  const veinMid = dark ? "rgba(148, 163, 184, 0.24)" : "rgba(202, 194, 180, 0.46)";
  const veinThin = dark ? "rgba(203, 213, 225, 0.16)" : "rgba(168, 160, 148, 0.24)";
  const grout = dark ? "rgba(5, 7, 12, 0.92)" : "rgba(196, 189, 178, 0.62)";
  const half = 256;

  b.fillStyle = "#d4d4d4";
  b.fillRect(0, 0, 512, 512);

  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 2; col++) {
      const x0 = col * half;
      const y0 = row * half;
      c.save();
      c.beginPath();
      c.rect(x0, y0, half, half);
      c.clip();
      c.fillStyle = tiles[row * 2 + col];
      c.fillRect(x0, y0, half, half);
      for (let k = 0; k < 5; k++) {
        const bx = x0 + rand() * half;
        const by = y0 + rand() * half;
        const radius = 44 + rand() * 76;
        const g = c.createRadialGradient(bx, by, 4, bx, by, radius);
        g.addColorStop(0, dark ? "rgba(38, 48, 68, 0.22)" : "rgba(222, 216, 204, 0.28)");
        g.addColorStop(1, "rgba(0, 0, 0, 0)");
        c.fillStyle = g;
        c.fillRect(x0, y0, half, half);
      }
      for (let k = 0; k < 5; k++) {
        let x = x0 - 20 + rand() * half * 0.45;
        let y = y0 + rand() * half;
        const drift = (rand() - 0.35) * 0.85;
        const pts = [[x, y]];
        for (let s = 1; s <= 12; s++) {
          x += (half + 40) / 12;
          y += drift * 20 + (rand() - 0.5) * 26;
          pts.push([x, y]);
        }
        polyline(c, pts, veinWide, 6 + rand() * 7);
        polyline(c, pts, veinMid, 1.8 + rand() * 2.2);
        polyline(c, pts, veinThin, 0.85);
        b.save();
        b.beginPath();
        b.rect(x0, y0, half, half);
        b.clip();
        polyline(b, pts, "rgba(182, 182, 182, 0.35)", 1.2, "butt");
        b.restore();
        if (rand() > 0.35) {
          const [bx, by] = pts[4 + Math.floor(rand() * 4)];
          c.strokeStyle = veinThin;
          c.lineWidth = 0.9;
          c.beginPath();
          c.moveTo(bx, by);
          c.quadraticCurveTo(bx + 35, by + (rand() - 0.5) * 44, bx + 75, by + (rand() - 0.5) * 56);
          c.stroke();
        }
      }
      c.strokeStyle = dark ? "rgba(255, 255, 255, 0.05)" : "rgba(255, 255, 255, 0.65)";
      c.lineWidth = 1.5;
      c.strokeRect(x0 + 2, y0 + 2, half - 4, half - 4);
      c.restore();
    }
  }
  c.fillStyle = grout;
  c.fillRect(0, 0, 512, 2.2);
  c.fillRect(0, half - 1.1, 512, 2.2);
  c.fillRect(0, 0, 2.2, 512);
  c.fillRect(half - 1.1, 0, 2.2, 512);
  b.fillStyle = "#222222";
  b.fillRect(0, 0, 512, 3);
  b.fillRect(0, half - 1.5, 512, 3);
  b.fillRect(0, 0, 3, 512);
  b.fillRect(half - 1.5, 0, 3, 512);
  return { color, bump };
}

/* ---------- Fabrics, walls, metal, glass ---------- */

export function rug(dark) {
  const [color, c] = canvas(512, 512);
  const [bump, b] = canvas(512, 512);
  const rand = rng(99173);
  const pal = dark
    ? { base: "#1e293b", warp: "#273549", weft: "#334155", fleck: "rgba(148,163,184,0.16)" }
    : { base: "#475569", warp: "#64748b", weft: "#3b4759", fleck: "rgba(226,232,240,0.18)" };
  c.fillStyle = pal.base;
  c.fillRect(0, 0, 512, 512);
  b.fillStyle = "#525252";
  b.fillRect(0, 0, 512, 512);
  const cell = 8;
  for (let y = 0; y < 512; y += cell) {
    for (let x = 0; x < 512; x += cell) {
      const even = (x / cell + y / cell) % 2 === 0;
      const jitter = (rand() - 0.5) * 0.14;
      if (even) {
        c.globalAlpha = 0.72 + jitter;
        c.fillStyle = pal.warp;
        c.fillRect(x, y + 1, cell, cell - 2);
        c.globalAlpha = 0.45;
        c.fillStyle = pal.fleck;
        c.fillRect(x, y + 2, cell, 1.5);
        b.fillStyle = "#c8c8c8";
        b.fillRect(x, y + 1, cell, cell - 2);
      } else {
        c.globalAlpha = 0.78 + jitter;
        c.fillStyle = pal.weft;
        c.fillRect(x + 1, y, cell - 2, cell);
        c.globalAlpha = 0.32;
        c.fillStyle = pal.fleck;
        c.fillRect(x + 2, y, 1.5, cell);
        b.fillStyle = "#a4a4a4";
        b.fillRect(x + 1, y, cell - 2, cell);
      }
    }
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 1800; i++) {
    const x = Math.floor(rand() * 512);
    const y = Math.floor(rand() * 512);
    c.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.14)";
    c.fillRect(x, y, 2, 2);
  }
  return { color, bump };
}

/** Acoustic wall: 21 vertical oak slats separated by dark gaps. */
export function slats(dark) {
  const [color, c] = canvas(512, 512);
  const [bump, b] = canvas(512, 512);
  const rand = rng(41117);
  const count = 21;
  const size = 512 / count;
  const gap = size * 0.28;
  const slat = size - gap;
  const tones = dark ? ["#3c2b1f", "#473325", "#332419"] : ["#8c6240", "#7c5536", "#9a6f4b", "#855c3b"];
  c.fillStyle = dark ? "#090a0d" : "#1c1714";
  c.fillRect(0, 0, 512, 512);
  b.fillStyle = "#101010";
  b.fillRect(0, 0, 512, 512);
  for (let i = 0; i < count; i++) {
    const x = i * size + gap * 0.5;
    const base = tones[i % tones.length];
    c.fillStyle = base;
    c.fillRect(x, 0, slat, 512);
    const tone = c.createLinearGradient(x, 0, x + slat, 0);
    tone.addColorStop(0, "rgba(255,235,210,0.22)");
    tone.addColorStop(0.14, base);
    tone.addColorStop(0.84, base);
    tone.addColorStop(1, "rgba(20,12,6,0.42)");
    c.fillStyle = tone;
    c.fillRect(x, 0, slat, 512);
    for (let k = 0; k < 5; k++) {
      const gx = x + 2 + rand() * Math.max(1, slat - 4);
      c.strokeStyle = k % 2 === 0 ? "rgba(38,20,10,0.24)" : "rgba(255,232,204,0.12)";
      c.lineWidth = 0.8 + rand() * 0.9;
      c.beginPath();
      c.moveTo(gx, 0);
      c.bezierCurveTo(gx + (rand() - 0.5) * 3, 512 * 0.33, gx + (rand() - 0.5) * 3, 512 * 0.66, gx, 512);
      c.stroke();
    }
    const shade = b.createLinearGradient(x, 0, x + slat, 0);
    shade.addColorStop(0, "#707070");
    shade.addColorStop(0.15, "#e6e6e6");
    shade.addColorStop(0.85, "#dedede");
    shade.addColorStop(1, "#666666");
    b.fillStyle = shade;
    b.fillRect(x, 0, slat, 512);
  }
  return { color, bump };
}

/** Fine-grained veneer for desk tops: light oak or dark walnut. */
export function veneer(dark, kind) {
  const [color, c] = canvas(512, 512);
  const [bump, b] = canvas(512, 512);
  const rand = rng(kind === "oak" ? 73301 : 79943);
  let [a, z, darkLine, lightLine] = ["#cfa26e", "#c0915c", "rgba(92, 58, 24, 0.24)", "rgba(255, 240, 216, 0.20)"];
  if (dark) {
    [a, z, darkLine, lightLine] =
      kind === "oak"
        ? ["#342a23", "#28201b", "rgba(10, 7, 5, 0.36)", "rgba(152, 118, 86, 0.15)"]
        : ["#2a1e16", "#1f150f", "rgba(8, 5, 3, 0.48)", "rgba(168, 122, 82, 0.18)"];
  } else if (kind === "walnut") {
    [a, z, darkLine, lightLine] = ["#63422b", "#513420", "rgba(32, 18, 9, 0.34)", "rgba(196, 146, 102, 0.18)"];
  }
  const tone = c.createLinearGradient(0, 0, 512, 512 * 0.4);
  tone.addColorStop(0, a);
  tone.addColorStop(0.5, z);
  tone.addColorStop(1, a);
  c.fillStyle = tone;
  c.fillRect(0, 0, 512, 512);
  b.fillStyle = "#888888";
  b.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 72; i++) {
    const y = (i / 72) * 512;
    const amp = 2.5 + rand() * 5.5;
    const phase = rand() * Math.PI * 2;
    const soft = i % 5 === 0;
    c.strokeStyle = soft ? lightLine : darkLine;
    c.lineWidth = soft ? 1.1 : 0.7 + rand() * 1.4;
    b.strokeStyle = soft ? "rgba(176,176,176,0.28)" : "rgba(76,76,76,0.28)";
    b.lineWidth = c.lineWidth;
    c.beginPath();
    b.beginPath();
    for (let s = 0; s <= 24; s++) {
      const t = s / 24;
      const x = t * 512;
      const yy = y + Math.sin(t * Math.PI * 2 + phase) * amp;
      if (s === 0) {
        c.moveTo(x, yy);
        b.moveTo(x, yy);
      } else {
        c.lineTo(x, yy);
        b.lineTo(x, yy);
      }
    }
    c.stroke();
    b.stroke();
  }
  return { color, bump };
}

export function plaster(dark) {
  const [cv, c] = canvas(256, 256);
  const rand = rng(20261);
  c.fillStyle = dark ? "#1e2636" : "#f8fafc";
  c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const s = 1 + rand() * 2.5;
    c.fillStyle = i % 2 === 0 ? (dark ? "rgba(255,255,255,0.025)" : "rgba(15,23,42,0.018)") : "rgba(255,255,255,0.035)";
    c.fillRect(x, y, s, s);
  }
  return cv;
}

export function steel() {
  const [cv, c] = canvas(256, 256);
  const rand = rng(31415);
  c.fillStyle = "#cbd5e1";
  c.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const e = 192 + Math.floor((rand() - 0.5) * 28);
    c.fillStyle = `rgb(${e}, ${e + 4}, ${e + 10})`;
    c.fillRect(0, y, 256, 1);
  }
  return cv;
}

/** Faint diagonal reflections drawn over the glass tint colour. */
export function glassTint(dark) {
  const [cv, c] = canvas(512, 512);
  c.fillStyle = dark ? "#b9dcf8" : "#e2f3ff";
  c.fillRect(0, 0, 512, 512);
  const g = c.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, "rgba(255, 255, 255, 0.58)");
  g.addColorStop(0.32, "rgba(230, 246, 255, 0.16)");
  g.addColorStop(0.75, "rgba(204, 234, 255, 0.08)");
  g.addColorStop(1, "rgba(255, 255, 255, 0.30)");
  c.fillStyle = g;
  c.fillRect(0, 0, 512, 512);
  c.save();
  c.translate(256, 256);
  c.rotate(-0.62);
  for (const [x, w, a] of [[-240, 62, 0.42], [-158, 20, 0.28], [-16, 96, 0.5], [102, 26, 0.34], [205, 54, 0.38]]) {
    const streak = c.createLinearGradient(x, 0, x + w, 0);
    streak.addColorStop(0, "rgba(255, 255, 255, 0)");
    streak.addColorStop(0.5, `rgba(255, 255, 255, ${a})`);
    streak.addColorStop(1, "rgba(255, 255, 255, 0)");
    c.fillStyle = streak;
    c.fillRect(x, -512, w, 1024);
  }
  c.restore();
  c.strokeStyle = "rgba(255, 255, 255, 0.55)";
  c.lineWidth = 4;
  c.strokeRect(2, 2, 508, 508);
  return cv;
}

export function frost(dark) {
  const [cv, c] = canvas(256, 256);
  const rand = rng(61803);
  c.fillStyle = dark ? "#94a3b8" : "#eef6fc";
  c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    c.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.22)" : "rgba(148,163,184,0.12)";
    c.fillRect(rand() * 256, rand() * 256, 2, 2);
  }
  c.fillStyle = "rgba(255, 255, 255, 0.45)";
  c.fillRect(0, 6, 256, 2);
  c.fillRect(0, 248, 256, 2);
  return cv;
}

/** Soft rounded shadow the whole model throws onto the page. */
export function dropShadow(dark) {
  const [cv, c] = canvas(256, 256);
  const [r, g, b] = dark ? [2, 6, 20] : [18, 34, 66];
  const strength = dark ? 0.68 : 0.44;
  const halfW = 0.64;
  const halfH = 0.62;
  const radius = 0.12;
  const falloff = 0.21;
  const img = c.createImageData(256, 256);
  const data = img.data;
  for (let y = 0; y < 256; y++) {
    const v = ((y + 0.5) / 256) * 2 - 1;
    for (let x = 0; x < 256; x++) {
      const u = ((x + 0.5) / 256) * 2 - 1;
      const sx = Math.abs(u) - halfW + radius;
      const sy = Math.abs(v) - halfH + radius;
      const outside = Math.hypot(Math.max(sx, 0), Math.max(sy, 0));
      const inside = Math.min(Math.max(sx, sy), 0);
      const sdf = outside + inside - radius;
      let a;
      if (sdf <= 0) {
        const e = Math.min(1, Math.hypot(u * 0.7, v * 0.7));
        a = strength * (0.98 - e * 0.12);
      } else {
        a = strength * 0.88 * Math.exp(-((sdf / falloff) ** 2));
      }
      const edge = Math.max(Math.abs(u), Math.abs(v));
      if (edge > 0.86) {
        const f = Math.max(0, 1 - (edge - 0.86) / 0.13);
        a *= f * f;
      }
      if (edge >= 0.99) a = 0;
      const j = (y * 256 + x) * 4;
      data[j] = r;
      data[j + 1] = g;
      data[j + 2] = b;
      data[j + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255);
    }
  }
  c.putImageData(img, 0, 0);
  return cv;
}

/** Radial glow in an accent colour, spread behind the backlit signs. */
export function glow(accent) {
  const [cv, c] = canvas(128, 128);
  const [r, g, b] = hexToRgb(accent);
  const grad = c.createRadialGradient(64, 64, 128 * 0.08, 64, 64, 128 * 0.49);
  grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.85)`);
  grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.34)`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  c.fillStyle = grad;
  c.fillRect(0, 0, 128, 128);
  return cv;
}

/* ---------- Monitor screens ---------- */

/** What a desk monitor shows: an IDE, dashboards or a design canvas. */
export function screen(kind, on) {
  const [cv, c] = canvas(256, 128);
  const stops = {
    analytics: ["#0b1d3a", "#0f3568"],
    ceo: ["#0b1d3a", "#133262"],
    design: ["#0b1d3a", "#153668"],
    ops: ["#081c36", "#0c335c"],
  }[kind] ?? ["#0b1d3a", "#0d2b54"];
  const bg = c.createLinearGradient(0, 0, 256, 128);
  bg.addColorStop(0, stops[0]);
  bg.addColorStop(1, stops[1]);
  c.fillStyle = bg;
  c.fillRect(0, 0, 256, 128);

  // Window chrome.
  c.fillStyle = "rgba(14, 165, 233, 0.34)";
  c.fillRect(0, 0, 256, 15);
  c.fillStyle = "#38bdf8";
  c.fillRect(0, 14, 256, 1.5);
  ["#f43f5e", "#fbbf24", "#34d399"].forEach((col, i) => {
    c.fillStyle = col;
    c.beginPath();
    c.arc(10 + i * 8, 7.5, 2.5, 0, Math.PI * 2);
    c.fill();
  });
  c.fillStyle = "#7dd3fc";
  c.fillRect(36, 5.5, 64, 4);

  if (kind === "code") drawCode(c);
  else if (kind === "analytics") drawAnalytics(c);
  else if (kind === "ceo") drawExecutive(c);
  else if (kind === "ops") drawOps(c);
  else drawDesign(c);

  const sheen = c.createLinearGradient(0, 0, 256 * 0.7, 128);
  sheen.addColorStop(0, "rgba(255, 255, 255, 0.18)");
  sheen.addColorStop(0.45, "rgba(255, 255, 255, 0.03)");
  sheen.addColorStop(1, "rgba(0, 0, 0, 0)");
  c.fillStyle = sheen;
  c.fillRect(0, 0, 256, 128);
  // A standby screen is the same picture, dimmed.
  if (!on) {
    c.fillStyle = "rgba(8, 18, 36, 0.16)";
    c.fillRect(0, 0, 256, 128);
  }
  return cv;
}

function drawCode(c) {
  c.fillStyle = "rgba(14, 165, 233, 0.20)";
  c.fillRect(0, 16, 44, 101);
  c.fillStyle = "rgba(56, 189, 248, 0.42)";
  c.fillRect(0, 32, 44, 11);
  for (let d = 0; d < 6; d++) {
    c.fillStyle = d === 1 ? "#ffffff" : "#60a5fa";
    c.fillRect(6, 23 + d * 13, 24 + ((d * 7) % 10), 4.5);
  }
  [
    { indent: 0, segs: [[26, "#38bdf8"], [42, "#60a5fa"], [32, "#e0f2fe"]] },
    { indent: 8, segs: [[22, "#0ea5e9"], [48, "#38bdf8"], [28, "#34d399"]] },
    { indent: 14, segs: [[34, "#7dd3fc"], [42, "#60a5fa"], [26, "#fbbf24"]] },
    { indent: 14, segs: [[28, "#34d399"], [58, "#38bdf8"]] },
    { indent: 8, segs: [[24, "#a78bfa"], [46, "#0ea5e9"], [34, "#e0f2fe"]] },
    { indent: 14, segs: [[52, "#38bdf8"], [34, "#7dd3fc"]] },
    { indent: 0, segs: [[36, "#60a5fa"], [24, "#38bdf8"]] },
  ].forEach((line, g) => {
    let x = 52 + line.indent;
    const y = 22 + g * 11;
    for (const [len, col] of line.segs) {
      c.fillStyle = col;
      c.fillRect(x, y, len, 5.2);
      x += len + 5;
    }
  });
  c.fillStyle = "rgba(14, 165, 233, 0.28)";
  c.fillRect(212, 18, 38, 92);
  for (let d = 0; d < 10; d++) {
    c.fillStyle = d % 2 === 0 ? "#38bdf8" : "#60a5fa";
    c.fillRect(217, 23 + d * 8, 16 + ((d * 7) % 14), 3.5);
  }
  c.fillStyle = "#0ea5e9";
  c.fillRect(0, 117, 256, 11);
  c.fillStyle = "#ffffff";
  c.fillRect(8, 120.5, 52, 4);
  c.fillStyle = "#e0f2fe";
  c.fillRect(206, 120.5, 40, 4);
}

function drawAnalytics(c) {
  const cols = ["#38bdf8", "#0ea5e9", "#60a5fa"];
  for (let b = 0; b < 3; b++) {
    const x = 8 + b * 57;
    roundedRect(c, x, 20, 52, 25, 4);
    c.fillStyle = "rgba(14, 165, 233, 0.32)";
    c.fill();
    c.strokeStyle = "#38bdf8";
    c.lineWidth = 1.2;
    c.stroke();
    c.fillStyle = cols[b];
    c.fillRect(x + 6, 25, 26, 5.5);
    c.fillStyle = "#ffffff";
    c.fillRect(x + 6, 34, 38, 6);
  }
  const pts = [[12, 108], [42, 92], [72, 97], [102, 72], [132, 76], [164, 52]];
  const area = c.createLinearGradient(0, 48, 0, 118);
  area.addColorStop(0, "rgba(56, 189, 248, 0.85)");
  area.addColorStop(0.6, "rgba(14, 165, 233, 0.42)");
  area.addColorStop(1, "rgba(14, 165, 233, 0.08)");
  c.beginPath();
  c.moveTo(pts[0][0], 118);
  pts.forEach(([x, y]) => c.lineTo(x, y));
  c.lineTo(pts[pts.length - 1][0], 118);
  c.closePath();
  c.fillStyle = area;
  c.fill();
  polyline(c, pts, "#7dd3fc", 4, "butt");
  pts.forEach(([x, y]) => {
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.arc(x, y, 3.8, 0, Math.PI * 2);
    c.fill();
  });
  roundedRect(c, 178, 20, 70, 98, 5);
  c.fillStyle = "rgba(14, 165, 233, 0.24)";
  c.fill();
  [
    [54, "#38bdf8"], [46, "#60a5fa"], [58, "#0ea5e9"], [44, "#34d399"], [52, "#7dd3fc"],
  ].forEach(([w, col], p) => {
    const y = 29 + p * 17;
    c.fillStyle = "rgba(186, 230, 253, 0.22)";
    c.fillRect(184, y, 58, 8.5);
    c.fillStyle = col;
    c.fillRect(184, y, w, 8.5);
  });
}

function drawExecutive(c) {
  c.fillStyle = "rgba(14, 165, 233, 0.34)";
  c.fillRect(0, 16, 256, 15);
  c.fillStyle = "#fbbf24";
  c.fillRect(10, 21, 74, 5.5);
  c.fillStyle = "#38bdf8";
  c.fillRect(198, 21, 46, 5.5);
  const halo = c.createRadialGradient(64, 78, 4, 64, 78, 40);
  halo.addColorStop(0, "rgba(254, 240, 138, 0.96)");
  halo.addColorStop(0.42, "rgba(56, 189, 248, 0.78)");
  halo.addColorStop(1, "rgba(14, 165, 233, 0.06)");
  c.fillStyle = halo;
  c.beginPath();
  c.arc(64, 78, 40, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#fbbf24";
  c.lineWidth = 2.6;
  c.beginPath();
  c.arc(64, 78, 24, 0, Math.PI * 2);
  c.stroke();
  c.strokeStyle = "#38bdf8";
  c.lineWidth = 2.4;
  c.beginPath();
  c.arc(64, 78, 34, -0.8, 4.1);
  c.stroke();
  ["#38bdf8", "#0ea5e9", "#fbbf24", "#60a5fa", "#34d399", "#7dd3fc"].forEach((col, p) => {
    const y = 37 + p * 14.5;
    c.fillStyle = "rgba(186, 230, 253, 0.22)";
    c.fillRect(118, y, 126, 9);
    c.fillStyle = col;
    c.fillRect(118, y, 82 + ((p * 19) % 42), 9);
  });
}

function drawOps(c) {
  ["#38bdf8", "#34d399", "#0ea5e9", "#60a5fa"].forEach((col, g) => {
    const x = 8 + g * 61;
    roundedRect(c, x, 20, 55, 31, 4);
    c.fillStyle = "rgba(14, 165, 233, 0.28)";
    c.fill();
    c.fillStyle = col;
    c.beginPath();
    c.arc(x + 12, 35.5, 5.5, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#ffffff";
    c.fillRect(x + 22, 28.5, 26, 5);
    c.fillStyle = col;
    c.fillRect(x + 22, 37.5, 20, 5);
  });
  for (let d = 0; d < 12; d++) {
    const h = 20 + ((d * 13 + 7) % 42);
    c.fillStyle = d % 3 === 0 ? "#60a5fa" : "#38bdf8";
    c.fillRect(10 + d * 9.5, 118 - h, 6.8, h);
  }
  roundedRect(c, 130, 58, 118, 60, 4);
  c.fillStyle = "rgba(14, 165, 233, 0.22)";
  c.fill();
  for (let d = 0; d < 6; d++) {
    c.fillStyle = d % 2 === 0 ? "#38bdf8" : "#34d399";
    c.fillRect(136, 65 + d * 8.5, 20, 4.5);
    c.fillStyle = "#e0f2fe";
    c.fillRect(160, 65 + d * 8.5, 54 + ((d * 11) % 28), 4.5);
  }
}

function drawDesign(c) {
  c.fillStyle = "rgba(14, 165, 233, 0.26)";
  c.fillRect(0, 16, 38, 112);
  c.fillRect(212, 16, 44, 112);
  roundedRect(c, 46, 22, 156, 96, 6);
  c.fillStyle = "#e0f2fe";
  c.fill();
  const hero = c.createLinearGradient(54, 29, 194, 72);
  hero.addColorStop(0, "#0284c7");
  hero.addColorStop(0.5, "#38bdf8");
  hero.addColorStop(1, "#60a5fa");
  roundedRect(c, 54, 29, 140, 42, 4);
  c.fillStyle = hero;
  c.fill();
  roundedRect(c, 54, 78, 66, 32, 4);
  c.fillStyle = "#7dd3fc";
  c.fill();
  roundedRect(c, 128, 78, 66, 32, 4);
  c.fillStyle = "#93c5fd";
  c.fill();
  ["#0ea5e9", "#38bdf8", "#60a5fa", "#818cf8", "#34d399"].forEach((col, h) => {
    roundedRect(c, 221, 24 + h * 18, 26, 13, 3);
    c.fillStyle = col;
    c.fill();
  });
}

/* ---------- Branding ---------- */

/** The AoT mark: a red tile with the initials, centred inside a box. */
function drawLogo(c, cx, cy, maxW, maxH) {
  const tile = Math.min(maxH, maxW * 0.42);
  const unit = tile / 2;
  const w = unit * 4.6;
  roundedRect(c, cx - w / 2, cy - tile / 2, w, tile, tile * 0.24);
  c.fillStyle = "#dc2626";
  c.fill();
  c.fillStyle = "#ffffff";
  c.font = `800 ${tile * 0.56}px ${FONT}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("AoT", cx, cy + tile * 0.04);
  c.fillStyle = "#0f172a";
  c.font = `600 ${tile * 0.3}px ${FONT}`;
  c.fillText("Agent of Things", cx, cy + tile * 0.86);
}

/** Free-standing welcome totem beside the reception desk (256 × 384). */
export function totem(dark) {
  const [cv, c] = canvas(256, 384);
  const bg = c.createLinearGradient(0, 0, 256, 384);
  const stops = dark
    ? ["rgba(2, 132, 199, 0.62)", "rgba(14, 165, 233, 0.38)", "rgba(16, 185, 129, 0.46)"]
    : ["rgba(3, 105, 161, 0.68)", "rgba(14, 165, 233, 0.46)", "rgba(5, 150, 105, 0.52)"];
  stops.forEach((s, i) => bg.addColorStop(i / 2, s));
  c.fillStyle = bg;
  c.fillRect(0, 0, 256, 384);
  c.strokeStyle = "rgba(186, 230, 253, 0.22)";
  c.lineWidth = 1;
  for (let y = 20; y < 384; y += 20) {
    c.beginPath();
    c.moveTo(12, y);
    c.lineTo(244, y);
    c.stroke();
  }
  c.strokeStyle = "rgba(125, 211, 252, 0.85)";
  c.lineWidth = 3;
  c.strokeRect(8, 8, 240, 368);

  roundedRect(c, 20, 22, 216, 90, 14);
  c.fillStyle = dark ? "rgba(248, 250, 252, 0.92)" : "rgba(255, 255, 255, 0.94)";
  c.fill();
  c.strokeStyle = "rgba(125, 211, 252, 0.9)";
  c.lineWidth = 2;
  c.stroke();
  drawLogo(c, 128, 67, 192, 70);

  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  c.fillStyle = "#ffffff";
  c.font = `800 16px ${FONT}`;
  c.fillText("AUTONOMOUS AI HQ", 128, 138);
  c.fillStyle = "#6ee7b7";
  c.font = `700 13px ${FONT}`;
  c.fillText("ONE GOAL · A WHOLE WORKFORCE", 128, 160);

  const pts = [[26, 252], [62, 236], [98, 244], [134, 214], [172, 222], [208, 194], [232, 186]];
  polyline(c, pts, "#38bdf8", 3, "butt");
  pts.forEach(([x, y]) => {
    c.fillStyle = "#e0f2fe";
    c.beginPath();
    c.arc(x, y, 3.5, 0, Math.PI * 2);
    c.fill();
  });
  const cols = ["#38bdf8", "#10b981", "#fbbf24", "#38bdf8", "#a855f7", "#34d399"];
  const values = [0.88, 0.94, 0.82, 0.91, 0.96, 0.89];
  values.forEach((v, i) => {
    const x = 28 + i * 35;
    const h = Math.round(v * 58);
    c.fillStyle = "rgba(186, 230, 253, 0.16)";
    c.fillRect(x, 286, 22, 60);
    c.fillStyle = cols[i];
    c.fillRect(x, 346 - h, 22, h);
  });
  c.fillStyle = "rgba(224, 242, 254, 0.9)";
  c.font = `600 11px ${MONO}`;
  c.fillText("7 DEPARTMENTS · ONLINE", 128, 366);
  return cv;
}

/** Wide white card with the logo, wrapped around the reception counter. */
export function logoCard(dark) {
  const [cv, c] = canvas(512, 176);
  roundedRect(c, 10, 10, 492, 156, 18);
  c.fillStyle = dark ? "rgba(248, 250, 252, 0.95)" : "rgba(255, 255, 255, 0.96)";
  c.fill();
  c.strokeStyle = dark ? "#38bdf8" : "#d97706";
  c.lineWidth = 4;
  c.stroke();
  roundedRect(c, 18, 18, 476, 140, 12);
  c.strokeStyle = dark ? "rgba(14, 165, 233, 0.4)" : "rgba(245, 158, 11, 0.35)";
  c.lineWidth = 1.5;
  c.stroke();
  drawLogo(c, 256, 88, 436, 130);
  return cv;
}

/** Curved banner above the reception: logo tile beside a few headline lines. */
export function receptionBanner(dark) {
  const [cv, c] = canvas(512, 160);
  roundedRect(c, 6, 6, 500, 148, 14);
  const bg = c.createLinearGradient(0, 0, 512, 160);
  const stops = dark
    ? ["rgba(3, 105, 161, 0.76)", "rgba(14, 165, 233, 0.52)", "rgba(16, 185, 129, 0.62)"]
    : ["rgba(2, 132, 199, 0.72)", "rgba(14, 165, 233, 0.56)", "rgba(5, 150, 105, 0.64)"];
  stops.forEach((s, i) => bg.addColorStop(i / 2, s));
  c.fillStyle = bg;
  c.fill();
  c.strokeStyle = "rgba(125, 211, 252, 0.92)";
  c.lineWidth = 3;
  c.stroke();
  c.strokeStyle = "rgba(224, 242, 254, 0.14)";
  c.lineWidth = 1;
  for (let y = 18; y < 148; y += 14) {
    c.beginPath();
    c.moveTo(14, y);
    c.lineTo(498, y);
    c.stroke();
  }
  roundedRect(c, 20, 22, 236, 116, 12);
  c.fillStyle = "rgba(255, 255, 255, 0.95)";
  c.fill();
  drawLogo(c, 138, 80, 212, 98);
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  c.fillStyle = "#e0f2fe";
  c.font = `700 15px ${MONO}`;
  c.fillText("WELCOME · RECEPTION", 276, 54);
  c.fillStyle = "#ffffff";
  c.font = `800 24px ${FONT}`;
  c.fillText("AGENT OF THINGS", 276, 88);
  c.fillStyle = "#6ee7b7";
  c.font = `700 15px ${FONT}`;
  c.fillText("AUTONOMOUS AGENT HQ", 276, 114);
  c.fillStyle = "rgba(224, 242, 254, 0.9)";
  c.font = `600 11.5px ${MONO}`;
  c.fillText("LIVE · 24/7 AUTONOMOUS OPS", 276, 138);
  return cv;
}

/** Backlit wall sign: dark panel, accent bar, white title and accent subtitle. */
export function sign(title, subtitle, accent, dark, aspect = 3) {
  const h = Math.max(128, Math.min(256, Math.round(512 / Math.max(1.4, aspect))));
  const [cv, c] = canvas(512, h);
  const bg = c.createLinearGradient(0, 0, 512, h);
  bg.addColorStop(0, dark ? "rgba(8, 24, 52, 0.96)" : "rgba(15, 23, 42, 0.97)");
  bg.addColorStop(1, dark ? "rgba(14, 38, 76, 0.94)" : "rgba(30, 41, 59, 0.95)");
  roundedRect(c, 4, 4, 504, h - 8, 16);
  c.fillStyle = bg;
  c.fill();
  const halo = c.createRadialGradient(48, h * 0.5, 8, 108, h * 0.5, 512 * 0.62);
  halo.addColorStop(0, rgba(accent, 0.34));
  halo.addColorStop(1, rgba(accent, 0));
  roundedRect(c, 4, 4, 504, h - 8, 16);
  c.fillStyle = halo;
  c.fill();
  roundedRect(c, 5, 5, 502, h - 10, 15);
  c.strokeStyle = rgba(accent, 0.88);
  c.lineWidth = 4;
  c.stroke();
  roundedRect(c, 24, Math.round(h * 0.6), 11, Math.round(h * 0.2), 5.5);
  c.fillStyle = lighten(accent, 0.18);
  c.fill();

  const left = 52;
  const maxW = 512 - left - 24;
  const main = title.trim() || "AoT";
  const sub = subtitle.trim();
  let size = Math.round(h * (sub ? 0.33 : 0.42));
  for (c.font = `800 ${size}px ${FONT}`; size > 22 && c.measureText(main).width > maxW; ) {
    size -= 2;
    c.font = `800 ${size}px ${FONT}`;
  }
  c.textAlign = "left";
  c.textBaseline = "middle";
  c.shadowColor = "rgba(0, 0, 0, 0.45)";
  c.shadowBlur = 4;
  c.shadowOffsetY = 2;
  c.fillStyle = "#ffffff";
  c.fillText(main, left, sub ? h * 0.39 : h * 0.52, maxW);
  c.shadowColor = "transparent";
  c.shadowBlur = 0;
  c.shadowOffsetY = 0;
  if (sub) {
    let s = Math.round(h * 0.185);
    for (c.font = `700 ${s}px ${FONT}`; s > 14 && c.measureText(sub).width > maxW; ) {
      s -= 1;
      c.font = `700 ${s}px ${FONT}`;
    }
    c.fillStyle = lighten(accent, 0.42);
    c.fillText(sub, left, h * 0.72, maxW);
  }
  const sheen = c.createLinearGradient(0, 0, 512 * 0.55, h);
  sheen.addColorStop(0, "rgba(255, 255, 255, 0.12)");
  sheen.addColorStop(0.38, "rgba(255, 255, 255, 0.02)");
  sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
  roundedRect(c, 4, 4, 504, h - 8, 16);
  c.fillStyle = sheen;
  c.fill();
  return cv;
}
