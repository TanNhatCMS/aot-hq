// Shared client-side store: rooms, agents, missions, feed + pub/sub.
export const store = {
  rooms: [],
  agents: new Map(),
  missions: new Map(),
  feed: [],
  listeners: new Set(),

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  },

  emit(kind, payload) {
    for (const fn of this.listeners) {
      try {
        fn(kind, payload);
      } catch (err) {
        console.error("store listener failed", err);
      }
    }
  },

  setSnapshot({ agents = [], missions = [], feed = [] }) {
    this.agents = new Map(agents.map((a) => [a.id, a]));
    this.missions = new Map(missions.map((m) => [m.id, m]));
    this.feed = feed.slice().reverse();
    this.emit("snapshot");
  },

  setRooms(rooms) {
    this.rooms = rooms;
    this.emit("rooms");
  },

  upsertAgent(agent) {
    this.agents.set(agent.id, agent);
    this.emit("agent", agent);
  },

  upsertMission(mission) {
    this.missions.set(mission.id, mission);
    this.emit("mission", mission);
  },

  pushFeed(event) {
    this.feed.unshift(event);
    if (this.feed.length > 100) this.feed.length = 100;
    this.emit("feed", event);
  },

  agent(id) {
    return this.agents.get(id);
  },

  room(id) {
    return this.rooms.find((r) => r.id === id);
  },
};
