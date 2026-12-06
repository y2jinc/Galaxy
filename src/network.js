// Lightweight auto-reconnecting WebSocket multiplayer client

export class MultiplayerClient {
  constructor(sim) {
    this.sim = sim;
    this.ws = null;
    this.connected = false;
    this.clientId = null;
    this.onlineCount = 1;
    this.sendInterval = null;
    this.reconnectTimer = null;
  }

  start() {
    if (typeof window === 'undefined' || !window.WebSocket || !window.location?.host) return;
    this.connect();
    this.sendInterval = setInterval(() => this.sendState(), 100);
  }

  connect() {
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.addEventListener('open', () => {
        this.connected = true;
        this.sim.mpConnected = true;
        this.sendState();
      });

      ws.addEventListener('message', (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          this.handleMessage(msg);
        } catch {
          // Ignore invalid JSON
        }
      });

      ws.addEventListener('close', () => {
        this.connected = false;
        this.sim.mpConnected = false;
        this.sim.onlinePlayersCount = 1;
        this.sim.syncRemotePeers([]);
        this.scheduleReconnect();
      });

      ws.addEventListener('error', () => {
        try {
          ws.close();
        } catch {
          // Ignore
        }
      });
    } catch {
      this.scheduleReconnect();
    }
  }

  scheduleReconnect() {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 3500);
  }

  handleMessage(msg) {
    if (msg.type === 'welcome') {
      this.clientId = msg.id;
      this.onlineCount = msg.onlineCount || 1;
      this.sim.onlinePlayersCount = this.onlineCount;
    } else if (msg.type === 'peers') {
      this.onlineCount = msg.onlineCount || 1;
      this.sim.onlinePlayersCount = this.onlineCount;
      this.sim.syncRemotePeers(msg.peers || []);
    } else if (msg.type === 'beacon') {
      this.sim.receiveRemoteBeacon(msg);
    }
  }

  sendState() {
    if (!this.connected || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const p = this.sim.player;
    if (!p) return;
    try {
      this.ws.send(
        JSON.stringify({
          type: 'state',
          sectorId: this.sim.sector.id,
          docked: this.sim.docked,
          callsign: this.sim.profile.callsign,
          sprite: p.sprite,
          paintId: this.sim.profile.paintId || 'cyan',
          trailId: this.sim.profile.trailId || 'mint',
          x: Math.round(p.x),
          y: Math.round(p.y),
          angle: Number(p.angle.toFixed(3)),
          hp: Math.ceil(p.hp),
          maxHp: p.maxHp,
          shield: Math.floor(p.shield),
          maxShield: p.maxShield,
          warpActive: p.warpActive,
          cloakTimer: p.cloakTimer || 0,
          bubble: p.bubble ? p.bubble.text : null,
        })
      );
    } catch {
      // Ignore send errors
    }
  }

  sendBeacon(kind, x, y) {
    if (!this.connected || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify({ type: 'beacon', kind, x: Math.round(x), y: Math.round(y) }));
    } catch {
      // Ignore
    }
  }
}
