// AoT bootstrap: loading screen -> fetch office snapshot -> 3D scene (or 2D
// fallback) -> live SSE stream -> HUD + mission modal.
import { OfficeScene } from "./scene.js";
import { renderMap2D } from "./fallback2d.js";
import { SSEClient } from "./sse.js";
import { store } from "./store.js";
import {
  closeDrawer,
  openDrawer,
  prependFeed,
  renderFeed,
  renderRooms,
  renderStats,
  setConn,
  setLatency,
  toast,
  wireModal,
} from "./hud.js";

const $ = (id) => document.getElementById(id);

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
  return office.data;
}

async function main() {
  setLoad(12, "Loading headquarters data…");
  let office;
  try {
    office = await refreshSnapshot();
  } catch (err) {
    console.error(err);
    setLoad(100, "Could not reach the server. Is the app running?");
    return;
  }

  renderRooms((roomId) => {
    const room = store.room(roomId);
    if (room) scene?.focusRoom(room);
  });
  renderFeed();

  setLoad(38, "Building the 3D office…");
  let scene = null;
  const canvas = $("scene");
  if (webglAvailable()) {
    try {
      scene = new OfficeScene(canvas, {
        onRoomClick: (room) => scene.focusRoom(room),
        onAgentClick: (agent) => {
          openDrawer(agent);
          scene.focusAgent(agent);
        },
      });
      scene.start();
      // Debug hook (read-only inspection from DevTools).
      window.__aotScene = scene;
      window.__aotStore = store;
    } catch (err) {
      console.error("3D init failed, falling back to 2D map", err);
      scene = null;
    }
  }
  if (!scene) {
    canvas.hidden = true;
    const map = $("map2d");
    map.hidden = false;
    $("scene-hint").textContent =
      "2D tactical map · Click a room to focus · Click an agent for detail";
    renderMap2D(map, { onAgentClick: (agent) => openDrawer(agent) });
    toast("3D is unavailable here — showing the 2D tactical map.");
  }

  // Keep the 3D figures and the 2D map in step with the store.
  store.subscribe((kind, payload) => {
    if (kind === "agent" && scene) scene.agents.sync([...store.agents.values()]);
    if (kind === "feed") prependFeed(payload);
    if (kind === "snapshot") {
      if (scene) scene.agents.sync([...store.agents.values()]);
      renderFeed();
      renderRooms((roomId) => {
        const room = store.room(roomId);
        if (room) scene?.focusRoom(room);
      });
    }
  });

  setLoad(62, "Connecting the live stream…");
  const sse = new SSEClient(
    "/api/events",
    {
      snapshot: (d) => store.setSnapshot(d),
      "agent-updated": (d) => store.upsertAgent(d.agent),
      "mission-updated": (d) => store.upsertMission(d.mission),
      feed: (d) => store.pushFeed(d.event),
      system: (d) => toast(d.message),
    },
    (state) => setConn(state),
  );
  sse.connect();

  // Health polling (tick + latency); the stream carries everything else.
  async function pollHealth() {
    try {
      const { data, ms } = await fetchJSON("/api/health");
      renderStats(data);
      setLatency(ms);
    } catch (err) {
      console.error("health poll failed", err);
    }
  }
  await pollHealth();
  setInterval(pollHealth, 5000);

  // Top bar wiring.
  $("btn-reset-cam").addEventListener("click", () => scene?.resetView());
  $("btn-reset-demo").addEventListener("click", async () => {
    try {
      await fetch("/api/demo/reset", { method: "POST" });
      // Reconnect the stream: the fresh snapshot carries the seed feed.
      sse.reconnect();
      await refreshSnapshot();
      renderFeed();
      toast("Simulation reset to its default state.");
    } catch (err) {
      console.error(err);
      toast("Reset failed — please try again.");
    }
  });
  document.querySelectorAll(".theme-switch button").forEach((btn) => {
    btn.addEventListener("click", () => {
      document
        .querySelectorAll(".theme-switch button")
        .forEach((b) => b.classList.toggle("active", b === btn));
      scene?.setTheme(btn.dataset.theme);
    });
  });
  $("drawer-close").addEventListener("click", closeDrawer);

  wireModal(async (payload) => {
    const res = await fetch("/api/missions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      let msg = `Mission rejected (${res.status}).`;
      try {
        const body = await res.json();
        if (body?.message) msg = body.message;
        else if (body?.errors) msg = Object.values(body.errors).flat().join(" ");
      } catch {
        /* keep default */
      }
      throw new Error(msg);
    }
    const created = await res.json();
    const room = store.room(created.data.room_id);
    toast(`Mission assigned to ${room?.name ?? created.data.room_id}.`);
    if (room) scene?.focusRoom(room);
    return created.data.room_id;
  });

  setLoad(100, "Live.");
  $("loading").remove();
  $("app").hidden = false;
  // The canvas had no layout while #app was hidden, so size it now.
  scene?.resize();
}

main();
