// The people on the 2D floor plan: top-down figures with their status ring,
// name tag and task bubble, and the mission packets flying between desks.
import { PLAN_W } from "./plan.js";
import { SANS, PALETTES, clip, phase, seedOf, roundRect, circle } from "./sheet.js";

/** What a mission sends across the floor while it is in each status. */
export const PACKETS = {
  planning: { label: "Giao việc", colour: "#f59e0b", fromLead: true },
  execution: { label: "Báo cáo", colour: "#10b981", fromLead: false },
  review: { label: "Kiểm định QA", colour: "#e11d48", fromLead: true },
  blocked: { label: "Phản biện", colour: "#38bdf8", fromLead: true },
};

/** The pin an agent wears next to their head (a lapel badge seen from above). */
export function drawAccessory(ctx, kind) {
  ctx.save();
  switch (kind) {
    case "crown":
      ctx.fillStyle = "#f59e0b";
      ctx.strokeStyle = "#451a03";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-6, -12.5);
      ctx.lineTo(-7, -18.5);
      ctx.lineTo(-2.5, -15.5);
      ctx.lineTo(0, -20);
      ctx.lineTo(2.5, -15.5);
      ctx.lineTo(7, -18.5);
      ctx.lineTo(6, -12.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fef3c7";
      ctx.fillRect(-1, -15.8, 2, 2);
      break;
    case "glasses":
      ctx.strokeStyle = "#e2e8f0";
      ctx.fillStyle = "rgba(56, 189, 248, 0.28)";
      ctx.lineWidth = 1.1;
      ctx.fillRect(-5.6, -9.2, 4.4, 3);
      ctx.strokeRect(-5.6, -9.2, 4.4, 3);
      ctx.fillRect(1.2, -9.2, 4.4, 3);
      ctx.strokeRect(1.2, -9.2, 4.4, 3);
      ctx.beginPath();
      ctx.moveTo(-1.2, -7.8);
      ctx.lineTo(1.2, -7.8);
      ctx.stroke();
      break;
    case "headset":
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -7.5, 7.6, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(-8.8, -9.4, 2.4, 4.5);
      ctx.fillRect(6.4, -9.4, 2.4, 4.5);
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(7.4, -5.5);
      ctx.lineTo(3.2, -3.5);
      ctx.stroke();
      break;
    case "hardhat":
      ctx.fillStyle = "#f59e0b";
      ctx.strokeStyle = "#78350f";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(0, -10, 7.2, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(-8.5, -10.5, 17, 2.2);
      break;
    case "shield":
      ctx.translate(10.5, -8.5);
      ctx.fillStyle = "#0ea5e9";
      ctx.strokeStyle = "#082f49";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, -4.5);
      ctx.lineTo(4, -3);
      ctx.lineTo(3.5, 1.8);
      ctx.lineTo(0, 4.6);
      ctx.lineTo(-3.5, 1.8);
      ctx.lineTo(-4, -3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case "pen":
      ctx.translate(10.5, -8.5);
      ctx.rotate(-0.65);
      ctx.fillStyle = "#f43f5e";
      ctx.fillRect(-1.4, -5, 2.8, 7.5);
      ctx.fillStyle = "#fde68a";
      ctx.beginPath();
      ctx.moveTo(-1.4, 2.5);
      ctx.lineTo(1.4, 2.5);
      ctx.lineTo(0, 5.2);
      ctx.closePath();
      ctx.fill();
      break;
    case "chart":
      ctx.translate(10.5, -8.5);
      ctx.fillStyle = "#0f172a";
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 0.8;
      roundRect(ctx, -4.8, -4.2, 9.6, 8.4, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(-3.2, 0.5, 1.7, 2.4);
      ctx.fillStyle = "#10b981";
      ctx.fillRect(-0.8, -1.2, 1.7, 4.1);
      ctx.fillStyle = "#f59e0b";
      ctx.fillRect(1.6, -2.8, 1.7, 5.7);
      break;
    case "microscope":
      ctx.translate(10.5, -8.5);
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, -1, 3.3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(2.4, 1.4);
      ctx.lineTo(4.8, 4.2);
      ctx.stroke();
      break;
    case "briefcase":
      ctx.translate(10.5, -7.5);
      ctx.fillStyle = "#b45309";
      ctx.strokeStyle = "#fef3c7";
      ctx.lineWidth = 0.7;
      roundRect(ctx, -4.6, -3, 9.2, 6.4, 1.2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "#fde68a";
      ctx.beginPath();
      ctx.moveTo(-2, -3);
      ctx.lineTo(-2, -4.6);
      ctx.lineTo(2, -4.6);
      ctx.lineTo(2, -3);
      ctx.stroke();
      break;
    case "megaphone":
      ctx.translate(10.8, -8.5);
      ctx.fillStyle = "#f59e0b";
      ctx.strokeStyle = "#451a03";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-4, -1.2);
      ctx.lineTo(3.8, -4.2);
      ctx.lineTo(3.8, 3.2);
      ctx.lineTo(-4, 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(-3, 0.8, 1.8, 2.8);
      break;
  }
  ctx.restore();
}

/**
 * A person seen from above: a big-headed figure in their own colour inside a
 * status ring, with a name tag underneath. `busy` adds the orbiting arc and
 * the typing hands; a blocked agent gets a red pulse instead.
 */
export function drawPerson(ctx, person) {
  const {
    agent, x, y, walking = false, vx = 0, chief = false, accessory, colour, offline = false,
    dimmed = false, selected = false, hovered = false, zoom = 1, dark = false, busy = false, now,
  } = person;
  const p = dark ? PALETTES.dark : PALETTES.light;
  const seed = phase(agent.id);
  const step = walking ? Math.sin(now * 0.015 + seed) : 0;
  const bob = walking ? -Math.abs(step) * 2.2 : 0;
  const breath = !walking && !offline ? Math.sin(now * 0.003 + seed) * 0.7 : 0;
  const typing = !walking && busy ? Math.sin(now * 0.018 + seed) : 0;

  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = dimmed && !selected && !hovered ? 0.35 : offline ? 0.52 : 1;
  ctx.fillStyle = p.shadow;
  ctx.beginPath();
  ctx.ellipse(0, 11.5, 11, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  const radius = chief ? 17.5 : 15.5;
  ctx.lineWidth = busy ? 1.6 : 1;
  ctx.strokeStyle = offline
    ? "rgba(100, 116, 139, 0.35)"
    : busy
      ? colour
      : dark
        ? "rgba(148, 163, 184, 0.24)"
        : "rgba(51, 65, 85, 0.24)";
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  if (busy) {
    const at = (now * 0.0035 + seed) % (Math.PI * 2);
    ctx.strokeStyle = dark ? "#f8fafc" : "#0284c7";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 2.2, at, at + Math.PI * 0.55);
    ctx.stroke();
  }
  if (agent.status === "blocked") {
    const t = (now * 0.0012 + seed) % 1;
    ctx.save();
    ctx.strokeStyle = "#ef4444";
    ctx.globalAlpha *= (1 - t) * 0.72;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, radius + t * 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (selected || hovered) {
    const mark = chief ? "#f59e0b" : p.select;
    if (selected) {
      // Corner brackets around the pinned figure.
      const r = radius + 4.5;
      ctx.strokeStyle = mark;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r, -r + 5.5);
      ctx.lineTo(-r, -r);
      ctx.lineTo(-r + 5.5, -r);
      ctx.moveTo(r - 5.5, -r);
      ctx.lineTo(r, -r);
      ctx.lineTo(r, -r + 5.5);
      ctx.moveTo(r, r - 5.5);
      ctx.lineTo(r, r);
      ctx.lineTo(r - 5.5, r);
      ctx.moveTo(-r + 5.5, r);
      ctx.lineTo(-r, r);
      ctx.lineTo(-r, r - 5.5);
      ctx.stroke();
    } else {
      ctx.save();
      ctx.globalAlpha *= 0.65;
      ctx.strokeStyle = mark;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, radius + 3.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.save();
  ctx.translate(0, bob + breath);
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(-4.5, walking ? 6.5 + step * 2.5 : 7.2, 3.2, 4.2);
  ctx.fillRect(1.3, walking ? 6.5 - step * 2.5 : 7.2, 3.2, 4.2);
  // Torso in the agent's own colour, with the white collar of a shirt.
  ctx.fillStyle = agent.color || "#38bdf8";
  ctx.strokeStyle = "rgba(0, 0, 0, 0.55)";
  ctx.lineWidth = 1.1;
  roundRect(ctx, -8.5, -2.5, 17, 10.5, 4.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
  ctx.beginPath();
  ctx.moveTo(-2.5, -2.5);
  ctx.lineTo(2.5, -2.5);
  ctx.lineTo(0, 1.8);
  ctx.closePath();
  ctx.fill();
  // Hands on the keyboard while the work is going.
  if (typing !== 0) {
    ctx.fillStyle = "#f1d2b6";
    circle(ctx, -6.5, -3.5 + typing * 1.4, 2);
    circle(ctx, 6.5, -3.5 - typing * 1.4, 2);
  }
  ctx.fillStyle = "#f3d5bc";
  ctx.strokeStyle = "rgba(15, 23, 42, 0.65)";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(0, -7.8, 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (accessory !== "hardhat") {
    ctx.fillStyle = chief ? "#1e1b18" : "#1e293b";
    ctx.beginPath();
    ctx.arc(0, -8.5, 6.2, Math.PI * 1.08, Math.PI * 1.92);
    ctx.fill();
  }
  const glance = walking ? Math.max(-1.2, Math.min(1.2, vx * 0.4)) : 0;
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(-3.1 + glance, -8.5, 1.5, 1.8);
  ctx.fillRect(1.6 + glance, -8.5, 1.5, 1.8);
  drawAccessory(ctx, accessory);
  if (chief && accessory === "crown") {
    // Two leaves by the crown: the chief's "still growing" mark.
    ctx.save();
    ctx.translate(10.5, -7.8);
    ctx.fillStyle = "#10b981";
    ctx.beginPath();
    ctx.ellipse(-2, -1, 2.8, 1.5, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#34d399";
    ctx.beginPath();
    ctx.ellipse(2, -1, 2.8, 1.5, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  const name = clip(agent.name, 18);
  ctx.font = `600 ${chief ? 9 : 8.5}px ${SANS}`;
  const tagW = ctx.measureText(name).width + 16;
  const tagH = 14.5;
  const tagY = 15.5;
  ctx.fillStyle = p.badge;
  ctx.strokeStyle = selected ? (chief ? "#f59e0b" : p.select) : chief ? "rgba(245, 158, 11, 0.62)" : p.badgeEdge;
  ctx.lineWidth = selected || chief ? 1.1 : 0.85;
  roundRect(ctx, -tagW / 2, tagY, tagW, tagH, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = colour;
  circle(ctx, -tagW / 2 + 6, tagY + tagH / 2, 2.3);
  ctx.fillStyle = chief ? p.chiefName : p.text;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(name, -tagW / 2 + 11, tagY + tagH / 2 + 0.3);
  // The role tag: for the chief, the pinned agent, or whenever the sheet is
  // zoomed in far enough to read it.
  if (selected || hovered || chief || zoom >= 1.18) {
    const role = clip(agent.role, 22);
    ctx.font = `500 7.2px ${SANS}`;
    const roleW = ctx.measureText(role).width + 8;
    const roleY = tagY + tagH + 2;
    ctx.fillStyle = p.tagBg;
    roundRect(ctx, -roleW / 2, roleY, roleW, 11.5, 3);
    ctx.fill();
    if (!dark) {
      ctx.strokeStyle = p.tagEdge;
      ctx.lineWidth = 0.75;
      ctx.stroke();
    }
    ctx.fillStyle = p.text2;
    ctx.textAlign = "center";
    ctx.fillText(role, 0, roleY + 5.95);
  }
  ctx.restore();
}

/**
 * Life on the desk of someone sitting there: a progress strip on the screen
 * with a light running along it, and two typing dots while they are busy.
 */
export function drawDeskLife(ctx, { agent, x, y, chief, busy, dark, dimmed, now }) {
  const width = chief ? 34 : 18;
  const colour = chief ? "#f59e0b" : "#38bdf8";
  const seed = seedOf(agent.id);
  const top = y - 24;
  const alpha = dimmed ? 0.25 : 1;
  ctx.save();
  const glow = busy
    ? 0.38 + 0.28 * Math.abs(Math.sin(now * 0.0042 + seed))
    : 0.16 + 0.14 * Math.abs(Math.sin(now * 0.0019 + seed));
  ctx.globalAlpha = alpha * glow;
  ctx.fillStyle = colour;
  ctx.fillRect(x - width / 2, top + 3, width, 3.2);
  const run = (((now * (busy ? 0.0022 : 0.0009) + seed) % 1) + 1) % 1 * (width - 5);
  ctx.globalAlpha = alpha * (busy ? 0.85 : 0.45);
  ctx.fillStyle = dark ? "#e0f2fe" : "#0284c7";
  ctx.fillRect(x - width / 2 + run, top + 3.8, 4.5, 1.4);
  const cycle = (now * 0.00014 + seed * 0.37) % 1;
  if (busy || cycle < 0.56) {
    const tick = Math.floor(now * (busy ? 0.014 : 0.009) + seed * 10);
    ctx.globalAlpha = alpha * (busy ? 0.85 : 0.55);
    ctx.fillStyle = dark ? colour : "#0284c7";
    ctx.fillRect(x - 6.5 + (tick % 4) * 1.6, top + 10.6, 1.6, 1.4);
    ctx.fillRect(x + 1.2 + ((tick + 2) % 4) * 1.6, top + 10.6, 1.6, 1.4);
  }
  ctx.restore();
}

/**
 * Where somebody is heading: a dashed line to their destination while they
 * walk, a slow dashed circle while they stand and talk.
 */
export function drawTrail(ctx, { x, y, target, walking, home, colour, dark, dimmed, now }) {
  ctx.save();
  if (walking && target) {
    ctx.strokeStyle = colour;
    ctx.globalAlpha = dimmed ? 0.14 : 0.55;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3.5, 4.5]);
    ctx.lineDashOffset = -(now * 0.032);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(target.x, target.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = colour;
    ctx.globalAlpha = dimmed ? 0.16 : 0.62;
    circle(ctx, target.x, target.y, 2.8);
    const t = (now * 0.00145) % 1;
    ctx.strokeStyle = colour;
    ctx.globalAlpha = (dimmed ? 0.12 : 0.45) * (1 - t);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(x, y + 4, 9 + t * 9, 0, Math.PI * 2);
    ctx.stroke();
  } else if (!home) {
    const t = (now * 0.00085) % 1;
    ctx.strokeStyle = dark ? "#38bdf8" : "#0284c7";
    ctx.globalAlpha = (dimmed ? 0.1 : 0.36) * (1 - t * 0.7);
    ctx.lineWidth = 1.1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(x, y, 18 + t * 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

/** The task bubble above a figure, with its stem pointing at them. */
export function drawBubble(ctx, { text, colour, x, y, dark, dimmed }) {
  const p = dark ? PALETTES.dark : PALETTES.light;
  const label = clip(text, 34);
  ctx.save();
  if (dimmed) ctx.globalAlpha = 0.28;
  ctx.font = `500 8.5px ${SANS}`;
  const w = Math.min(180, Math.max(46, ctx.measureText(label).width + 20));
  const h = 18;
  const left = Math.max(8, Math.min(PLAN_W - w, x - w / 2));
  const top = Math.max(6, y - 42);
  ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
  roundRect(ctx, left + 1, top + 2, w, h, 5);
  ctx.fill();
  ctx.fillStyle = p.bubble;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1;
  roundRect(ctx, left, top, w, h, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = colour;
  ctx.fillRect(left + 1, top + 3, 2.5, h - 6);
  const stem = Math.max(left + 8, Math.min(left + w - 8, x));
  ctx.fillStyle = p.bubble;
  ctx.beginPath();
  ctx.moveTo(stem - 4, top + h - 0.5);
  ctx.lineTo(stem, top + h + 4.5);
  ctx.lineTo(stem + 4, top + h - 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = colour;
  ctx.beginPath();
  ctx.moveTo(stem - 4, top + h);
  ctx.lineTo(stem, top + h + 4.5);
  ctx.lineTo(stem + 4, top + h);
  ctx.stroke();
  ctx.fillStyle = p.bubbleText;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, left + w / 2 + 1, top + h / 2 + 0.3, w - 12);
  ctx.restore();
}

/** Point and heading on the quadratic curve a packet travels along. */
function along(from, control, to, t) {
  const u = 1 - t;
  return {
    x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
    y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
    dx: 2 * u * (control.x - from.x) + 2 * t * (to.x - control.x),
    dy: 2 * u * (control.y - from.y) + 2 * t * (to.y - control.y),
  };
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * A packet on its way from one desk to another: a dotted arc, a comet-like
 * trail with an arrowhead, and a tag naming what is being handed over.
 * `at` is the time into the 2.2 s flight.
 */
export function drawPacket(ctx, { from, to, label, colour, at, now, dark }) {
  const p = dark ? PALETTES.dark : PALETTES.light;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return;
  // The arc bows sideways so a packet and its reply do not overlap.
  const lift = Math.min(82, Math.max(24, dist * 0.22));
  const control = { x: (from.x + to.x) / 2 + (-dy / dist) * lift, y: (from.y + to.y) / 2 + (dx / dist) * lift };
  const head = ease(at / 2200);

  ctx.save();
  ctx.strokeStyle = colour;
  ctx.globalAlpha = 0.34;
  ctx.lineWidth = 1.25;
  ctx.setLineDash([4, 4]);
  ctx.lineDashOffset = -(now * 0.025);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.quadraticCurveTo(control.x, control.y, to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.7;
  ctx.fillStyle = colour;
  circle(ctx, from.x, from.y, 2.5);
  circle(ctx, to.x, to.y, 2.5);
  for (let k = 8; k >= 1; k--) {
    const fade = 1 - k / 9;
    const point = along(from, control, to, Math.max(0, head - k * 0.024));
    ctx.globalAlpha = fade * 0.65;
    circle(ctx, point.x, point.y, 1.5 + fade * 2.5);
  }
  const tip = along(from, control, to, head);
  ctx.globalAlpha = 1;
  // Arrowhead at the front of the trail.
  ctx.save();
  ctx.translate(tip.x, tip.y);
  ctx.rotate(Math.atan2(tip.dy, tip.dx));
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(6.5, 0);
  ctx.lineTo(-2.5, -4.2);
  ctx.lineTo(-0.5, 0);
  ctx.lineTo(-2.5, 4.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const text = clip(label, 24);
  ctx.font = `600 8px ${SANS}`;
  const w = ctx.measureText(text).width + 10;
  const left = Math.max(8, Math.min(PLAN_W - w, tip.x - w / 2));
  const top = Math.max(8, tip.y - 21);
  ctx.fillStyle = p.badge;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1;
  roundRect(ctx, left, top, w, 14, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = p.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, left + w / 2, top + 7.3);
  ctx.restore();
}
