// How the floor plan is drawn on a 2D canvas: colours, furniture, desks and
// the top-down figures. Everything is in plan pixels (see plan.js) and is
// drawn with the origin at the sheet's top-left corner.
import { BAYS, DOORS, PLAN_W, PLAN_H } from "./plan.js";

export const SANS = "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";

/**
 * Colours of the sheet for the light and the dark UI theme. It is mostly
 * architecture: plaster white, sand-coloured rooms, slate glass walls.
 */
export const PALETTES = {
  light: {
    void: "#eaf0f8", slab: "#ffffff", slabEdge: "#cbd5e1", corridor: "#f4f2ec",
    gridMinor: "rgba(15, 23, 42, 0.04)", gridMajor: "rgba(15, 23, 42, 0.085)",
    room: "#e9d2b0", roomAlt: "#f6f4ef", roomFocus: "#e0f2fe",
    wall: "#334155", doorGlass: "rgba(56, 189, 248, 0.24)", doorFrame: "#1e293b",
    desk: "#d4b48c", deskBody: "#b89972", deskEdge: "#94a3b8", chiefDesk: "#c49a6c", chiefAccent: "#d97706",
    chair: "#334155", chairEdge: "#1e293b",
    frame: "#1e293b", screenOff: "#cbd5e1", screenOn: "#38bdf8",
    rack: "#e2e8f0", rackEdge: "#94a3b8", pot: "#e2e8f0", leafDark: "#15803d", leafLight: "#22c55e",
    table: "#dfc29b", inlay: "#f8fafc", tableEdge: "#94a3b8",
    text: "#0f172a", text2: "#475569", text3: "#64748b",
    badge: "rgba(255, 255, 255, 0.95)", badgeEdge: "rgba(15, 23, 42, 0.14)",
    bubble: "rgba(255, 255, 255, 0.98)", bubbleText: "#0f172a", corridorLine: "rgba(51, 65, 85, 0.18)",
    scan: "#0284c7", select: "#0284c7", chiefName: "#92400e",
    tagBg: "rgba(255, 255, 255, 0.9)", tagEdge: "rgba(15, 23, 42, 0.12)", shadow: "rgba(15, 23, 42, 0.14)",
    miniBg: "#eef3f9", miniRoom: "rgba(255, 255, 255, 0.92)", miniRoomOff: "rgba(148, 163, 184, 0.12)",
    miniEdge: "rgba(100, 116, 139, 0.42)",
  },
  dark: {
    void: "#07090d", slab: "#0b0e14", slabEdge: "#1f2633", corridor: "#090c11",
    gridMinor: "rgba(148, 163, 184, 0.04)", gridMajor: "rgba(148, 163, 184, 0.085)",
    room: "#10141c", roomAlt: "#121721", roomFocus: "#151b27",
    wall: "#283142", doorGlass: "rgba(56, 189, 248, 0.28)", doorFrame: "#475569",
    desk: "#1f2634", deskBody: "#171c26", deskEdge: "#313b4f", chiefDesk: "#271f1b", chiefAccent: "#f59e0b",
    chair: "#1b2230", chairEdge: "#334155",
    frame: "#0c1017", screenOff: "#131a26", screenOn: "#16304b",
    rack: "#141923", rackEdge: "#293345", pot: "#332924", leafDark: "#065f46", leafLight: "#10b981",
    table: "#171d28", inlay: "#1e2636", tableEdge: "#334155",
    text: "#f1f5f9", text2: "#94a3b8", text3: "#64748b",
    badge: "rgba(11, 14, 20, 0.9)", badgeEdge: "rgba(148, 163, 184, 0.22)",
    bubble: "rgba(15, 19, 27, 0.96)", bubbleText: "#f1f5f9", corridorLine: "rgba(148, 163, 184, 0.12)",
    scan: "#e0f2fe", select: "#f8fafc", chiefName: "#fde68a",
    tagBg: "rgba(9, 11, 15, 0.84)", tagEdge: "transparent", shadow: "rgba(0, 0, 0, 0.36)",
    miniBg: "#07090f", miniRoom: "rgba(30, 41, 59, 0.55)", miniRoomOff: "rgba(255, 255, 255, 0.02)",
    miniEdge: "rgba(148, 163, 184, 0.28)",
  },
};

/** Heading of each bay on the sheet: the department's name and its craft. */
const TITLES = {
  command: ["Ban Điều Hành AoT", "Atlas điều phối · 1 mục tiêu vào, 1 kế hoạch ra"],
  boardroom: ["Phòng Họp Hội Đồng", "Briefing · Quyết định · Đồng bộ nhịp toàn trụ sở"],
  engineering: ["Kỹ Thuật & Hạ Tầng", "Laravel · Rust · SRE"],
  creative: ["Sáng Tạo & Thiết Kế", "Story · Design · Craft"],
  growth: ["Tăng Trưởng & Kinh Doanh", "GTM · Content · SEO"],
  research: ["Nghiên Cứu & AI", "Signals · Market Truth"],
  operations: ["Vận Hành & Hành Chính", "Logistics · FinOps · SOP"],
  qa: ["Kiểm Định QA & Hỗ Trợ", "Truth Guard · QA Loop"],
};

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Path of a rounded rectangle; the caller fills or strokes it. */
export function roundRect(ctx, x, y, w, h, r) {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.lineTo(x + w - k, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + k);
  ctx.lineTo(x + w, y + h - k);
  ctx.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
  ctx.lineTo(x + k, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - k);
  ctx.lineTo(x, y + k);
  ctx.quadraticCurveTo(x, y, x + k, y);
  ctx.closePath();
}

export function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** Shortens text to `max` characters, the way the labels on the sheet do. */
export function clip(text, max) {
  const s = String(text ?? "").trim();
  return s.length <= max ? s : `${s.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

/** Java-style string hash: gives every agent its own animation phase. */
function hash31(text) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;
  return h;
}

export const phase = (text) => Math.abs(hash31(text) % 100) * 0.13;
export const seedOf = (text) => Math.abs(hash31(text) % 100) * 0.17;

/* ---------- Furniture ---------- */

function plant(ctx, x, y, p, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
  circle(ctx, 1, 2, 8.5);
  ctx.fillStyle = p.pot;
  circle(ctx, 0, 0, 7.5);
  const leaves = [
    [0.2, 7.2, p.leafDark], [1.4, 6.5, p.leafLight], [2.5, 7, p.leafDark],
    [3.7, 6.2, p.leafLight], [4.9, 6.8, p.leafDark],
  ];
  for (const [angle, len, colour] of leaves) {
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.ellipse(len * 0.48, 0, len * 0.55, 2.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = "#34d399";
  circle(ctx, 0, 0, 1.8);
  ctx.restore();
}

const RACK_BLADES = Math.floor((34 - 6) / 6);

/** A server rack, 18 × 34. */
function rack(ctx, x, y, p) {
  ctx.save();
  ctx.fillStyle = p.rack;
  ctx.strokeStyle = p.rackEdge;
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, 18, 34, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  for (let i = 0; i < RACK_BLADES; i++) ctx.fillRect(x + 3, y + 4 + i * 6, 8, 2);
  ctx.restore();
}

function rackLeds(ctx, x, y, time, seed, colour) {
  for (let i = 0; i < RACK_BLADES; i++) {
    const on = Math.sin(time * 0.0024 + seed * 1.7 + i * 0.9) > -0.25;
    ctx.fillStyle = on ? (i % 3 === 0 ? colour : "#10b981") : "rgba(148, 163, 184, 0.25)";
    ctx.fillRect(x + 13, y + 4 + i * 6, 2, 2);
  }
}

/**
 * A screen lying flat on the plan (a wall display seen from above): a frame
 * with a dark face. `kind` is what it shows once lit.
 */
function screen(ctx, x, y, w, h, p, accent, kind) {
  ctx.save();
  ctx.fillStyle = p.frame;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 1.5);
  ctx.fill();
  ctx.stroke();
  const swatches = ["#e11d48", "#f59e0b", "#10b981", "#38bdf8", "#a855f7", "#f8fafc"];
  if (kind === "swatches") {
    const cell = (w - 14) / swatches.length;
    swatches.forEach((colour, i) => {
      ctx.fillStyle = colour;
      ctx.fillRect(x + 5 + i * cell, y + 2, cell - 3, h - 4);
    });
  } else if (kind === "topology") {
    ctx.strokeStyle = accent;
    ctx.beginPath();
    ctx.moveTo(x + 8, y + h / 2);
    ctx.lineTo(x + w - 8, y + h / 2);
    ctx.stroke();
  } else if (kind === "qa") {
    const cell = (w - 14) / 6;
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i === 4 ? "#f59e0b" : "#10b981";
      ctx.fillRect(x + 6 + i * cell, y + 2, cell - 4, h - 4);
    }
  }
  ctx.restore();
}

/**
 * What a lit screen shows: bars that breathe (`kpi`, `funnel`) or a cursor
 * stepping across five nodes (`topology`, `qa`).
 */
function screenLive(ctx, x, y, w, h, accent, time, kind) {
  if (kind === "kpi" || kind === "funnel") {
    const cell = (w - 16) / 8;
    for (let i = 0; i < 8; i++) {
      const level = 0.4 + 0.5 * Math.abs(Math.sin(time * 0.001 + i * 0.65));
      ctx.fillStyle = i >= 6 ? accent : "rgba(56, 189, 248, 0.65)";
      ctx.fillRect(x + 6 + i * cell, y + 2, Math.max(2, cell * 0.65 * level), h - 4);
    }
  } else {
    const at = Math.floor((time / 900) % 5);
    for (let i = 0; i < 5; i++) {
      const cx = x + 12 + (i * (w - 24)) / 4;
      ctx.fillStyle = i === at ? "#f8fafc" : accent;
      ctx.fillRect(cx - 2, y + 2, 4, h - 4);
    }
  }
}

const SEAT_ANGLES = [-0.72, -0.5, -0.28, 0, 0.28, 0.5, 0.72, 1].map((f) => Math.PI * f);
const TABLE = { rx: 74, ry: 40 };

/** The boardroom: a glass floor, an oval table with inlay and eight chairs. */
function boardroom(ctx, bay, p) {
  const cx = bay.x + bay.width / 2;
  const cy = bay.y + bay.height / 2 + 10;
  ctx.save();
  ctx.fillStyle = "rgba(30, 41, 59, 0.34)";
  ctx.strokeStyle = "rgba(148, 163, 184, 0.1)";
  ctx.lineWidth = 1;
  roundRect(ctx, cx - 106, cy - 64, 212, 128, 12);
  ctx.fill();
  ctx.stroke();
  for (const angle of SEAT_ANGLES) {
    ctx.save();
    ctx.translate(cx + Math.cos(angle) * (TABLE.rx + 15), cy + Math.sin(angle) * (TABLE.ry + 14));
    ctx.rotate(angle + Math.PI / 2);
    ctx.fillStyle = p.chair;
    ctx.strokeStyle = p.chairEdge;
    ctx.lineWidth = 1;
    roundRect(ctx, -8, -5, 16, 10, 3.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p.wall;
    ctx.fillRect(-7, 3, 14, 2.5);
    ctx.restore();
  }
  ctx.fillStyle = "rgba(0, 0, 0, 0.32)";
  ctx.beginPath();
  ctx.ellipse(cx + 2, cy + 4, TABLE.rx + 1, TABLE.ry + 1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.table;
  ctx.strokeStyle = p.tableEdge;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy, TABLE.rx, TABLE.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = p.inlay;
  ctx.beginPath();
  ctx.ellipse(cx, cy, TABLE.rx - 14, TABLE.ry - 11, 0, 0, Math.PI * 2);
  ctx.fill();
  screen(ctx, bay.x + bay.width - 122, bay.y + 12, 68, 7, p, "#38bdf8", "topology");
  plant(ctx, bay.x + 18, bay.y + bay.height - 18, p, 0.85);
  plant(ctx, bay.x + bay.width - 18, bay.y + bay.height - 18, p, 0.85);
  ctx.restore();
}

/** The hologram over the boardroom table: two rings and a caption. */
function boardroomLive(ctx, bay, p, time, busy) {
  const cx = bay.x + bay.width / 2;
  const cy = bay.y + bay.height / 2 + 10;
  ctx.save();
  ctx.strokeStyle = busy ? "rgba(56, 189, 248, 0.45)" : "rgba(255, 255, 255, 0.06)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(cx, cy, TABLE.rx - 14, TABLE.ry - 11, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = busy ? "#38bdf8" : "rgba(148, 163, 184, 0.25)";
  ctx.beginPath();
  ctx.ellipse(cx, cy, 26, 13, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (busy) {
    const a = (time * 0.0008) % (Math.PI * 2);
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 26, 13, 0, a, a + Math.PI * 0.75);
    ctx.stroke();
    ctx.strokeStyle = "#10b981";
    ctx.beginPath();
    ctx.ellipse(cx, cy, 18, 9, 0, -a * 1.3, -a * 1.3 + Math.PI * 0.65);
    ctx.stroke();
  }
  ctx.font = `600 8px ${MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = busy ? (p === PALETTES.light ? "#0369a1" : "#e0f2fe") : p.text3;
  ctx.fillText(busy ? "LIVE BRIEFING" : "AoT BOARDROOM", cx, cy);
  screenLive(ctx, bay.x + bay.width - 122, bay.y + 12, 68, 7, "#38bdf8", time, "topology");
  ctx.restore();
}

/** The fixed furniture of a bay: racks, wall displays, side tables, plants. */
function roomProps(ctx, bay, p) {
  const { x, y, width: w, height: h } = bay;
  const right = x + w;
  const bottom = y + h;
  switch (bay.id) {
    case "command":
      // The chief's stage: a dais with an amber outline.
      ctx.save();
      ctx.fillStyle = "rgba(245, 158, 11, 0.045)";
      ctx.strokeStyle = "rgba(245, 158, 11, 0.15)";
      ctx.lineWidth = 1;
      roundRect(ctx, x + 28, y + 42, w - 56, h - 58, 6);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      screen(ctx, right - 122, y + 12, 68, 7, p, "#f59e0b", "kpi");
      plant(ctx, x + 16, y + 52, p, 0.85);
      plant(ctx, right - 16, y + 52, p, 0.85);
      break;
    case "boardroom":
      boardroom(ctx, bay, p);
      break;
    case "engineering":
      rack(ctx, x + 8, y + 48, p);
      rack(ctx, x + 8, y + 88, p);
      rack(ctx, x + 8, y + 128, p);
      screen(ctx, right - 128, y + 12, 74, 7, p, "#38bdf8", "topology");
      plant(ctx, x + 16, bottom - 16, p, 0.85);
      break;
    case "creative":
      screen(ctx, right - 128, y + 12, 74, 7, p, "#e11d48", "swatches");
      ctx.save();
      ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
      for (let i = 0; i < 6; i++) ctx.fillRect(right - 11, y + 52 + i * 16, 4, 11);
      ctx.restore();
      plant(ctx, right - 18, bottom - 16, p, 0.9);
      break;
    case "growth":
      screen(ctx, right - 128, y + 12, 74, 7, p, "#f59e0b", "funnel");
      ctx.save();
      ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
      ctx.strokeStyle = p.wall;
      ctx.lineWidth = 1;
      roundRect(ctx, x + 8, bottom - 34, 28, 26, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = p.text3;
      ctx.font = `600 6.5px ${MONO}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("CALL", x + 22, bottom - 21);
      ctx.restore();
      plant(ctx, right - 16, bottom - 16, p, 0.8);
      break;
    case "research":
      rack(ctx, right - 26, y + 48, p);
      rack(ctx, right - 26, y + 88, p);
      rack(ctx, right - 26, y + 128, p);
      screen(ctx, right - 128, y + 12, 74, 7, p, "#10b981", "topology");
      plant(ctx, right - 17, bottom - 16, p, 0.8);
      break;
    case "operations":
      ctx.save();
      ctx.fillStyle = p.deskBody;
      ctx.strokeStyle = p.deskEdge;
      ctx.lineWidth = 1;
      for (const dx of [42, 295]) {
        roundRect(ctx, x + dx, bottom - 16, 120, 9, 1.5);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      plant(ctx, x + 16, bottom - 16, p, 0.85);
      plant(ctx, right - 16, bottom - 16, p, 0.85);
      break;
    case "qa":
      screen(ctx, x + 45, bottom - 14, 150, 7, p, "#10b981", "qa");
      screen(ctx, x + 225, bottom - 14, 150, 7, p, "#e11d48", "kpi");
      ctx.save();
      ctx.fillStyle = p.desk;
      ctx.strokeStyle = p.deskEdge;
      ctx.lineWidth = 1;
      roundRect(ctx, right - 36, bottom - 46, 28, 38, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#475569";
      ctx.fillRect(right - 30, bottom - 40, 14, 10);
      ctx.fillStyle = "#e11d48";
      ctx.fillRect(right - 28, bottom - 38, 3, 3);
      ctx.restore();
      plant(ctx, x + 16, bottom - 16, p, 0.85);
      break;
  }
}

/** The parts of a bay that move: rack lights, live displays, the holo table. */
export function roomLive(ctx, bay, p, time, busy) {
  const { x, y, width: w, height: h } = bay;
  const right = x + w;
  switch (bay.id) {
    case "command":
      screenLive(ctx, right - 122, y + 12, 68, 7, "#f59e0b", time, "kpi");
      break;
    case "boardroom":
      boardroomLive(ctx, bay, p, time, busy);
      break;
    case "engineering":
      rackLeds(ctx, x + 8, y + 48, time, 1, "#38bdf8");
      rackLeds(ctx, x + 8, y + 88, time, 2, "#10b981");
      rackLeds(ctx, x + 8, y + 128, time, 3, "#f59e0b");
      screenLive(ctx, right - 128, y + 12, 74, 7, "#38bdf8", time, "topology");
      break;
    case "growth":
      screenLive(ctx, right - 128, y + 12, 74, 7, "#f59e0b", time, "funnel");
      break;
    case "research":
      rackLeds(ctx, right - 26, y + 48, time, 4, "#38bdf8");
      rackLeds(ctx, right - 26, y + 88, time, 5, "#10b981");
      rackLeds(ctx, right - 26, y + 128, time, 6, "#38bdf8");
      screenLive(ctx, right - 128, y + 12, 74, 7, "#10b981", time, "topology");
      break;
    case "qa":
      screenLive(ctx, x + 225, y + h - 14, 150, 7, "#e11d48", time, "kpi");
      break;
  }
}

/* ---------- Desks ---------- */

/**
 * Monitor layout of a workstation: the chief's three screens, twin screens
 * for the technical bays, a wide drawing screen for the studio, one elsewhere.
 */
export function deskKind(bayId, chief) {
  if (chief) return "chief";
  if (bayId === "engineering" || bayId === "research") return "twin";
  if (bayId === "creative") return "wide";
  return "single";
}

/** Screen rectangles of a desk layout, relative to the desk's centre. */
function screensOf(kind) {
  if (kind === "chief") return [[-18, 2, 12, 5], [-5, 1.5, 14, 5.5], [10, 2, 12, 5]];
  if (kind === "twin") return [[-16, 2, 14, 5.5], [2, 2, 14, 5.5]];
  if (kind === "wide") return [[-12, 2, 24, 5.5]];
  return [[-10, 2, 20, 5.5]];
}

/** Screen faces of a lit desk, in `screensOf` order; `null` leaves them asleep. */
function litFaces(kind, p) {
  if (kind === "chief") return ["rgba(56, 189, 248, 0.5)", "rgba(245, 158, 11, 0.48)", "rgba(16, 185, 129, 0.52)"];
  return screensOf(kind).map(() => p.screenOn);
}

/**
 * One workstation seen from above. The desk sits above the chair, which is
 * where the person will be standing.
 */
export function drawDesk(ctx, desk, p, { kind = "single", chief = false, dim = false } = {}) {
  const { x, y } = desk;
  ctx.save();
  if (dim) ctx.globalAlpha = 0.34;
  if (chief) {
    ctx.fillStyle = "rgba(16, 185, 129, 0.055)";
    ctx.strokeStyle = "rgba(245, 158, 11, 0.28)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(x, y - 4, 38, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = p.chair;
  ctx.strokeStyle = chief ? p.chiefAccent : p.chairEdge;
  ctx.lineWidth = chief ? 1.2 : 1;
  roundRect(ctx, x - 9, y + 3, 18, 9, 4);
  ctx.fill();
  ctx.stroke();

  const w = chief ? 60 : 44;
  const h = chief ? 18 : 15;
  const left = x - w / 2;
  const top = y - 24;
  ctx.fillStyle = "rgba(0, 0, 0, 0.32)";
  roundRect(ctx, left + 1.5, top + 2.5, w, h, 3);
  ctx.fill();
  ctx.fillStyle = chief ? p.chiefDesk : p.desk;
  ctx.strokeStyle = chief ? p.chiefAccent : p.deskEdge;
  ctx.lineWidth = chief ? 1.25 : 1;
  roundRect(ctx, left, top, w, h, 3);
  ctx.fill();
  ctx.stroke();
  if (chief) {
    // The load bar along the front edge: done in amber, QA's share in green.
    ctx.fillStyle = "rgba(245, 158, 11, 0.3)";
    ctx.fillRect(left + 6, top + h - 3, (w - 14) * 0.65, 1.5);
    ctx.fillStyle = "rgba(16, 185, 129, 0.65)";
    ctx.fillRect(left + 6 + (w - 14) * 0.68, top + h - 3, (w - 14) * 0.32, 1.5);
  }
  drawScreens(ctx, x, top, p, kind, null);
  if (kind === "wide") {
    ctx.fillStyle = p.chair;
    ctx.fillRect(x + 9, top + 9, 8, 4.5);
  }
  if (chief) {
    ctx.fillStyle = p.pot;
    ctx.fillRect(left + w - 7.5, top + 8, 5, 5);
    ctx.fillStyle = "#10b981";
    circle(ctx, left + w - 5, top + 7.2, 2.7);
    ctx.fillStyle = "#6ee7b7";
    ctx.fillRect(left + w - 6, top + 6, 1.8, 1.8);
  }
  // The notepad lying in front of the keyboard.
  ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
  ctx.fillRect(x - 8, top + 10, 16, 2.8);
  ctx.restore();
}

/** The screens of a desk: dark frames with a face that is asleep or lit. */
function drawScreens(ctx, x, top, p, kind, faces) {
  screensOf(kind).forEach(([sx, sy, sw, sh], i) => {
    ctx.fillStyle = p.frame;
    ctx.fillRect(x + sx, top + sy, sw, sh);
    ctx.fillStyle = faces ? faces[i] : p.screenOff;
    ctx.fillRect(x + sx + 1, top + sy + 1, sw - 2, sh - 2);
  });
}

/** Screens of someone at work: lit, and on twin set-ups with a line of code scrolling. */
export function deskLive(ctx, desk, p, kind, time) {
  const top = desk.y - 24;
  drawScreens(ctx, desk.x, top, p, kind, litFaces(kind, p));
  if (kind !== "twin") return;
  const row = Math.floor((time / 220) % 3);
  ctx.fillStyle = "#38bdf8";
  ctx.fillRect(desk.x - 14, top + 3.5 + row * 0.8, 7, 1);
  ctx.fillStyle = "#10b981";
  ctx.fillRect(desk.x + 4, top + 3.5 + ((row + 1) % 3) * 0.8, 8, 1);
}

/* ---------- The sheet ---------- */

const bayById = (id) => BAYS.find((b) => b.id === id);

/** Centre lines of the corridors that run between the bays, as segments. */
function corridors() {
  const [engineering, command, creative, boardroom, growth, operations] =
    ["engineering", "command", "creative", "boardroom", "growth", "operations"].map(bayById);
  const mid = (a, b) => (a + b) / 2;
  const west = mid(engineering.x + engineering.width, command.x);
  const east = mid(command.x + command.width, creative.x);
  const atrium = mid(command.y + command.height, boardroom.y);
  const promenade = mid(growth.y + growth.height, operations.y);
  return [
    [west, 45, west, 452], // between the west wing and the command bay
    [east, 45, east, 452], // between the command bay and the east wing
    [west, atrium, east, atrium], // across the atrium, under the command bay
    [40, promenade, 960, promenade], // the promenade above the south wing
  ];
}

function grid(ctx, colour, width, step) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.beginPath();
  for (let x = step; x < PLAN_W; x += step) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, PLAN_H);
  }
  for (let y = step; y < PLAN_H; y += step) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(PLAN_W, y + 0.5);
  }
  ctx.stroke();
}

/** The slab: plaster white, a fine metre grid and the dashed corridor lines. */
export function drawSlab(ctx, p) {
  ctx.save();
  ctx.fillStyle = p.slab;
  ctx.strokeStyle = p.slabEdge;
  ctx.lineWidth = 1;
  roundRect(ctx, 0, 0, PLAN_W, PLAN_H, 10);
  ctx.fill();
  ctx.stroke();
  grid(ctx, p.gridMinor, 0.75, 20);
  grid(ctx, p.gridMajor, 0.9, 100);
  ctx.strokeStyle = p.corridorLine;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  for (const [x0, y0, x1, y1] of corridors()) {
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * One bay: its floor, furniture, glass wall with the doorways cut into it,
 * the heading and the head-count badge.
 */
export function drawRoom(ctx, bay, p, { focused = false, dimmed = false, badge = null } = {}) {
  const { x, y, width: w, height: h } = bay;
  ctx.save();
  const alpha = dimmed ? 0.36 : 1;
  ctx.globalAlpha = alpha;
  const executive = bay.id === "command" || bay.id === "boardroom";
  ctx.fillStyle = focused ? p.roomFocus : executive ? p.roomAlt : p.room;
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  roomProps(ctx, bay, p);

  // Glass wall: a dark frame with the department's colour along its top edge.
  ctx.lineWidth = focused ? 2 : 1.5;
  ctx.strokeStyle = focused ? bay.accent : p.wall;
  roundRect(ctx, x, y, w, h, 6);
  ctx.stroke();
  ctx.fillStyle = bay.accent;
  ctx.globalAlpha = alpha * (focused ? 0.95 : 0.65);
  ctx.fillRect(x + 6, y, w - 12, 2);
  ctx.globalAlpha = alpha;
  for (const door of DOORS) {
    if (door.bay !== bay.id) continue;
    const half = door.width / 2;
    if (door.horizontal) {
      ctx.fillStyle = p.corridor;
      ctx.fillRect(door.x - half, door.y - 2.5, door.width, 5);
      ctx.fillStyle = p.doorGlass;
      ctx.fillRect(door.x - half + 2, door.y - 1.2, door.width - 4, 2.4);
      ctx.fillStyle = p.doorFrame;
      ctx.fillRect(door.x - half, door.y - 2.5, 2.5, 5);
      ctx.fillRect(door.x + half - 2.5, door.y - 2.5, 2.5, 5);
    } else {
      ctx.fillStyle = p.corridor;
      ctx.fillRect(door.x - 2.5, door.y - half, 5, door.width);
      ctx.fillStyle = p.doorGlass;
      ctx.fillRect(door.x - 1.2, door.y - half + 2, 2.4, door.width - 4);
      ctx.fillStyle = p.doorFrame;
      ctx.fillRect(door.x - 2.5, door.y - half, 5, 2.5);
      ctx.fillRect(door.x - 2.5, door.y + half - 2.5, 5, 2.5);
    }
  }

  const [title, sub] = TITLES[bay.id];
  ctx.fillStyle = bay.accent;
  ctx.fillRect(x + 10, y + 12, 3, 12);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = p.text;
  ctx.font = `600 10.5px ${SANS}`;
  ctx.fillText(title.toUpperCase(), x + 17, y + 11);
  ctx.fillStyle = p.text3;
  ctx.font = `500 8px ${SANS}`;
  ctx.fillText(sub, x + 17, y + 23.5);

  if (badge) {
    // "2/3 LIVE" while somebody in the bay is on a job, else just the head count.
    ctx.font = `600 8px ${MONO}`;
    const bw = Math.max(20, ctx.measureText(badge.label).width + 10);
    const bx = x + w - bw - 9;
    const by = y + 9;
    ctx.fillStyle = badge.live ? "rgba(16, 185, 129, 0.16)" : p.badge;
    ctx.strokeStyle = badge.live ? "rgba(16, 185, 129, 0.45)" : p.badgeEdge;
    ctx.lineWidth = 1;
    roundRect(ctx, bx, by, bw, 14, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = badge.live ? "#34d399" : p.text2;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(badge.label, bx + bw / 2, by + 7.2);
  }
  ctx.restore();
}
