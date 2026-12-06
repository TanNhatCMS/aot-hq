// AoT bootstrap: loading screen -> office snapshot -> 3D scene with DOM
// labels (or the 2D map) -> live SSE stream -> HUD, toolbar, mission modal.
import { OfficeScene } from "./scene.js";
import { SceneLabels } from "./labels.js";
import { createMap } from "./fallback2d.js";
import { SSEClient } from "./sse.js";
import { store } from "./store.js";
import * as hud from "./hud.js";
import { bayOf } from "./office/plan.js";
import { isOffline, isWorking } from "./agents.js";

const $ = (id) => document.getElementById(id);
const HINT_3D = "Kéo trái: Xoay 3D · Shift/Chuột phải: Di chuyển · Cuộn: Zoom";
const HINT_2D = "Sơ đồ 2D · Kéo: Di chuyển · Cuộn: Zoom · Bấm phòng: chọn phòng · Bấm agent: hồ sơ";

function setLoad(pct, step) {
  $("load-fill").style.width = `${pct}%`;
  $("load-step").textContent = step;
}

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(
      window.WebGLRenderingContext &&
      (c.getContext("webgl2") || c.getContext("webgl"))
    );
  } catch {
    return false;
  }
}

async function fetchJSON(url) {
  const t0 = performance.now();
  const res = await fetch(url);
  const ms = performance.now() - t0;
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return { data: await res.json(), ms };
}

async function refreshSnapshot() {
  const [{ data: office }, { data: agents }, { data: missions }] = await Promise.all([
    fetchJSON("/api/office"),
    fetchJSON("/api/agents"),
    fetchJSON("/api/missions"),
  ]);
  store.setRooms(office.data.rooms);
  store.setSnapshot({ agents: agents.data, missions: missions.data, feed: store.feed });
}

/* ---------- View state shared by the 3D scene and the 2D map ---------- */

let scene = null;
let labels = null;
let map = null;
let mode = "3d";
let filter = "all";
let followId = null; // agent the camera is glued to
let pinnedId = null; // agent shown in the spotlight
let selectedRoomId = null; // a room id, or "boardroom"
let lightTouched = false; // user picked a lighting mood; theme no longer drives it

const allAgents = () => [...store.agents.values()];

function renderVpInfo() {
  const room = selectedRoomId ? store.room(selectedRoomId) : null;
  const boardroom = selectedRoomId === "boardroom";
  const members = room ? allAgents().filter((a) => a.room_id === room.id) : allAgents();
  const active = members.filter((a) => a.status !== "idle").length;
  const place = room?.name ?? (boardroom ? "Phòng Hợp" : null);
  $("vp-title").textContent = place ?? (mode === "3d" ? "AoT 3D HQ" : "AoT 2D");
  // The boardroom has no staff of its own; it is busy with the open missions.
  $("vp-status").textContent = boardroom
    ? `${[...store.missions.values()].filter((m) => m.status !== "completed").length} nhiệm vụ đang mở`
    : `${active} đang hoạt động · ${members.length} AI`;
}

function setViewChips() {
  const preset = scene?.rig.preset ?? "overview";
  $("btn-home").classList.toggle("active", preset === "overview");
  $("btn-ceo").classList.toggle("active", preset === "ceo");
  $("btn-boardroom").classList.toggle("active", preset === "boardroom");
  $("btn-follow").classList.toggle("active", preset === "follow");
  $("btn-spin").classList.toggle("active", preset === "orbit");
  $("btn-follow").disabled = !pinnedId;
}

/** "Di chuyển & Họp" counts figures walking or away from their desk. */
function updateFilterCounts() {
  const agents = allAgents();
  let moving = 0;
  let working = 0;
  for (const agent of agents) {
    if (isOffline(agent)) continue;
    if (isWorking(agent)) working++;
    const state = scene?.agents.meshes.get(agent.id);
    if (state ? state.walking || !state.atDesk : agent.x !== agent.home_x || agent.z !== agent.home_z) moving++;
  }
  hud.setFilterCounts({ all: agents.length, moving, working });
}

function setFilter(next) {
  filter = next;
  document
    .querySelectorAll("[data-filter]")
    .forEach((b) => b.classList.toggle("active", b.dataset.filter === next));
  if (labels) labels.filter = next;
  scene?.setFilter(next);
  map?.setFilter(next);
}

function setLighting(name, touched = true) {
  lightTouched = touched;
  scene?.setLighting(name);
  map?.setLighting(name);
  document
    .querySelectorAll("[data-light]")
    .forEach((b) => b.classList.toggle("active", b.dataset.light === name));
}

function applyTheme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  $("icon-sun").hidden = !dark;
  $("icon-moon").hidden = dark;
  $("theme-label").textContent = dark ? "Sáng" : "Tối";
  document.querySelector('meta[name="theme-color"]').content = dark ? "#090a0c" : "#f8fafc";
  try {
    localStorage.setItem("aot-theme", dark ? "dark" : "light");
  } catch {
    /* private mode: the choice just won't persist */
  }
  scene?.setMood(dark ? "dark" : "daylight");
  map?.setDark(dark);
  // Until the user picks a lighting mood, the scene follows the UI theme.
  if (!lightTouched) setLighting(dark ? "night" : "day", false);
}

function setView(view) {
  mode = view === "3d" && scene ? "3d" : "2d";
  const is3d = mode === "3d";
  document
    .querySelectorAll(".seg-btn")
    .forEach((b) => b.classList.toggle("active", b.dataset.view === mode));
  $("viewport").classList.toggle("is-3d", is3d);
  $("scene").hidden = !is3d;
  $("labels").hidden = !is3d;
  $("map2d").hidden = is3d;
  $("scene-hint").textContent = is3d ? HINT_3D : HINT_2D;
  map?.setVisible(!is3d);
  if (scene) {
    if (is3d) {
      scene.resume();
      scene.resize();
    } else {
      scene.pause();
    }
  }
  renderVpInfo();
}

/* ---------- Camera actions ---------- */

function stopFollow() {
  if (!followId) return;
  followId = null;
  scene?.setFollowAgent(null);
  setViewChips();
}

function setSpin(on) {
  if (!scene) return;
  if (on) {
    stopFollow();
    selectedRoomId = null;
    map?.setSelected(null);
  }
  scene.setSpin(on);
  renderVpInfo();
  setViewChips();
}

function goHome() {
  stopFollow();
  selectedRoomId = null;
  map?.setSelected(null);
  scene?.resetView();
  map?.fit();
  renderVpInfo();
  setViewChips();
}

/** One of the camera presets that are not tied to a room or an agent. */
function viewPreset(name) {
  stopFollow();
  selectedRoomId = null;
  map?.setSelected(null);
  scene?.viewPreset(name);
  renderVpInfo();
  setViewChips();
}

function focusRoom(roomId) {
  const bay = bayOf(roomId);
  if (!bay) return;
  stopFollow();
  selectedRoomId = roomId;
  const room = store.room(roomId);
  if (room) scene?.focusRoom(room);
  else scene?.focusBay(bay);
  map?.setSelected(roomId);
  renderVpInfo();
  setViewChips();
}

/** Spotlight an agent and fly to it; `null` releases the pin. */
function pickAgent(agent) {
  if (!agent) return clearPin();
  if (followId && followId !== agent.id) stopFollow();
  pinnedId = agent.id;
  hud.spotlightPin(agent.id);
  scene?.setPinned(agent.id);
  if (labels) labels.pinnedId = agent.id;
  map?.setPinned(agent.id);
  if (followId !== agent.id) scene?.focusAgent(agent);
  setViewChips();
}

function clearPin() {
  pinnedId = null;
  hud.spotlightUnpin();
  scene?.setPinned(null);
  if (labels) labels.pinnedId = null;
  map?.setPinned(null);
  if (followId) stopFollow();
  setViewChips();
}

function toggleFollow() {
  if (followId) return stopFollow();
  const agent = pinnedId ? store.agent(pinnedId) : null;
  if (!agent || !scene) return;
  followId = agent.id;
  selectedRoomId = null;
  map?.setSelected(null);
  scene.setFollowAgent(agent.id);
  scene.viewPreset("follow", scene.agents.meshes.get(agent.id)?.anchor);
  renderVpInfo();
  setViewChips();
}

function focusMission(missionId) {
  const mission = store.missions.get(missionId);
  const room = mission ? store.room(mission.room_id) : null;
  if (room) focusRoom(room.id);
}

/* ---------- Boot ---------- */

async function main() {
  setLoad(12, "Đang tải dữ liệu trụ sở…");
  try {
    await refreshSnapshot();
  } catch (err) {
    console.error(err);
    setLoad(100, "Không kết nối được máy chủ — ứng dụng có đang chạy không?");
    return;
  }

  hud.renderRooms(focusRoom);
  hud.renderFeed();
  hud.setFilterCounts({ all: store.agents.size, moving: 0, working: 0 });
  hud.configure({
    onPick: (agent) => pickAgent(agent),
    onMission: focusMission,
  });

  setLoad(38, "Đang dựng văn phòng 3D…");
  const canvas = $("scene");
  if (webglAvailable()) {
    try {
      scene = new OfficeScene(canvas, {
        onRoomClick: (room) => focusRoom(room.id),
        onAgentClick: (agent) => pickAgent(agent),
        onFrame: (camera) =>
          labels?.update(camera, scene.agents.meshes, {
            near: scene.isNear(),
            close: scene.isClose(),
            focus: scene.focusId,
            hovered: scene.agents.hovered,
          }),
        onInteract: () => {
          // The user took the camera back; stop the turntable.
          if (scene.spinning) setSpin(false);
        },
      });
      await scene.ready;
      labels = new SceneLabels($("labels"), {
        onRoomClick: (bay) => focusRoom(bay.id),
        onAgentClick: (agent) => pickAgent(agent),
      });
      labels.syncAgents(allAgents());
      scene.start();
    } catch (err) {
      console.error("3D init failed, falling back to the 2D map", err);
      scene?.dispose();
      scene = null;
    }
  }
  map = createMap($("map2d"), {
    onAgentClick: (agent) => pickAgent(agent),
    onRoomClick: (roomId) => focusRoom(roomId),
    scene,
    onZoom: (zoom) => {
      $("zoom-pct").textContent = `${Math.round(zoom * 100)}%`;
    },
  });
  if (!scene) {
    document.querySelector('[data-view="3d"]').disabled = true;
    hud.toast("Trình duyệt này không hỗ trợ 3D — đang hiển thị sơ đồ 2D.");
  }
  setView(scene ? "3d" : "2d");
  applyTheme(document.documentElement.classList.contains("dark"));
  updateFilterCounts();

  // Keep the figures, the labels and the map in step with the store.
  store.subscribe((kind, payload) => {
    if (kind === "agent" || kind === "snapshot") {
      const agents = allAgents();
      scene?.agents.sync(agents, { liveId: kind === "agent" ? payload?.id : null });
      labels?.syncAgents(agents);
      map?.sync(agents);
      hud.updateRoomLoad();
      updateFilterCounts();
      renderVpInfo();
      if (kind === "snapshot") {
        hud.renderFeed();
        hud.spotlightRefresh(null);
        if (pinnedId && !store.agent(pinnedId)) clearPin();
        if (followId && !store.agent(followId)) stopFollow();
      } else {
        hud.spotlightRefresh(payload?.id);
      }
    }
    if (kind === "mission") {
      hud.spotlightRefresh(null);
      hud.updateRoomLoad();
    }
    if (kind === "feed") hud.prependFeed(payload);
  });
  // Walking figures change the "Di chuyển" count between store updates.
  setInterval(() => {
    if (!document.hidden && scene) updateFilterCounts();
  }, 500);

  setLoad(62, "Đang kết nối luồng trực tiếp…");
  const sse = new SSEClient(
    "/api/events",
    {
      snapshot: (d) => store.setSnapshot(d),
      "agent-updated": (d) => store.upsertAgent(d.agent),
      "mission-updated": (d) => store.upsertMission(d.mission),
      feed: (d) => store.pushFeed(d.event),
      system: (d) => hud.toast(d.message),
    },
    (state) => hud.setConn(state),
  );
  sse.connect();

  // Health polling (KPIs, tick + latency); the stream carries everything else.
  async function pollHealth() {
    try {
      const { data, ms } = await fetchJSON("/api/health");
      hud.renderStats(data);
      hud.setLatency(ms);
    } catch (err) {
      console.error("health poll failed", err);
    }
  }
  await pollHealth();
  setInterval(pollHealth, 5000);
  hud.spotlightRefresh(null);

  /* ---------- Toolbar wiring ---------- */

  $("btn-reset-demo").addEventListener("click", async () => {
    try {
      await fetch("/api/demo/reset", { method: "POST" });
      // Reconnect the stream: the fresh snapshot carries the seed feed.
      sse.reconnect();
      await refreshSnapshot();
      hud.toast("Đã đặt lại mô phỏng về trạng thái ban đầu.");
    } catch (err) {
      console.error(err);
      hud.toast("Đặt lại thất bại — vui lòng thử lại.");
    }
  });

  $("btn-theme").addEventListener("click", () =>
    applyTheme(!document.documentElement.classList.contains("dark")),
  );
  document.querySelectorAll("[data-light]").forEach((btn) =>
    btn.addEventListener("click", () => setLighting(btn.dataset.light)),
  );

  document.querySelectorAll(".seg-btn").forEach((btn) =>
    btn.addEventListener("click", () => setView(btn.dataset.view)),
  );
  document.querySelectorAll("[data-filter]").forEach((btn) =>
    btn.addEventListener("click", () => setFilter(btn.dataset.filter)),
  );

  $("btn-home").addEventListener("click", goHome);
  $("btn-reset-cam").addEventListener("click", goHome);
  $("btn-ceo").addEventListener("click", () => viewPreset("ceo"));
  $("btn-boardroom").addEventListener("click", () => viewPreset("boardroom"));
  $("btn-follow").addEventListener("click", toggleFollow);
  $("btn-spin").addEventListener("click", () => setSpin(!scene?.spinning));
  $("zoom-in").addEventListener("click", () => (mode === "3d" ? scene?.zoomBy(0.8) : map?.zoomBy(1 / 1.18)));
  $("zoom-out").addEventListener("click", () => (mode === "3d" ? scene?.zoomBy(1.25) : map?.zoomBy(1.18)));

  hud.wireModal(async (payload) => {
    const res = await fetch("/api/missions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      let msg = `Nhiệm vụ bị từ chối (${res.status}).`;
      try {
        const body = await res.json();
        if (body?.message) msg = body.message;
        else if (body?.errors) msg = Object.values(body.errors).flat().join(" ");
      } catch {
        /* keep the default message */
      }
      throw new Error(msg);
    }
    const created = await res.json();
    const room = store.room(created.data.room_id);
    hud.toast(`Đã giao nhiệm vụ cho ${room?.name ?? created.data.room_id ?? "AoT"}.`);
    if (room) focusRoom(room.id);
  });

  setLoad(100, "Trực tiếp.");
  $("loading").remove();
  $("app").hidden = false;
  // The canvas had no layout while #app was hidden, so size it now.
  scene?.resize();
  renderVpInfo();

  // Debug hooks (read-only inspection from DevTools).
  window.__aotScene = scene;
  window.__aotMap = map;
  window.__aotStore = store;
}

main();
