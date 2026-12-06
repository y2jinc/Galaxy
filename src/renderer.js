import { WORLD_WIDTH, WORLD_HEIGHT, STATION_POS, LOOT_ITEMS } from './data.js';
import { getSprite } from './sprites.js';

export class GameRenderer {
  constructor(canvas, radarCanvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.radarCanvas = radarCanvas;
    this.rctx = radarCanvas.getContext('2d');

    this.cam = { x: STATION_POS.x + 120, y: STATION_POS.y, zoom: 1.15 };
    this.stars = this.generateStars(220);
    this.nebulae = this.generateNebulae(10);
  }

  generateStars(count) {
    const arr = [];
    for (let i = 0; i < count; i++) {
      arr.push({
        x: Math.random() * WORLD_WIDTH,
        y: Math.random() * WORLD_HEIGHT,
        size: Math.random() < 0.22 ? 2 : 1,
        depth: 0.25 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        tint: Math.random() < 0.25 ? '#9fd4ff' : Math.random() < 0.15 ? '#ffe3b3' : '#d5e0f5',
      });
    }
    return arr;
  }

  generateNebulae(count) {
    const arr = [];
    for (let i = 0; i < count; i++) {
      arr.push({
        x: 200 + Math.random() * (WORLD_WIDTH - 400),
        y: 200 + Math.random() * (WORLD_HEIGHT - 400),
        r: 180 + Math.random() * 240,
        colorIdx: i % 3,
      });
    }
    return arr;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(window.innerWidth * dpr);
    this.canvas.height = Math.floor(window.innerHeight * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  adjustZoom(delta) {
    this.cam.zoom = Math.max(0.75, Math.min(1.75, this.cam.zoom + delta));
  }

  screenToWorld(screenX, screenY) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    return {
      x: (screenX - w / 2) / this.cam.zoom + this.cam.x,
      y: (screenY - h / 2) / this.cam.zoom + this.cam.y,
    };
  }

  render(sim, dt) {
    const ctx = this.ctx;
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.imageSmoothingEnabled = false;

    // Smooth camera target
    const targetX = !sim.docked && sim.player ? sim.player.x : STATION_POS.x + 160;
    const targetY = !sim.docked && sim.player ? sim.player.y : STATION_POS.y;
    this.cam.x += (targetX - this.cam.x) * Math.min(1, dt * 4.5);
    this.cam.y += (targetY - this.cam.y) * Math.min(1, dt * 4.5);

    // 1. Cozy Deep Space Gradient Background
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, sim.sector.bgTop);
    grad.addColorStop(1, sim.sector.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 2. Soft Parallax Nebulae & Distant Celestial Backdrop
    ctx.save();
    for (const neb of this.nebulae) {
      const sx = (neb.x - this.cam.x) * 0.45 * this.cam.zoom + w / 2;
      const sy = (neb.y - this.cam.y) * 0.45 * this.cam.zoom + h / 2;
      const r = neb.r * this.cam.zoom;
      if (sx + r < 0 || sx - r > w || sy + r < 0 || sy - r > h) continue;
      const ng = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      ng.addColorStop(0, sim.sector.nebulaColors[neb.colorIdx]);
      ng.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    this.drawCelestialBackdrop(ctx, sim, w, h);
    ctx.restore();

    // 3. Pixel Twinkling Starfield
    for (const st of this.stars) {
      const sx = ((st.x - this.cam.x * st.depth) % WORLD_WIDTH + WORLD_WIDTH) % WORLD_WIDTH;
      const sy = ((st.y - this.cam.y * st.depth) % WORLD_HEIGHT + WORLD_HEIGHT) % WORLD_HEIGHT;
      const px = Math.floor(sx * (w / 1400));
      const py = Math.floor(sy * (h / 900));
      if (px < 0 || px > w || py < 0 || py > h) continue;
      const twinkle = 0.45 + 0.45 * Math.sin(sim.time * 1.4 + st.phase);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = st.tint;
      ctx.fillRect(px, py, st.size, st.size);
    }
    ctx.globalAlpha = 1;

    // 4. World-space Entities
    ctx.save();
    ctx.translate(Math.round(w / 2), Math.round(h / 2));
    ctx.scale(this.cam.zoom, this.cam.zoom);
    ctx.translate(-Math.round(this.cam.x), -Math.round(this.cam.y));

    this.drawSectorBoundary(ctx);
    this.drawStation(ctx, sim);
    this.drawBeacons(ctx, sim);
    this.drawAsteroids(ctx, sim);
    this.drawAnomalies(ctx, sim);
    this.drawCrates(ctx, sim);
    this.drawBeams(ctx, sim);
    this.drawShockwaves(ctx, sim);
    this.drawParticles(ctx, sim);
    this.drawManualMarkers(ctx, sim);

    for (const s of sim.ships) {
      this.drawShip(ctx, s, sim.time);
    }
    for (const peer of sim.remotePeers.values()) {
      this.drawShip(ctx, peer, sim.time);
    }
    if (!sim.docked && sim.player) {
      this.drawShip(ctx, sim.player, sim.time);
      this.drawDrones(ctx, sim);
    }

    this.drawProjectiles(ctx, sim);
    this.drawFloatingTexts(ctx, sim);

    ctx.restore();

    // 5. Mini Radar
    this.renderRadar(sim);
  }

  drawCelestialBackdrop(ctx, sim, w, h) {
    const px = w * 0.74 - (this.cam.x - 1200) * 0.06;
    const py = h * 0.34 - (this.cam.y - 800) * 0.06;
    const tier = sim.sector.tier;

    ctx.save();
    ctx.translate(Math.round(px), Math.round(py));

    if (tier === 1) {
      // Soft Cyan Ice Moon
      const g = ctx.createRadialGradient(-24, -20, 12, 0, 0, 92);
      g.addColorStop(0, 'rgba(130, 210, 232, 0.28)');
      g.addColorStop(0.65, 'rgba(42, 82, 124, 0.22)');
      g.addColorStop(1, 'rgba(11, 16, 32, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 92, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(107, 227, 212, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 68, -Math.PI * 0.8, Math.PI * 0.15);
      ctx.stroke();
    } else if (tier === 2) {
      // Ringed Amber Gas Giant
      const g = ctx.createRadialGradient(-20, -18, 10, 0, 0, 86);
      g.addColorStop(0, 'rgba(242, 184, 109, 0.30)');
      g.addColorStop(0.7, 'rgba(118, 64, 96, 0.22)');
      g.addColorStop(1, 'rgba(11, 16, 32, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 86, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(-0.28);
      ctx.strokeStyle = 'rgba(242, 196, 109, 0.24)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 138, 28, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Deep Void Accretion Black Hole
      const halo = ctx.createRadialGradient(0, 0, 38, 0, 0, 128);
      halo.addColorStop(0, 'rgba(199, 146, 255, 0.34)');
      halo.addColorStop(0.5, 'rgba(84, 180, 172, 0.18)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 128, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#070914';
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(sim.time * 0.08);
      ctx.strokeStyle = 'rgba(199, 146, 255, 0.36)';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  drawShockwaves(ctx, sim) {
    for (const sw of sim.shockwaves) {
      const alpha = Math.max(0, sw.life / sw.maxLife) * 0.7;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawSectorBoundary(ctx) {
    ctx.strokeStyle = 'rgba(107, 227, 212, 0.14)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.strokeRect(48, 48, WORLD_WIDTH - 96, WORLD_HEIGHT - 96);
    ctx.setLineDash([]);
  }

  drawStation(ctx, sim) {
    const sp = getSprite('station', 3);
    ctx.save();
    ctx.translate(STATION_POS.x, STATION_POS.y);

    // Safe docking halo
    ctx.strokeStyle = 'rgba(107, 227, 212, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 128, 0, Math.PI * 2);
    ctx.stroke();

    if (sim.getCommunityLevel() >= 1) {
      ctx.strokeStyle = 'rgba(107, 227, 212, 0.08)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 340, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.rotate(sim.time * 0.06);
    ctx.drawImage(sp, -sp.width / 2, -sp.height / 2);
    ctx.restore();

    ctx.font = '11px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8cb6d9';
    ctx.fillText(sim.getCurrentStation().name, STATION_POS.x, STATION_POS.y - 48);
  }

  drawBeacons(ctx, sim) {
    for (const bc of sim.beacons) {
      const progress = 1 - bc.life / bc.maxLife;
      const radius = 24 + ((sim.time * 95) % 130);
      const alpha = (1 - radius / 154) * 0.55 * (1 - progress * 0.5);
      ctx.strokeStyle = bc.kind === 'distress' ? `rgba(232, 106, 115, ${alpha})` : `rgba(107, 227, 212, ${alpha})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bc.x, bc.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawAsteroids(ctx, sim) {
    const p = !sim.docked ? sim.player : null;
    for (const a of sim.asteroids) {
      const sp = getSprite(a.sprite, 2);
      const item = LOOT_ITEMS[a.itemId];
      const isMiningTarget = p && p.miningTargetId === a.id;
      const isHovered = sim.hoverEntity?.type === 'asteroid' && sim.hoverEntity.id === a.id;
      const nearPlayer = p && Math.hypot(p.x - a.x, p.y - a.y) < 380;

      ctx.save();
      ctx.translate(Math.round(a.x), Math.round(a.y));
      ctx.rotate(a.rot);
      ctx.drawImage(sp, -sp.width / 2, -sp.height / 2);
      ctx.restore();

      if (a.kind === 'rich') {
        const pulse = 0.35 + 0.3 * Math.sin(sim.time * 3 + a.id);
        ctx.strokeStyle = `rgba(110, 245, 210, ${pulse})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.radius + 5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Hover ring
      if (isHovered) {
        ctx.strokeStyle = '#ffd978';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.radius + 8, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Active mining target indicator + progress bar
      if (isMiningTarget) {
        const pulseR = a.radius + 7 + Math.sin(sim.time * 5) * 2;
        ctx.strokeStyle = p.isMiningActive ? '#f2c46d' : 'rgba(242, 196, 109, 0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(a.x, a.y, pulseR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Dotted approach line while flying toward asteroid
        if (!p.isMiningActive) {
          ctx.strokeStyle = 'rgba(242, 196, 109, 0.38)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(a.x, a.y);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          // Crisp Mining Progress Bar below asteroid
          const bw = 44;
          const bx = Math.round(a.x - bw / 2);
          const by = Math.round(a.y + a.radius + 9);
          const pct = Math.max(0, Math.min(1, p.miningProgress));

          ctx.fillStyle = 'rgba(11, 16, 32, 0.88)';
          ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
          ctx.fillStyle = a.kind === 'rich' ? '#6ef5d2' : '#f2c46d';
          ctx.fillRect(bx, by, Math.round(bw * pct), 5);

          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#ffd978';
          ctx.fillText(`⛏ ${Math.round(pct * 100)}%`, Math.round(a.x), by + 16);
        }

        // Step 1 beginner pointer badge so player sees auto-mining instantly
        if (sim.profile.tutorialStep === 1) {
          const badgeY = Math.round(a.y - a.radius - 24 + Math.sin(sim.time * 4) * 2);
          const label = p.isMiningActive ? '⬇ 자동 채굴 중!' : '⬇ 채굴하러 이동 중';
          ctx.font = 'bold 10.5px sans-serif';
          const tw = ctx.measureText(label).width + 12;
          ctx.fillStyle = 'rgba(17, 25, 46, 0.92)';
          ctx.fillRect(Math.round(a.x - tw / 2), badgeY - 11, Math.round(tw), 16);
          ctx.strokeStyle = '#f2c46d';
          ctx.lineWidth = 1;
          ctx.strokeRect(Math.round(a.x - tw / 2), badgeY - 11, Math.round(tw), 16);
          ctx.textAlign = 'center';
          ctx.fillStyle = '#ffd978';
          ctx.fillText(label, Math.round(a.x), badgeY + 1);
        }
      }

      // Subtle ore name label (nearby, hovered, or targeted)
      if (item && (isHovered || isMiningTarget || nearPlayer)) {
        ctx.font = isHovered || isMiningTarget ? 'bold 10.5px sans-serif' : '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = isHovered ? '#ffffff' : item.color;
        const text = isHovered
          ? `⛏ ${item.name} (클릭해서 채굴)`
          : `${a.kind === 'rich' ? '✨ ' : ''}${item.name}`;
        ctx.fillText(text, Math.round(a.x), Math.round(a.y - a.radius - 7));
      }
    }
  }

  drawAnomalies(ctx, sim) {
    for (const an of sim.anomalies) {
      const isBox = an.kind === 'contract_box';
      const isHovered = sim.hoverEntity?.type === 'anomaly' && sim.hoverEntity.id === an.id;
      const pulse = 0.45 + 0.4 * Math.sin(sim.time * 4 + an.id);
      const ringR = an.radius + 4 + Math.sin(sim.time * 3.5 + an.id) * 3;
      const mainColor = isBox ? '#f2c46d' : '#c792ff';

      // Soft pulsing radar ring
      ctx.strokeStyle = isBox
        ? `rgba(242, 196, 109, ${pulse})`
        : `rgba(199, 146, 255, ${pulse})`;
      ctx.lineWidth = isHovered ? 2.5 : 1.8;
      ctx.beginPath();
      ctx.arc(an.x, an.y, ringR, 0, Math.PI * 2);
      ctx.stroke();

      // Pixel diamond core
      ctx.save();
      ctx.translate(Math.round(an.x), Math.round(an.y));
      ctx.rotate(Math.PI / 4 + sim.time * 0.4);
      ctx.fillStyle = isBox ? 'rgba(242, 196, 109, 0.25)' : 'rgba(199, 146, 255, 0.25)';
      ctx.fillRect(-10, -10, 20, 20);
      ctx.strokeStyle = mainColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(-10, -10, 20, 20);
      ctx.restore();

      // Center icon
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(isBox ? '📦' : '?', Math.round(an.x), Math.round(an.y + 5));

      // Label above
      ctx.font = isHovered ? 'bold 11px sans-serif' : '10.5px sans-serif';
      ctx.fillStyle = isHovered ? '#ffffff' : mainColor;
      const lbl = isHovered ? `${an.label} (클릭해 조사)` : an.label;
      ctx.fillText(lbl, Math.round(an.x), Math.round(an.y - an.radius - 9));
    }
  }

  drawCrates(ctx, sim) {
    const sp = getSprite('crate', 2);
    for (const c of sim.crates) {
      const bob = Math.sin(sim.time * 3.5 + c.id) * 2.5;
      const item = LOOT_ITEMS[c.itemId];
      ctx.fillStyle = 'rgba(242, 196, 109, 0.16)';
      ctx.beginPath();
      ctx.arc(c.x, c.y + bob, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(sp, Math.round(c.x - sp.width / 2), Math.round(c.y + bob - sp.height / 2));

      if (item && (item.rarity === 'rare' || item.rarity === 'epic')) {
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = item.color;
        ctx.fillText(item.name, c.x, c.y - 12 + bob);
      }
    }
  }

  drawBeams(ctx, sim) {
    for (const b of sim.beams) {
      if (b.glow) {
        ctx.strokeStyle = b.color;
        ctx.lineWidth = b.width + 4;
        ctx.globalAlpha = 0.25;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();

        ctx.strokeStyle = '#fff5d6';
        ctx.lineWidth = Math.max(1.5, b.width - 2);
        ctx.globalAlpha = 0.92;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = b.color;
        ctx.lineWidth = b.width;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  drawParticles(ctx, sim) {
    for (const pt of sim.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
  }

  drawManualMarkers(ctx, sim) {
    if (sim.manualWaypoint) {
      const wp = sim.manualWaypoint;
      const r = 10 + Math.sin(sim.time * 5) * 2;
      ctx.strokeStyle = '#6be3d4';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (sim.manualTarget) {
      const obj =
        sim.manualTarget.type === 'ship'
          ? sim.ships.find((s) => s.id === sim.manualTarget.id)
          : sim.manualTarget.type === 'anomaly'
          ? sim.anomalies.find((a) => a.id === sim.manualTarget.id)
          : sim.asteroids.find((a) => a.id === sim.manualTarget.id);
      if (obj) {
        const r = (obj.radius || 16) + 9 + Math.sin(sim.time * 6) * 2;
        ctx.strokeStyle = obj.faction === 'pirate' ? '#e86a73' : sim.manualTarget.type === 'anomaly' ? '#c792ff' : '#f2c46d';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(obj.x, obj.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  drawShip(ctx, ship, time) {
    const pixelScale = ship.isRaidBoss ? 3 : 2;
    const sp = getSprite(ship.sprite, pixelScale, ship.paintId || null);

    // Raid Boss dramatic crimson-gold aura
    if (ship.isRaidBoss) {
      const pulse = 0.35 + 0.25 * Math.sin(time * 4.5);
      ctx.strokeStyle = `rgba(255, 107, 120, ${pulse})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 4]);
      ctx.beginPath();
      ctx.arc(ship.x, ship.y, ship.radius + 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Player gentle highlight ring
    if (ship.isPlayer) {
      ctx.strokeStyle =
        ship.cloakTimer > 0
          ? 'rgba(199, 146, 255, 0.7)'
          : ship.warpActive
          ? 'rgba(107, 227, 212, 0.7)'
          : 'rgba(107, 227, 212, 0.25)';
      ctx.lineWidth = ship.warpActive || ship.cloakTimer > 0 ? 2 : 1;
      if (ship.cloakTimer > 0) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(ship.x, ship.y, ship.radius + (ship.warpActive ? 10 : 6), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Wingman squad soft gold ring / Remote player bright cyan ring
    if (ship.isWingman) {
      ctx.strokeStyle = 'rgba(242, 196, 109, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(ship.x, ship.y, ship.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
    } else if (ship.isRemotePlayer) {
      ctx.strokeStyle = 'rgba(139, 245, 230, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(ship.x, ship.y, ship.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Bounty target highlight ring
    if (ship.isBountyTarget) {
      ctx.strokeStyle = `rgba(255, 196, 109, ${0.55 + 0.35 * Math.sin(time * 6)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(ship.x, ship.y, ship.radius + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Jammer aura ring
    if (ship.role === 'jammer') {
      ctx.strokeStyle = 'rgba(213, 128, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(ship.x, ship.y, 340, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.save();
    if (ship.cloakTimer > 0) ctx.globalAlpha = 0.38;
    ctx.translate(Math.round(ship.x), Math.round(ship.y));
    ctx.rotate(ship.angle);

    // Subtle pixel thruster glow behind moving ships
    const speedMag = Math.hypot(ship.vx || 0, ship.vy || 0);
    if (speedMag > 16 || ship.isRemotePlayer) {
      const flicker = 4 + Math.sin(time * 28 + (ship.x || 0)) * 2.5;
      ctx.fillStyle = ship.faction === 'pirate' ? 'rgba(255, 107, 120, 0.55)' : 'rgba(107, 227, 212, 0.45)';
      ctx.fillRect(Math.round(-sp.width / 2 - flicker), -3, Math.round(flicker), 6);
    }

    ctx.drawImage(sp, Math.round(-sp.width / 2), Math.round(-sp.height / 2));
    ctx.restore();

    // Shield ripple on hit/boost
    if (ship.shieldPulse > 0) {
      ctx.strokeStyle = `rgba(107, 227, 212, ${ship.shieldPulse * 1.4})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ship.x, ship.y, ship.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Compact health/shield micro bars
    const barW = ship.role === 'boss' ? 48 : 28;
    const bx = Math.round(ship.x - barW / 2);
    const by = Math.round(ship.y + ship.radius + 7);
    const showBars = ship.isPlayer || ship.hp < ship.maxHp || ship.shield < ship.maxShield || ship.faction === 'pirate';

    if (showBars) {
      ctx.fillStyle = 'rgba(11, 16, 32, 0.78)';
      ctx.fillRect(bx - 1, by - 1, barW + 2, 7);

      const hpRatio = Math.max(0, ship.hp / ship.maxHp);
      ctx.fillStyle = ship.faction === 'pirate' ? '#e86a73' : '#7ce38b';
      ctx.fillRect(bx, by + 3, Math.round(barW * hpRatio), 2);

      const shdRatio = ship.maxShield > 0 ? Math.max(0, ship.shield / ship.maxShield) : 0;
      ctx.fillStyle = '#6be3d4';
      ctx.fillRect(bx, by, Math.round(barW * shdRatio), 2);
    }

    // Callsign label
    ctx.font = ship.isPlayer || ship.isWingman || ship.isRemotePlayer ? 'bold 11px monospace' : '10px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = ship.isPlayer
      ? '#6be3d4'
      : ship.isRemotePlayer
      ? '#b3fff4'
      : ship.isWingman
      ? '#ffd978'
      : ship.faction === 'pirate'
      ? '#f08a92'
      : 'rgba(205, 220, 245, 0.76)';
    ctx.fillText(ship.callsign, Math.round(ship.x), Math.round(ship.y - ship.radius - 7));

    // Pixel speech bubble icon
    if (ship.bubble) {
      const floatY = Math.sin(time * 6) * 2;
      const y = Math.round(ship.y - ship.radius - 26 + floatY);
      ctx.fillStyle = 'rgba(19, 27, 49, 0.9)';
      ctx.fillRect(Math.round(ship.x - 12), y - 12, 24, 18);
      ctx.strokeStyle = '#3b4f82';
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(ship.x - 12), y - 12, 24, 18);
      ctx.font = '12px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(ship.bubble.text, Math.round(ship.x), y + 1);
    }
  }

  drawDrones(ctx, sim) {
    if (!sim.drones || sim.drones.length === 0) return;
    for (const dr of sim.drones) {
      const x = Math.round(dr.x);
      const y = Math.round(dr.y);
      ctx.fillStyle = 'rgba(107, 227, 212, 0.28)';
      ctx.fillRect(x - 4, y - 4, 8, 8);
      ctx.fillStyle = '#6be3d4';
      ctx.fillRect(x - 2, y - 2, 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 1, y - 1, 2, 2);
    }
  }

  drawProjectiles(ctx, sim) {
    for (const pr of sim.projectiles) {
      ctx.fillStyle = pr.color;
      ctx.fillRect(Math.round(pr.x - pr.size / 2), Math.round(pr.y - pr.size / 2), pr.size, pr.size);
    }
  }

  drawFloatingTexts(ctx, sim) {
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    for (const ft of sim.floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
    }
    ctx.globalAlpha = 1;
  }

  renderRadar(sim) {
    const rctx = this.rctx;
    const rw = this.radarCanvas.width;
    const rh = this.radarCanvas.height;
    rctx.clearRect(0, 0, rw, rh);

    rctx.fillStyle = '#0c1326';
    rctx.fillRect(0, 0, rw, rh);

    // Subtle radar grid
    rctx.strokeStyle = 'rgba(107, 227, 212, 0.08)';
    rctx.lineWidth = 1;
    rctx.beginPath();
    rctx.moveTo(rw / 2, 0);
    rctx.lineTo(rw / 2, rh);
    rctx.moveTo(0, rh / 2);
    rctx.lineTo(rw, rh / 2);
    rctx.stroke();

    const sx = rw / WORLD_WIDTH;
    const sy = rh / WORLD_HEIGHT;

    // Station dot
    rctx.fillStyle = '#6be3d4';
    rctx.fillRect(Math.round(STATION_POS.x * sx) - 3, Math.round(STATION_POS.y * sy) - 3, 6, 6);

    // Rich asteroids (highlighted more brightly with Community Lv.3 scanner)
    const hasScanner = sim.getCommunityLevel() >= 3;
    for (const a of sim.asteroids) {
      if (a.kind === 'rich') {
        rctx.fillStyle = hasScanner ? '#6ef5d2' : 'rgba(110, 245, 210, 0.45)';
        rctx.fillRect(Math.round(a.x * sx) - 1, Math.round(a.y * sy) - 1, hasScanner ? 3 : 2, hasScanner ? 3 : 2);
      } else {
        rctx.fillStyle = 'rgba(140, 155, 185, 0.25)';
        rctx.fillRect(Math.round(a.x * sx), Math.round(a.y * sy), 1, 1);
      }
    }

    // Anomalies & Contract boxes on radar
    for (const an of sim.anomalies) {
      const rx = Math.round(an.x * sx);
      const ry = Math.round(an.y * sy);
      rctx.fillStyle = an.kind === 'contract_box' ? '#ffd978' : '#c792ff';
      rctx.fillRect(rx - 2, ry - 2, 4, 4);
    }

    // Ships
    for (const s of sim.ships) {
      const rx = Math.round(s.x * sx);
      const ry = Math.round(s.y * sy);
      if (s.faction === 'pirate') {
        rctx.fillStyle = s.role === 'boss' || s.isBountyTarget ? '#ffd166' : '#e86a73';
        const sz = s.role === 'boss' || s.isBountyTarget ? 4 : 2;
        rctx.fillRect(rx - 1, ry - 1, sz, sz);
      } else {
        rctx.fillStyle = s.role === 'trader' ? '#f2c46d' : '#7aa8d9';
        rctx.fillRect(rx - 1, ry - 1, 2, 2);
      }
    }

    // Remote multiplayer ships on radar
    for (const peer of sim.remotePeers.values()) {
      const rx = Math.round(peer.x * sx);
      const ry = Math.round(peer.y * sy);
      rctx.fillStyle = '#6be3d4';
      rctx.fillRect(rx - 2, ry - 2, 4, 4);
    }

    // Player dot
    if (!sim.docked && sim.player) {
      const px = Math.round(sim.player.x * sx);
      const py = Math.round(sim.player.y * sy);
      rctx.fillStyle = '#ffffff';
      rctx.fillRect(px - 2, py - 2, 4, 4);
    }
  }
}
