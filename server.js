const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3456;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = __dirname;
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const STARTED_AT = Date.now();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const RAID_BOSS_DEFS = {
  tier1: { name: '철갑 해적모선 "바실리스크"', maxHp: 900, maxShield: 360, rewardCredits: 260, loot: 'ai_core' },
  tier2: { name: '성운 약탈전함 "레비아탄"', maxHp: 1550, maxShield: 620, rewardCredits: 420, loot: 'quantum' },
  tier3: { name: '공허 지배자 "크라켄 프라임"', maxHp: 2400, maxShield: 950, rewardCredits: 680, loot: 'relic' },
};

// Active Co-op Raid Boss per sector
const raidBosses = new Map();
let nextBossId = 1;

const clients = new Map();
let nextClientId = 1;

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);

  if (urlPath === '/health') {
    const body = JSON.stringify({
      status: 'ok',
      service: 'driftwood-sector',
      online: clients.size,
      activeRaids: raidBosses.size,
      uptimeSec: Math.floor((Date.now() - STARTED_AT) / 1000),
    });
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(body);
    return;
  }

  const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(ROOT, safePath === '/' || safePath === '\\' ? 'index.html' : safePath);

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

// --- RFC 6455 Zero-Dependency WebSocket Helpers ---

function encodeWsFrame(payloadBuf, opcode = 0x1) {
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}

function sendJson(client, obj) {
  if (!client || client.socket.destroyed) return;
  try {
    const buf = Buffer.from(JSON.stringify(obj), 'utf8');
    client.socket.write(encodeWsFrame(buf, 0x1));
  } catch {
    // Ignore closed sockets
  }
}

function broadcastSector(sectorId, obj, excludeId = null) {
  for (const peer of clients.values()) {
    if (peer.id === excludeId) continue;
    const peerSec = peer.state ? peer.state.sectorId : 'tier1';
    if (peerSec === sectorId) {
      sendJson(peer, obj);
    }
  }
}

function spawnSectorRaidBoss(sectorId) {
  if (raidBosses.has(sectorId)) return raidBosses.get(sectorId);
  const def = RAID_BOSS_DEFS[sectorId] || RAID_BOSS_DEFS.tier1;
  const boss = {
    id: `raid_${nextBossId++}`,
    sectorId,
    name: def.name,
    x: 1580,
    y: 800,
    angle: Math.PI,
    orbitT: 0,
    hp: def.maxHp,
    maxHp: def.maxHp,
    shield: def.maxShield,
    maxShield: def.maxShield,
    rewardCredits: def.rewardCredits,
    loot: def.loot,
    contributors: new Map(),
    createdAt: Date.now(),
  };
  raidBosses.set(sectorId, boss);
  broadcastSector(sectorId, {
    type: 'raid_spawn',
    boss: serializeBoss(boss),
  });
  return boss;
}

function serializeBoss(boss) {
  if (!boss) return null;
  return {
    id: boss.id,
    sectorId: boss.sectorId,
    name: boss.name,
    x: Math.round(boss.x),
    y: Math.round(boss.y),
    angle: Number(boss.angle.toFixed(3)),
    hp: Math.max(0, Math.ceil(boss.hp)),
    maxHp: boss.maxHp,
    shield: Math.max(0, Math.ceil(boss.shield)),
    maxShield: boss.maxShield,
    rewardCredits: boss.rewardCredits,
    loot: boss.loot,
    participants: boss.contributors.size,
  };
}

function parseWsFrames(client) {
  let buf = client.buffer;
  while (buf.length >= 2) {
    const first = buf[0];
    const second = buf[1];
    const opcode = first & 0x0f;
    const masked = (second & 0x80) !== 0;
    let payloadLen = second & 0x7f;
    let offset = 2;

    if (payloadLen === 126) {
      if (buf.length < 4) break;
      payloadLen = buf.readUInt16BE(2);
      offset = 4;
    } else if (payloadLen === 127) {
      if (buf.length < 10) break;
      payloadLen = Number(buf.readBigUInt64BE(2));
      offset = 10;
    }

    if (payloadLen > 65536) {
      client.socket.destroy();
      return;
    }

    const maskLen = masked ? 4 : 0;
    if (buf.length < offset + maskLen + payloadLen) break;

    let payload = buf.subarray(offset + maskLen, offset + maskLen + payloadLen);
    if (masked) {
      const mask = buf.subarray(offset, offset + 4);
      const unmasked = Buffer.alloc(payloadLen);
      for (let i = 0; i < payloadLen; i++) {
        unmasked[i] = payload[i] ^ mask[i % 4];
      }
      payload = unmasked;
    }

    buf = buf.subarray(offset + maskLen + payloadLen);

    if (opcode === 0x8) {
      client.socket.end();
      break;
    } else if (opcode === 0x9) {
      client.socket.write(encodeWsFrame(payload, 0xA));
    } else if (opcode === 0x1) {
      try {
        const msg = JSON.parse(payload.toString('utf8'));
        handleClientMessage(client, msg);
      } catch {
        // Ignore malformed JSON
      }
    }
  }
  client.buffer = buf;
}

function handleClientMessage(client, msg) {
  if (!msg || typeof msg !== 'object') return;
  const now = Date.now();

  if (msg.type === 'state') {
    client.state = {
      id: client.id,
      sectorId: String(msg.sectorId || 'tier1'),
      docked: Boolean(msg.docked),
      callsign: String(msg.callsign || '파일럿').slice(0, 14),
      sprite: String(msg.sprite || 'drifter'),
      paintId: String(msg.paintId || 'cyan'),
      trailId: String(msg.trailId || 'mint'),
      x: Number(msg.x) || 460,
      y: Number(msg.y) || 800,
      angle: Number(msg.angle) || 0,
      hp: Number(msg.hp) || 100,
      maxHp: Number(msg.maxHp) || 100,
      shield: Number(msg.shield) || 50,
      maxShield: Number(msg.maxShield) || 50,
      warpActive: Boolean(msg.warpActive),
      cloakTimer: Number(msg.cloakTimer) || 0,
      bubble: msg.bubble ? String(msg.bubble).slice(0, 4) : null,
      updatedAt: now,
    };
  } else if (msg.type === 'beacon' && client.state) {
    broadcastSector(
      client.state.sectorId,
      {
        type: 'beacon',
        fromId: client.id,
        callsign: client.state.callsign,
        kind: msg.kind === 'distress' ? 'distress' : 'gather',
        x: Number(msg.x) || client.state.x,
        y: Number(msg.y) || client.state.y,
      },
      client.id
    );
  } else if (msg.type === 'chat' && client.state) {
    if (now - client.lastChatAt < 450) return;
    client.lastChatAt = now;
    const text = String(msg.text || '').trim().slice(0, 80);
    if (!text) return;
    broadcastSector(client.state.sectorId, {
      type: 'chat',
      fromId: client.id,
      callsign: client.state.callsign,
      text,
    });
  } else if (msg.type === 'emote' && client.state) {
    if (now - client.lastEmoteAt < 350) return;
    client.lastEmoteAt = now;
    const emoji = String(msg.emoji || '👍').slice(0, 4);
    broadcastSector(client.state.sectorId, {
      type: 'emote',
      fromId: client.id,
      callsign: client.state.callsign,
      emoji,
    });
  } else if (msg.type === 'raid_summon' && client.state) {
    spawnSectorRaidBoss(client.state.sectorId);
  } else if (msg.type === 'boss_hit' && client.state) {
    const boss = raidBosses.get(client.state.sectorId);
    if (!boss || boss.id !== msg.bossId) return;
    const dmg = Math.max(1, Math.min(180, Number(msg.damage) || 0));
    const prevContrib = boss.contributors.get(client.id) || { callsign: client.state.callsign, dmg: 0 };
    prevContrib.dmg += dmg;
    prevContrib.callsign = client.state.callsign;
    boss.contributors.set(client.id, prevContrib);

    let rem = dmg;
    if (boss.shield > 0) {
      const abs = Math.min(boss.shield, rem);
      boss.shield -= abs;
      rem -= abs;
    }
    if (rem > 0) boss.hp -= rem;

    if (boss.hp <= 0) {
      const contributorIds = [...boss.contributors.keys()];
      const summary = {
        type: 'raid_defeated',
        bossId: boss.id,
        bossName: boss.name,
        killer: client.state.callsign,
        rewardCredits: boss.rewardCredits,
        loot: boss.loot,
        contributorIds,
      };
      raidBosses.delete(client.state.sectorId);
      broadcastSector(client.state.sectorId, summary);
    }
  }
}

server.on('upgrade', (req, socket) => {
  if ((req.headers.upgrade || '').toLowerCase() !== 'websocket') {
    socket.destroy();
    return;
  }
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }

  const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );

  const id = `u${nextClientId++}`;
  const client = { id, socket, buffer: Buffer.alloc(0), state: null, lastChatAt: 0, lastEmoteAt: 0 };
  clients.set(id, client);
  sendJson(client, { type: 'welcome', id, onlineCount: clients.size });

  socket.on('data', (chunk) => {
    client.buffer = Buffer.concat([client.buffer, chunk]);
    parseWsFrames(client);
  });

  const cleanup = () => {
    clients.delete(id);
  };
  socket.on('close', cleanup);
  socket.on('error', cleanup);
});

// 10Hz tick: update Raid Boss positions & broadcast peers + raid boss state
setInterval(() => {
  const now = Date.now();
  for (const [sec, boss] of raidBosses.entries()) {
    boss.orbitT += 0.035;
    const prevX = boss.x;
    const prevY = boss.y;
    boss.x = 1520 + Math.cos(boss.orbitT) * 320;
    boss.y = 800 + Math.sin(boss.orbitT * 1.3) * 260;
    boss.angle = Math.atan2(boss.y - prevY, boss.x - prevX);
    if (boss.shield < boss.maxShield) {
      boss.shield = Math.min(boss.maxShield, boss.shield + 0.6);
    }
    if (now - boss.createdAt > 6 * 60 * 1000) {
      raidBosses.delete(sec);
    }
  }

  if (clients.size === 0) return;
  const bySector = new Map();

  for (const c of clients.values()) {
    if (!c.state || now - c.state.updatedAt > 15000) continue;
    const sec = c.state.sectorId;
    if (!bySector.has(sec)) bySector.set(sec, []);
    bySector.get(sec).push(c.state);
  }

  for (const c of clients.values()) {
    const sec = c.state ? c.state.sectorId : 'tier1';
    const peers = (bySector.get(sec) || []).filter((p) => p.id !== c.id);
    const boss = raidBosses.get(sec) || null;
    sendJson(c, {
      type: 'peers',
      onlineCount: clients.size,
      peers,
      raidBoss: serializeBoss(boss),
    });
  }
}, 100);

server.listen(PORT, HOST, () => {
  console.log(`DRIFTWOOD SECTOR (HTTP + WebSocket Co-op MP) running at http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
});

function gracefulShutdown() {
  for (const c of clients.values()) {
    try {
      c.socket.end();
    } catch {
      // Ignore
    }
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}

process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);
