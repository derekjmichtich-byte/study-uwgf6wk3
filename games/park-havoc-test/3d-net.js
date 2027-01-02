// Park Havoc 3D — Real-Time 16-Player Online 3D FFA WebSocket Client
export const MP_BASE = "https://park-havoc-mp.boring-hub.workers.dev";
const WS_BASE = MP_BASE.replace(/^http/, "ws");

export class ParkNet3DClient {
  constructor(handlers = {}) {
    this.ws = null;
    this.handlers = handlers;
    this.connected = false;
    this.selfId = null;
    this.roomCode = null;
    this.pingInterval = null;
  }

  async getRooms() {
    const res = await fetch(`${MP_BASE}/api/rooms?dim=3d`);
    return res.json();
  }

  async quickPlay(zone = "fountain") {
    const res = await fetch(`${MP_BASE}/api/quickplay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ zone, dim: "3d" }),
    });
    return res.json();
  }

  async createPrivateRoom(zone = "fountain", killLimit = 15) {
    const res = await fetch(`${MP_BASE}/api/room/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ zone, killLimit, dim: "3d" }),
    });
    return res.json();
  }

  connect({ code, name, fighterId, zone, isPublic }) {
    this.disconnect();
    const qs = new URLSearchParams({
      name: name || "Player",
      fighter: fighterId || "deadeye",
      zone: zone || "fountain",
      dim: "3d",
      public: isPublic ? "1" : "0",
    });
    const url = `${WS_BASE}/ws/room/${encodeURIComponent(code)}?${qs.toString()}`;
    this.roomCode = code;
    this.ws = new WebSocket(url);

    this.ws.addEventListener("open", () => {
      this.connected = true;
      if (this.handlers.onOpen) this.handlers.onOpen();
      this.pingInterval = setInterval(() => this.send({ type: "ping" }), 15000);
    });

    this.ws.addEventListener("message", (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.type === "welcome") this.selfId = msg.selfId;
      if (this.handlers.onMessage) this.handlers.onMessage(msg);
    });

    this.ws.addEventListener("close", (ev) => {
      const wasConnected = this.connected;
      this.connected = false;
      if (this.pingInterval) { clearInterval(this.pingInterval); this.pingInterval = null; }
      if (this.handlers.onClose) this.handlers.onClose(ev, wasConnected);
    });

    this.ws.addEventListener("error", (err) => {
      if (this.handlers.onError) this.handlers.onError(err);
    });
  }

  send(obj) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(obj));
      return true;
    } catch {
      return false;
    }
  }

  disconnect() {
    if (this.pingInterval) { clearInterval(this.pingInterval); this.pingInterval = null; }
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
    this.connected = false;
    this.selfId = null;
  }
}
