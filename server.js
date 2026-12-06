const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3456;
const ROOT = __dirname;
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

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

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(ROOT, safePath === '/' || safePath === '\\' ? 'index.html' : safePath);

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
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

// --- Lightweight Zero-Dependency RFC 6455 WebSocket Multiplayer Hub ---

const clients = new Map();
let nextClientId = 1;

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
    // Ignore closed socket errors
  }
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
      updatedAt: Date.now(),
    };
  } else if (msg.type === 'beacon' && client.state) {
    const sectorId = client.state.sectorId;
    for (const peer of clients.values()) {
      if (peer.id !== client.id && peer.state && peer.state.sectorId === sectorId) {
        sendJson(peer, {
          type: 'beacon',
          fromId: client.id,
          callsign: client.state.callsign,
          kind: msg.kind === 'distress' ? 'distress' : 'gather',
          x: Number(msg.x) || client.state.x,
          y: Number(msg.y) || client.state.y,
        });
      }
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
  const client = { id, socket, buffer: Buffer.alloc(0), state: null };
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

// Broadcast sector peers at 10Hz
setInterval(() => {
  if (clients.size === 0) return;
  const now = Date.now();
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
    sendJson(c, {
      type: 'peers',
      onlineCount: clients.size,
      peers,
    });
  }
}, 100);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`DRIFTWOOD SECTOR (HTTP + WebSocket MP) running at http://localhost:${PORT}`);
});
