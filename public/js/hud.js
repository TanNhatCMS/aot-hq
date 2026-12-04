// HUD: counters, room list, activity feed, agent drawer, toast, mission modal.
import { store } from "./store.js";

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function fmtTime(unix) {
  try {
    return new Date(unix * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  } catch {
    return "";
  }
}

export function renderStats(health) {
  const d = health?.data ?? health ?? {};
  $("stat-agents-active").textContent = d.agents_active ?? "–";
  $("stat-agents-total").textContent = `/ ${d.agents_total ?? "–"}`;
  $("stat-missions-running").textContent = d.missions_running ?? "–";
  $("stat-missions-done").textContent = d.missions_completed ?? "–";
  $("stat-quality").textContent =
    d.avg_quality != null ? `${Math.round(d.avg_quality * 100)}%` : "–";
  $("stat-tick").textContent = d.tick ?? "–";
}

export function setLatency(ms) {
  $("stat-latency").textContent = `${Math.round(ms)} ms`;
}

export function renderRooms(onFocus) {
  const ul = $("room-list");
  ul.innerHTML = store.rooms
    .map((room) => {
      const count = [...store.agents.values()].filter((a) => a.room_id === room.id).length;
      return `<li><button type="button" data-room="${esc(room.id)}">
        <span class="dot" style="background:${esc(room.color)}"></span>
        ${esc(room.name)}<span class="count">${count} agent${count === 1 ? "" : "s"}</span>
      </button></li>`;
    })
    .join("");
  ul.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => onFocus(b.dataset.room)),
  );
}

function feedItem(event) {
  const cls = event.kind === "qa_flag" ? "qa" : event.kind === "mission_completed" ? "done" : "";
  const li = document.createElement("li");
  if (cls) li.className = cls;
  li.innerHTML = `<time>${esc(fmtTime(event.at))}</time>${esc(event.message)}`;
  return li;
}

export function renderFeed() {
  const ol = $("feed");
  ol.innerHTML = "";
  for (const event of store.feed.slice(0, 30)) ol.appendChild(feedItem(event));
}

export function prependFeed(event) {
  const ol = $("feed");
  ol.prepend(feedItem(event));
  while (ol.children.length > 30) ol.lastChild.remove();
}

export function openDrawer(agent) {
  const room = store.room(agent.room_id);
  const body = $("drawer-body");
  const pct = (v) => `${Math.round(v * 100)}%`;
  body.innerHTML = `
    <div class="agent-head">
      <span class="avatar" style="background:${esc(agent.color)}">${esc(agent.name[0] ?? "?")}</span>
      <div><h3>${esc(agent.name)}</h3><p>${esc(agent.role)}</p></div>
    </div>
    <span class="status-pill ${esc(agent.status)}">${esc(agent.status)}</span>
    <div class="meter"><label><span>Progress</span><span>${agent.progress}%</span></label>
      <div class="bar"><i style="width:${agent.progress}%"></i></div></div>
    <div class="meter"><label><span>Quality</span><span>${pct(agent.quality)}</span></label>
      <div class="bar"><i style="width:${Math.round(agent.quality * 100)}%"></i></div></div>
    <div class="meter"><label><span>Confidence</span><span>${pct(agent.confidence)}</span></label>
      <div class="bar"><i style="width:${Math.round(agent.confidence * 100)}%"></i></div></div>
    <dl>
      <div><dt>Department</dt><dd>${esc(room?.name ?? agent.room_id)}</dd></div>
      <div><dt>Current task</dt><dd>${esc(agent.current_task ?? "—")}</dd></div>
      <div><dt>Agent ID</dt><dd>${esc(agent.id)}</dd></div>
    </dl>`;
  $("drawer").hidden = false;
}

export function closeDrawer() {
  $("drawer").hidden = true;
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

export function setConn(state) {
  const el = $("conn");
  el.dataset.state = state;
  $("conn-text").textContent =
    state === "live" ? "Live" : state === "down" ? "Reconnecting…" : "Connecting…";
}

export function wireModal(onSubmit) {
  const modal = $("modal");
  const open = () => {
    modal.hidden = false;
    $("form-error").hidden = true;
  };
  const close = () => {
    modal.hidden = true;
  };
  $("btn-mission").addEventListener("click", open);
  $("modal-cancel").addEventListener("click", close);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
  $("mission-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = new FormData(e.target);
    const payload = {
      title: String(form.get("title") ?? "").trim(),
      description: String(form.get("description") ?? "").trim(),
      priority: String(form.get("priority") ?? "Normal"),
    };
    const deadline = String(form.get("deadline") ?? "");
    if (deadline) payload.deadline = deadline;
    const room = String(form.get("room_id") ?? "");
    if (room) payload.room_id = room;
    const err = $("form-error");
    try {
      const room_id = await onSubmit(payload);
      close();
      e.target.reset();
      return room_id;
    } catch (ex) {
      err.textContent = ex?.message ?? "Could not assign the mission. Please try again.";
      err.hidden = false;
      return null;
    }
  });
  // Fill the department select from rooms.
  const select = $("mission-room");
  for (const room of store.rooms) {
    const opt = document.createElement("option");
    opt.value = room.id;
    opt.textContent = room.name;
    select.appendChild(opt);
  }
}
