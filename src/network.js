// Auto-reconnecting WebSocket client for peers, chat, emotes, and Co-op Raid Boss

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
          // Ignore malformed JSON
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
      this.sim.mpClientId = msg.id;
      this.onlineCount = msg.onlineCount || 1;
      this.sim.onlinePlayersCount = this.onlineCount;
    } else if (msg.type === 'peers') {
      this.onlineCount = msg.onlineCount || 1;
      this.sim.onlinePlayersCount = this.onlineCount;
      this.sim.syncRemotePeers(msg.peers || []);
      this.sim.syncServerRaidBoss(msg.raidBoss || null);
    } else if (msg.type === 'beacon') {
      this.sim.receiveRemoteBeacon(msg);
    } else if (msg.type === 'chat') {
      this.sim.receiveRemoteChat(msg);
    } else if (msg.type === 'emote') {
      this.sim.receiveRemoteEmote(msg);
    } else if (msg.type === 'raid_spawn') {
      this.sim.onServerRaidSpawn(msg.boss);
    } else if (msg.type === 'raid_defeated') {
      this.sim.onServerRaidDefeated(msg);
    }
  }

  sendRaw(obj) {
    if (!this.connected || !this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(obj));
      return true;
    } catch {
      return false;
    }
  }

  sendState() {
    const p = this.sim.player;
    if (!p) return;
    this.sendRaw({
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
    });
  }

  sendBeacon(kind, x, y) {
    this.sendRaw({ type: 'beacon', kind, x: Math.round(x), y: Math.round(y) });
  }

  sendChat(text) {
    return this.sendRaw({ type: 'chat', text });
  }

  sendEmote(emoji) {
    return this.sendRaw({ type: 'emote', emoji });
  }

  sendSummonRaid() {
    return this.sendRaw({ type: 'raid_summon' });
  }

  sendBossHit(bossId, damage) {
    return this.sendRaw({ type: 'boss_hit', bossId, damage: Math.round(damage) });
  }
}
