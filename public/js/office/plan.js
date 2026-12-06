// Floor plan of the AoT headquarters: a 1000 × 650 sheet (one unit is one plan
// pixel) with eight bays — the seven AoT departments around a boardroom in the
// middle. The 3D office, the 2D map and the HUD all read this one file.
export const PLAN_W = 1000;
export const PLAN_H = 650;
export const FLOOR_Y = 1.12; // props stand on the parquet
export const WALK_SPEED = 148; // plan units per second

/** Plan pixel -> world x / z (the origin is the middle of the sheet). */
export const toX = (px) => px - PLAN_W / 2;
export const toZ = (py) => py - PLAN_H / 2;

/**
 * The bays. `id` is the AoT room for the seven departments; the boardroom is
 * scenery only (`decor`). `accent` lights the signs and the focus frame,
 * `gradient`/`icon`/`short` make the floating pill.
 */
export const BAYS = [
  {
    id: "command", x: 350, y: 20, width: 300, height: 165,
    accent: "#f59e0b", icon: "👑", short: "Chỉ Huy", gradient: ["#f59e0b", "#d97706"],
    sign: { title: "AoT · CHỈ HUY", sub: "ATLAS · ORCHESTRATION", w: 88, h: 24, at: [500, 66, 26.5] },
    marble: true,
  },
  {
    id: "engineering", x: 20, y: 20, width: 315, height: 205,
    accent: "#38bdf8", icon: "💻", short: "Kỹ Thuật", gradient: ["#2563eb", "#0284c9"],
    sign: { title: "KỸ THUẬT · CORE", sub: "LARAVEL · RUST · SRE", w: 86, h: 22, at: [178, 66, 26.5] },
  },
  {
    id: "creative", x: 665, y: 20, width: 315, height: 205,
    accent: "#f43f5e", icon: "🎨", short: "Sáng Tạo", gradient: ["#8b5cf6", "#6d28d9"],
    sign: { title: "SÁNG TẠO & UX", sub: "STORY · DESIGN · CRAFT", w: 84, h: 22, at: [824, 66, 26.5] },
  },
  {
    id: "boardroom", x: 350, y: 205, width: 300, height: 220, decor: true,
    accent: "#e11d48", icon: "🏛️", short: "Phòng Họp", gradient: ["#3b82f6", "#1d4ed8"],
    marble: true,
  },
  {
    id: "growth", x: 20, y: 240, width: 315, height: 205,
    accent: "#f97316", icon: "📈", short: "Tăng Trưởng", gradient: ["#f43f5e", "#e11d48"],
    sign: { title: "TĂNG TRƯỞNG · B2B", sub: "GTM · CONTENT · SEO", w: 84, h: 22, at: [26.5, 66, 344], rot: Math.PI / 2 },
  },
  {
    id: "research", x: 665, y: 240, width: 315, height: 205,
    accent: "#a855f7", icon: "🧠", short: "Nghiên Cứu", gradient: ["#14b8a6", "#0d9488"],
    sign: { title: "NGHIÊN CỨU & AI", sub: "SIGNALS · MARKET TRUTH", w: 82, h: 22, at: [826, 68, 246.5] },
  },
  {
    id: "operations", x: 20, y: 460, width: 470, height: 170,
    accent: "#14b8a6", icon: "⚖️", short: "Vận Hành", gradient: ["#10b981", "#059669"],
    sign: { title: "VẬN HÀNH · OPS", sub: "LOGISTICS · FINOPS · SOP", w: 84, h: 22, at: [26.5, 66, 546], rot: Math.PI / 2 },
  },
  {
    id: "qa", x: 510, y: 460, width: 470, height: 170,
    accent: "#10b981", icon: "🛡️", short: "Kiểm Định QA", gradient: ["#0ea5e9", "#0369a1"],
    sign: { title: "KIỂM ĐỊNH QA", sub: "TRUTH GUARD · QA LOOP", w: 86, h: 22, at: [815, 68, 466.5] },
  },
];

const BAY_BY_ID = new Map(BAYS.map((bay) => [bay.id, bay]));
export const bayOf = (roomId) => BAY_BY_ID.get(roomId);
/** The colour a department wears in lists and bars: the dark end of its pill. */
export const bayTint = (roomId) => BAY_BY_ID.get(roomId)?.gradient[1] ?? null;
export const departmentBays = () => BAYS.filter((bay) => !bay.decor);

/** Where each bay's floating pill is anchored, in plan pixels. */
export const PILL_ANCHOR = {
  command: [500, 42],
  engineering: [175, 56],
  creative: [825, 56],
  boardroom: [500, 232],
  growth: [175, 274],
  research: [825, 274],
  operations: [245, 492],
  qa: [755, 492],
};

/**
 * Doorways cut into the glass partitions (position, orientation, width).
 * The middle boardroom opens on all four sides.
 */
export const DOORS = [
  { bay: "command", x: 500, y: 185, horizontal: true, width: 42 },
  { bay: "command", x: 350, y: 115, horizontal: false, width: 28 },
  { bay: "command", x: 650, y: 115, horizontal: false, width: 28 },
  { bay: "engineering", x: 335, y: 115, horizontal: false, width: 32 },
  { bay: "creative", x: 665, y: 115, horizontal: false, width: 32 },
  { bay: "boardroom", x: 500, y: 205, horizontal: true, width: 44 },
  { bay: "boardroom", x: 350, y: 315, horizontal: false, width: 32 },
  { bay: "boardroom", x: 650, y: 315, horizontal: false, width: 32 },
  { bay: "boardroom", x: 500, y: 425, horizontal: true, width: 44 },
  { bay: "growth", x: 335, y: 315, horizontal: false, width: 32 },
  { bay: "research", x: 665, y: 315, horizontal: false, width: 32 },
  { bay: "operations", x: 342, y: 460, horizontal: true, width: 36 },
  { bay: "operations", x: 440, y: 460, horizontal: true, width: 32 },
  { bay: "qa", x: 560, y: 460, horizontal: true, width: 32 },
  { bay: "qa", x: 658, y: 460, horizontal: true, width: 36 },
];

/**
 * Ceiling spot pools: the three focal bays are lit warmer and brighter.
 * `cool` marks the pools that turn blue on the night shift.
 */
export const LIGHT_POOLS = [
  { x: 500, y: 220, y3d: 72, focal: true },
  { x: 500, y: 95, y3d: 72, focal: true },
  { x: 500, y: 326, y3d: 76, focal: true },
  { x: 175, y: 125, y3d: 68, cool: true },
  { x: 825, y: 125, y3d: 68 },
  { x: 175, y: 345, y3d: 68 },
  { x: 825, y: 345, y3d: 68, cool: true },
  { x: 240, y: 545, y3d: 68 },
  { x: 750, y: 545, y3d: 68, cool: true },
];

/**
 * Desks in plan pixels plus the character's badge (`accessory`) and the short
 * code shown next to the name. Each agent keeps its own place in its bay
 * (top-left, top-right, bottom-left, bottom-right as seeded by the server);
 * leads sit at the bay's main desk.
 */
export const DESKS = {
  atlas: { x: 500, y: 92, accessory: "crown", code: "CMD-CORE", chief: true },
  forge: { x: 105, y: 102, accessory: "hardhat", code: "ENG-FORGE" },
  orbit: { x: 250, y: 102, accessory: "glasses", code: "ENG-ORBIT" },
  bolt: { x: 250, y: 182, accessory: "headset", code: "ENG-BOLT" },
  pixel: { x: 822, y: 100, accessory: "pen", code: "CRE-PIXEL" },
  harper: { x: 740, y: 178, accessory: "pen", code: "CRE-HARPER" },
  lumen: { x: 822, y: 178, accessory: "pen", code: "CRE-LUMEN" },
  echo: { x: 904, y: 178, accessory: "megaphone", code: "CRE-ECHO" },
  pulse: { x: 105, y: 322, accessory: "chart", code: "GRW-PULSE" },
  metric: { x: 250, y: 322, accessory: "chart", code: "GRW-METRIC" },
  beacon: { x: 250, y: 402, accessory: "megaphone", code: "GRW-BEACON" },
  nova: { x: 822, y: 320, accessory: "microscope", code: "RSC-NOVA" },
  sage: { x: 904, y: 398, accessory: "glasses", code: "RSC-SAGE" },
  quill: { x: 740, y: 398, accessory: "pen", code: "RSC-QUILL" },
  relay: { x: 86, y: 562, accessory: "briefcase", code: "OPS-RELAY" },
  compass: { x: 198, y: 562, accessory: "headset", code: "OPS-COMPASS" },
  sentinel: { x: 605, y: 562, accessory: "shield", code: "QA-SENTINEL" },
  vigil: { x: 745, y: 562, accessory: "shield", code: "QA-VIGIL" },
};

/**
 * Workstations nobody sits at. The floor is laid out for a larger roster, so
 * these desks stay furnished (monitor asleep) to keep the picture complete.
 */
export const VACANT_DESKS = [
  { bay: "command", x: 412, y: 146 },
  { bay: "command", x: 588, y: 146 },
  { bay: "engineering", x: 105, y: 182 },
  { bay: "growth", x: 105, y: 402 },
  { bay: "operations", x: 310, y: 562 },
  { bay: "operations", x: 422, y: 562 },
  { bay: "qa", x: 885, y: 562 },
];

const ACCESSORIES = ["glasses", "headset", "shield", "chart", "pen", "briefcase"];

/**
 * Where an idle agent stands while the server has it strolling: the offset
 * from its home desk (server units) is magnified into a spot in front of the
 * desk and kept inside the bay. Leads stay at their desk.
 */
export function strollSpot(desk, offsetX, offsetZ) {
  const bay = desk.bay;
  return {
    x: desk.x + offsetX * 18,
    y: clamp(desk.y + 16 + Math.abs(offsetZ) * 12, bay.y + 16, bay.y + bay.height - 16),
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Desk of an agent; unknown agents get a deterministic spot in their bay. */
export function deskOf(agent) {
  const known = DESKS[agent.id];
  const bay = bayOf(agent.room_id) ?? BAYS[0];
  if (known) return { ...known, bay };
  const h = hash(agent.id);
  return {
    x: bay.x + 60 + (h % 5) * ((bay.width - 120) / 4),
    y: bay.y + bay.height * (0.5 + ((h >>> 8) % 2) * 0.3),
    accessory: ACCESSORIES[(h >>> 4) % ACCESSORIES.length],
    code: agent.name.slice(0, 8).toUpperCase(),
    bay,
  };
}

/** FNV-1a, used to derive every "random" look of a character from its id. */
export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Screen shown on a bay's monitors. */
export function screenOf(bayId) {
  switch (bayId) {
    case "command": return "ceo";
    case "engineering": return "code";
    case "creative": return "design";
    case "growth": return "analytics";
    case "research": return "analytics";
    case "operations": return "ops";
    case "qa": return "ops";
    default: return "analytics";
  }
}
