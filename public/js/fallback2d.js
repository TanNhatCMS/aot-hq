// 2D tactical map fallback when WebGL is unavailable. Same data, same
// interactions (click a room to focus is a no-op here; click an agent for detail).
import { store } from "./store.js";

const STATUS_COLORS = {
  idle: "#94a3b8",
  planning: "#8b5cf6",
  working: "#06b6d4",
  reviewing: "#f59e0b",
  blocked: "#ef4444",
  completed: "#22c55e",
};

// Office floor spans x in [-21, 21] (42 wide), z in [-14, 16] (30 deep).
function pct(v, span) {
  return `${(v / span) * 100}%`;
}

export function renderMap2D(container, { onAgentClick }) {
  container.innerHTML = "";
  for (const room of store.rooms) {
    const el = document.createElement("div");
    el.className = "map-room";
    el.style.left = pct(room.x - room.width / 2 + 21, 42);
    el.style.width = pct(room.width, 42);
    el.style.top = pct(room.z - room.depth / 2 + 14, 30);
    el.style.height = pct(room.depth, 30);
    const agents = [...store.agents.values()].filter((a) => a.room_id === room.id);
    el.innerHTML = `<h4><span class="dot" style="background:${room.color}"></span>${room.name}</h4>`;
    for (const agent of agents) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "map-agent";
      chip.innerHTML = `<span class="dot" style="background:${STATUS_COLORS[agent.status] ?? "#94a3b8"}"></span>${agent.name}`;
      chip.addEventListener("click", (e) => {
        e.stopPropagation();
        onAgentClick(agent);
      });
      el.appendChild(chip);
    }
    container.appendChild(el);
  }
}
