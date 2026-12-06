// HUD: KPIs, department list, agent spotlight, activity feed, connection pill,
// toast and the mission modal. UI strings are Vietnamese; names, roles and
// messages are shown exactly as the API sends them.
import { store } from "./store.js";
import { bayTint } from "./office/plan.js";

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const text = (id, value) => {
  const el = $(id);
  if (el && el.textContent !== value) el.textContent = value;
};

export const STATUS_TEXT = {
  idle: "Sẵn sàng",
  planning: "Lập kế hoạch",
  working: "Đang thực thi",
  reviewing: "Đang duyệt",
  blocked: "Bị chặn",
  completed: "Hoàn thành",
};

export const ROOM_CODE = {
  research: "RSCH",
  command: "CMD",
  engineering: "ENG",
  creative: "CRE",
  growth: "MKT",
  qa: "QA",
  operations: "OPS",
};

export const ROOM_ICON = {
  research: "🧠",
  command: "👑",
  engineering: "💻",
  creative: "🎨",
  growth: "📈",
  qa: "🛡️",
  operations: "⚖️",
};

/** The boardroom is scenery, but it still gets a row: one bar step per open mission. */
const BOARDROOM = { id: "boardroom", name: "Phòng Hợp", description: "Nơi các nhiệm vụ được duyệt" };

export const stClass = (status) =>
  Object.hasOwn(STATUS_TEXT, status) ? `st-${status}` : "st-idle";
export const isActive = (agent) => agent?.status && agent.status !== "idle";
export const roomCode = (roomId) => ROOM_CODE[roomId] ?? "—";

const statusText = (status) => STATUS_TEXT[status] ?? status ?? "–";
const pct = (v) => `${Math.round((Number(v) || 0) * 100)}%`;
const clampPct = (v) => Math.max(0, Math.min(100, Number(v) || 0));
const initials = (name) => {
  const parts = String(name ?? "?").trim().split(/\s+/).filter(Boolean);
  // "Nova" -> N, "Tester G7" -> TG.
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return ((parts[0]?.[0] ?? "?") + last).toUpperCase();
};

function fmtTime(unix) {
  const d = new Date((Number(unix) || 0) * 1000);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function fmtUptime(seconds) {
  const t = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return h ? `${h}gi ${String(m).padStart(2, "0")}ph` : `${m}ph ${String(s).padStart(2, "0")}s`;
}

/* ---------- KPIs + footer ---------- */

let lastHealth = null;
let latencyMs = null;

function renderFooter() {
  const d = lastHealth ?? {};
  text(
    "sb-stats",
    `tick ${d.tick ?? "–"} · ${latencyMs != null ? `${latencyMs} ms` : "–"} · ${store.agents.size} agent · ${store.missions.size} mission`,
  );
}

export function renderStats(health) {
  lastHealth = health?.data ?? health ?? {};
  const d = lastHealth;
  const dash = (v) => (v == null ? "–" : String(v));
  text("kpi-agents", dash(d.agents_total));
  text("kpi-agents-sub", d.agents_active != null ? `${d.agents_active} đang làm việc` : "–");
  text("kpi-missions", dash(d.missions_running));
  text("kpi-missions-sub", d.missions_completed != null ? `${d.missions_completed} đã hoàn thành` : "–");
  text("kpi-quality", d.avg_quality != null ? pct(d.avg_quality) : "–");
  text("kpi-quality-sub", "toàn trụ sở");
  text("kpi-engine", d.version ? `v${d.version}` : "–");
  text("kpi-engine-sub", d.uptime_s != null ? `uptime ${fmtUptime(d.uptime_s)}` : "–");
  renderFooter();
}

export function setLatency(ms) {
  latencyMs = Math.round(ms);
  renderFooter();
}

/* ---------- Departments ---------- */

function roomLoad(room) {
  const members = [...store.agents.values()].filter((a) => a.room_id === room.id);
  const working = members.filter(isActive).length;
  return { members: members.length, working };
}

export function renderRooms(onFocus) {
  const list = $("room-list");
  list.innerHTML = "";
  for (const room of [...store.rooms, BOARDROOM]) {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "room-row";
    row.dataset.room = room.id;
    row.title = room.description ?? room.name;
    row.innerHTML = `
      <span class="rr-top">
        <span class="rr-name"><span class="dot" style="background:${esc(bayTint(room.id) ?? room.color)}"></span>${esc(room.name)}</span>
        <span class="rr-n"></span>
      </span>
      <span class="rr-bar"><i></i></span>`;
    row.addEventListener("click", () => onFocus(room.id));
    list.appendChild(row);
  }
  text("rooms-count", `${store.rooms.length + 1} phòng`);
  updateRoomLoad();
}

/** Refresh the working counts and load bars in place (agents change often). */
export function updateRoomLoad() {
  const list = $("room-list");
  for (const row of list.children) {
    const room = store.room(row.dataset.room);
    if (!room && row.dataset.room !== BOARDROOM.id) continue;
    const color = bayTint(row.dataset.room) ?? room?.color ?? "#64748b";
    let working;
    let note;
    let load;
    if (room) {
      const { members, working: busy } = roomLoad(room);
      working = busy;
      note = `${busy}/${members}`;
      load = members ? Math.round((busy / members) * 100) : 0;
    } else {
      working = [...store.missions.values()].filter((m) => m.status !== "completed").length;
      note = `${working} họp`;
      load = Math.min(100, working * 25);
    }
    const n = row.querySelector(".rr-n");
    n.textContent = note;
    n.classList.toggle("on", working > 0);
    const bar = row.querySelector(".rr-bar");
    // Track tinted with the room colour, fill in the room colour.
    bar.style.background = `color-mix(in srgb, ${color} 16%, var(--track))`;
    const fill = bar.querySelector("i");
    fill.style.width = `${load}%`;
    fill.style.background = color;
  }
}

const filterCount = { all: 0, moving: 0, working: 0 };

/** Counts for the filter chips; main.js tallies them from the figures. */
export function setFilterCounts(counts) {
  Object.assign(filterCount, counts);
  for (const key of Object.keys(filterCount)) text(`n-${key}`, String(filterCount[key]));
}

/* ---------- Live feed ---------- */

function feedItem(event) {
  const agent = event.agent_id ? store.agent(event.agent_id) : null;
  const room = agent ? store.room(agent.room_id) : null;
  const li = document.createElement("li");
  li.className = "feed-item";
  if (event.kind === "mission_completed") li.classList.add("done");
  if (event.kind === "qa_flag") li.classList.add("qa");
  if (agent) {
    li.classList.add("clickable");
    li.dataset.agent = agent.id;
  }
  const who = agent?.name ?? (event.mission_id ? "Nhiệm vụ" : "AoT");
  const dot = agent?.color ?? room?.color ?? "#94a3b8";
  li.innerHTML = `
    <div class="fi-top">
      <span class="fi-who"><span class="dot" style="background:${esc(dot)}"></span><b>${esc(who)}</b><span class="mono fi-code">${esc(room ? roomCode(room.id) : "")}</span></span>
      <time>${esc(fmtTime(event.at))}</time>
    </div>
    <p>${esc(event.message)}</p>`;
  return li;
}

export function renderFeed() {
  const ol = $("feed");
  ol.innerHTML = "";
  for (const event of store.feed.slice(0, 40)) ol.appendChild(feedItem(event));
  ol.firstElementChild?.classList.add("latest");
  text("feed-count", String(store.feed.length));
}

export function prependFeed(event) {
  const ol = $("feed");
  ol.firstElementChild?.classList.remove("latest");
  const li = feedItem(event);
  li.classList.add("latest");
  ol.prepend(li);
  while (ol.children.length > 40) ol.lastChild.remove();
  text("feed-count", String(Number($("feed-count").textContent) + 1));
}

/* ---------- Agent spotlight ---------- */

const spot = { index: 0, pinned: null, shown: null, timer: null, onMission: null };

function renderSpotlight() {
  const ids = [...store.agents.keys()];
  const pinned = spot.pinned != null && store.agent(spot.pinned) ? spot.pinned : null;
  let at = pinned ? ids.indexOf(pinned) : spot.index;
  if (at < 0 || at >= ids.length) at = 0;
  spot.index = at;
  const id = ids[at] ?? null;
  spot.shown = id;
  const agent = id ? store.agent(id) : null;

  // On small screens the spotlight is an overlay that only opens when pinned.
  $("spotlight").classList.toggle("pinned", pinned != null);
  $("spot-unpin").hidden = pinned == null;
  text("spot-index", ids.length ? `${at + 1}/${ids.length}` : "0/0");
  $("spot-foot").textContent = pinned
    ? `Đã ghim ${agent?.name ?? ""} — bấm ✕ để quay lại tự xoay`
    : "Nhấn vào nhân vật 3D/2D để xem hồ sơ";

  if (!agent) {
    $("spot-body").innerHTML = '<p class="empty">Chưa có nhân sự AI để hiển thị.</p>';
    return;
  }
  const room = store.room(agent.room_id);
  const missions = [...store.missions.values()].filter(
    (m) => m.lead_agent_id === agent.id || (m.specialist_ids ?? []).includes(agent.id),
  );
  const meter = (cls, label, value) => {
    const v = clampPct(value);
    return `<div class="meter ${cls}"><label><span>${label}</span><span>${Math.round(v)}%</span></label>
      <div class="bar"><i style="width:${v}%"></i></div></div>`;
  };
  $("spot-body").innerHTML = `
    <div class="sp-head">
      <span class="avatar" style="background:${esc(agent.color)}">${esc(initials(agent.name))}<span class="avatar-dot ${stClass(agent.status)}"></span></span>
      <div class="sp-id">
        <div class="sp-name"><h3>${esc(agent.name)}</h3><span class="tag">${esc(room ? roomCode(room.id) : "—")}</span></div>
        <p title="${esc(room?.name ?? "")}">${esc(agent.role)}</p>
      </div>
    </div>
    <div class="sp-chips">
      <span class="chip status ${stClass(agent.status)}"><span class="dot"></span>${esc(statusText(agent.status))}</span>
      <span class="chip">Nhiệm vụ ${missions.length}</span>
      <span class="chip">Tin cậy ${pct(agent.confidence)}</span>
      <span class="chip amber">QA ${pct(agent.quality)}</span>
    </div>
    <div class="sp-task"><b>Đang làm:</b> ${esc(agent.current_task || "Chưa có nhiệm vụ — đang chờ phân công.")}</div>
    <div class="sp-meters">
      ${meter("", "Tiến độ", agent.progress)}
      ${meter("q", "Chất lượng", Number(agent.quality) * 100)}
      ${meter("c", "Độ tin cậy", Number(agent.confidence) * 100)}
    </div>
    ${
      missions.length
        ? `<div class="sp-actions">${missions
            .slice(0, 3)
            .map((m) => `<button type="button" class="chip-btn" data-mission="${esc(m.id)}">📋 ${esc(m.title)}</button>`)
            .join("")}</div>`
        : ""
    }`;
}

function startSpotlightTimer() {
  if (spot.timer) return;
  spot.timer = setInterval(() => {
    if (spot.pinned != null || document.hidden) return;
    const n = store.agents.size;
    if (!n) return;
    spot.index = (spot.index + 1) % n;
    renderSpotlight();
  }, 6000);
}

/** Step the carousel; stepping always releases a pin. */
export function spotlightGo(delta) {
  spot.pinned = null;
  const n = store.agents.size;
  if (!n) return renderSpotlight();
  spot.index = (spot.index + delta + n) % n;
  renderSpotlight();
}

export function spotlightPin(agentId) {
  spot.pinned = agentId;
  renderSpotlight();
}

export function spotlightUnpin() {
  spot.pinned = null;
  renderSpotlight();
}

/** Re-render when the shown agent (or any mission) just changed. */
export function spotlightRefresh(agentId) {
  if (agentId == null || agentId === spot.shown) renderSpotlight();
}

/* ---------- Wiring shared by main ---------- */

let onPick = null;

/** Feed clicks, spotlight pager and auto-rotation. Call once after rooms load. */
export function configure({ onPick: pick, onMission } = {}) {
  onPick = pick ?? null;
  spot.onMission = onMission ?? null;
  $("feed").addEventListener("click", (e) => {
    const li = e.target.closest(".feed-item");
    if (li?.dataset.agent && onPick) onPick(store.agent(li.dataset.agent));
  });
  $("spot-body").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-mission]");
    if (btn && spot.onMission) spot.onMission(btn.dataset.mission);
  });
  $("spot-prev").addEventListener("click", () => spotlightGo(-1));
  $("spot-next").addEventListener("click", () => spotlightGo(1));
  $("spot-unpin").addEventListener("click", () => onPick?.(null));
  startSpotlightTimer();
}

export function setConn(state) {
  $("conn").dataset.state = state;
  text(
    "conn-text",
    state === "live" ? "Live" : state === "down" ? "Kết nối lại…" : "Đang kết nối",
  );
}

let toastTimer = null;
export function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 4000);
}

/* ---------- Mission modal ---------- */

/** Wire the "Gán nhiệm vụ" modal around a submit callback. */
export function wireModal(onSubmit) {
  const modal = $("modal");
  const form = $("mission-form");
  const select = $("mission-room");
  let lastFocus = null;

  for (const room of store.rooms) {
    const opt = document.createElement("option");
    opt.value = room.id;
    opt.textContent = room.name;
    select.appendChild(opt);
  }

  const open = () => {
    lastFocus = document.activeElement;
    $("form-error").hidden = true;
    modal.hidden = false;
    form.elements.title.focus();
  };
  const close = () => {
    if (modal.hidden) return;
    modal.hidden = true;
    lastFocus?.focus?.();
  };

  $("btn-mission").addEventListener("click", () => open());
  $("modal-cancel").addEventListener("click", close);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const payload = {
      title: String(data.get("title") ?? "").trim(),
      description: String(data.get("description") ?? "").trim(),
      priority: String(data.get("priority") ?? "Normal"),
    };
    const deadline = String(data.get("deadline") ?? "");
    if (deadline) payload.deadline = deadline;
    const roomId = String(data.get("room_id") ?? "");
    if (roomId) payload.room_id = roomId;

    const err = $("form-error");
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    try {
      await onSubmit(payload);
      form.reset();
      close();
    } catch (ex) {
      err.textContent = ex?.message ?? "Không gán được nhiệm vụ. Vui lòng thử lại.";
      err.hidden = false;
    } finally {
      submit.disabled = false;
    }
  });
}
