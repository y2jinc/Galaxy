import {
  WORLD_WIDTH,
  WORLD_HEIGHT,
  STATION_POS,
  HULLS,
  MODULES,
  LOOT_ITEMS,
  SECTORS,
  PRESETS,
  COMMUNITY_LEVELS,
  AI_CALLSIGNS,
  FACTIONS,
  BOUNTY_TARGETS,
  ENCOUNTER_TEMPLATES,
  WINGMEN_ROSTER,
  WINGMAN_EXP_TABLE,
  STATIONS,
  SHIP_PAINTS,
  ENGINE_TRAILS,
  TUTORIAL_STEPS,
  TUTORIAL_DONE_STEP,
  findModule,
} from './data.js';
import { audio } from './audio.js';

const SAVE_KEY = 'driftwood_sector_save_v1';

let nextEntityId = 1;
const uid = () => nextEntityId++;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function angleLerp(current, target, t) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * t;
}

export function createDefaultProfile() {
  return {
    callsign: '드리프터-01',
    credits: 120,
    hullId: 'drifter',
    ownedHulls: ['drifter'],
    equipped: {
      weapon: 'pulse_1',
      shield: 'barrier_1',
      engine: 'ion_1',
      utility: 'miner_1',
    },
    ownedModules: {
      weapon: ['pulse_1'],
      shield: ['barrier_1'],
      engine: ['ion_1'],
      utility: ['miner_1'],
    },
    sectorId: 'tier1',
    dockedStationId: 'tier1',
    paintId: 'cyan',
    ownedPaints: ['cyan', 'amber'],
    trailId: 'mint',
    ownedTrails: ['mint', 'gold'],
    preset: 'mine',
    autoWarpHp: true,
    autoWarpFull: false,
    communityProgress: 160,
    unbankedCargo: [],
    currentHp: null,
    reputation: {
      pioneer: 0,
      merchant: 0,
      bounty: 0,
    },
    availableContracts: [],
    activeContracts: [],
    hiredWingmen: [],
    activeWingmen: [],
    tutorialStep: 0,
    tutorialFlags: {
      minedCount: 0,
      boughtUpgrade: false,
      switchedMode: false,
      usedSkill: false,
    },
    stats: {
      sorties: 0,
      extractions: 0,
      rescues: 0,
      piratesDefeated: 0,
      oresMined: 0,
      contractsCompleted: 0,
      encountersResolved: 0,
    },
  };
}

export class GameSimulation {
  constructor() {
    this.profile = this.loadProfile();
    this.docked = true;
    this.lastSummary = null;
    this.time = 0;

    this.ships = [];
    this.asteroids = [];
    this.crates = [];
    this.projectiles = [];
    this.beams = [];
    this.particles = [];
    this.shockwaves = [];
    this.floatingTexts = [];
    this.beacons = [];
    this.anomalies = [];
    this.drones = [];
    this.remotePeers = new Map();
    this.mpConnected = false;
    this.mpClientId = null;
    this.onlinePlayersCount = 1;
    this.onBeaconSent = null;
    this.onChatSent = null;
    this.onEmoteSent = null;
    this.onRaidSummon = null;
    this.onBossHit = null;
    this.activeRaidInfo = null;
    this.marketTrends = {};
    this.activeEncounter = null;
    this.encounterResult = null;
    this.logs = [];
    this.toast = null;

    this.player = null;
    this.manualTarget = null;
    this.manualWaypoint = null;
    this.hoverEntity = null;
    this.trackedContractId = null;

    this.stationTurretCooldown = 0;
    this.eventTimer = 18;
    this.anomalyTimer = 20;
    this.pirateRespawnTimer = 6;
    this.ambientTraderTimer = 14;
    this.lastAlertState = null;

    this.rollMarketTrends();
    if (!this.profile.availableContracts || this.profile.availableContracts.length === 0) {
      this.refreshContracts(false);
    }

    this.initSector(this.profile.sectorId);
    this.createPlayerEntity(true);
    this.addLog('시스템', '드리프트우드 정거장에 접속했습니다. 출항을 준비하세요.', 'info');
  }

  loadProfile() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return createDefaultProfile();
      const parsed = JSON.parse(raw);
      const base = createDefaultProfile();
      return {
        ...base,
        ...parsed,
        equipped: { ...base.equipped, ...(parsed.equipped || {}) },
        ownedModules: { ...base.ownedModules, ...(parsed.ownedModules || {}) },
        reputation: { ...base.reputation, ...(parsed.reputation || {}) },
        availableContracts: Array.isArray(parsed.availableContracts) ? parsed.availableContracts : [],
        activeContracts: Array.isArray(parsed.activeContracts) ? parsed.activeContracts : [],
        hiredWingmen: Array.isArray(parsed.hiredWingmen) ? parsed.hiredWingmen : [],
        activeWingmen: Array.isArray(parsed.activeWingmen) ? parsed.activeWingmen : [],
        ownedPaints: Array.isArray(parsed.ownedPaints) ? parsed.ownedPaints : ['cyan', 'amber'],
        ownedTrails: Array.isArray(parsed.ownedTrails) ? parsed.ownedTrails : ['mint', 'gold'],
        paintId: parsed.paintId || 'cyan',
        trailId: parsed.trailId || 'mint',
        dockedStationId: parsed.dockedStationId || parsed.sectorId || 'tier1',
        tutorialFlags: { ...base.tutorialFlags, ...(parsed.tutorialFlags || {}) },
        tutorialStep: typeof parsed.tutorialStep === 'number' ? parsed.tutorialStep : 0,
        stats: { ...base.stats, ...(parsed.stats || {}) },
      };
    } catch {
      return createDefaultProfile();
    }
  }

  saveProfile() {
    try {
      if (this.player) {
        this.profile.currentHp = Math.round(this.player.hp);
      }
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.profile));
    } catch {
      // Ignore storage quota errors
    }
  }

  resetSave() {
    localStorage.removeItem(SAVE_KEY);
    this.profile = createDefaultProfile();
    this.docked = true;
    this.lastSummary = null;
    this.initSector(this.profile.sectorId);
    this.createPlayerEntity(true);
    this.addLog('시스템', '저장 데이터가 초기화되었습니다.', 'info');
  }

  getCommunityLevel() {
    let unlocked = 0;
    for (const lvl of COMMUNITY_LEVELS) {
      if (this.profile.communityProgress >= lvl.goal) unlocked = lvl.level;
    }
    return unlocked;
  }

  isTutorialActive() {
    return (this.profile.tutorialStep ?? 0) < TUTORIAL_DONE_STEP;
  }

  getTutorialInfo() {
    if (!this.isTutorialActive()) return null;
    const step = this.profile.tutorialStep;
    const def = TUTORIAL_STEPS[step];
    const flags = this.profile.tutorialFlags;
    let progressText = '';
    if (step === 1) {
      progressText = `광석 채굴 ${Math.min(3, flags.minedCount)} / 3`;
    } else if (step === 4) {
      progressText = this.hasBoughtAnyUpgrade()
        ? '✔ 장비 구매 완료 · 이제 [출항하기]를 누르세요'
        : '장비 1개 구매 대기 중';
    } else if (step === 5) {
      const m = flags.switchedMode ? '✔' : '○';
      const s = flags.usedSkill ? '✔' : '○';
      progressText = `${m} [1] 모드 전환   ${s} [2] 전술 스킬`;
    }
    return { ...def, progressText };
  }

  getUnlocks() {
    const s = this.profile.tutorialStep ?? 0;
    return {
      warp: s >= 2,
      trade: s >= 3,
      hangar: s >= 4,
      modesAndSkills: s >= 5,
      radar: s >= 5,
      beacon: s >= 6,
      autoSafety: s >= 6,
      advancedSectors: s >= TUTORIAL_DONE_STEP,
      community: s >= TUTORIAL_DONE_STEP,
    };
  }

  advanceTutorial(expectedStep, unlockMsg = '') {
    if (this.profile.tutorialStep !== expectedStep) return;
    const def = TUTORIAL_STEPS[expectedStep];
    const reward = def ? def.reward : 0;
    this.profile.tutorialStep = expectedStep + 1;
    if (reward > 0) {
      this.profile.credits += reward;
    }
    const rewardStr = reward > 0 ? ` (+${reward} CR)` : '';
    if (this.profile.tutorialStep >= TUTORIAL_DONE_STEP) {
      this.addLog('튜토리얼', `🎉 모든 튜토리얼 완료! 전체 기능이 해금되었습니다.${rewardStr}`, 'good');
      this.showToast(`🎉 튜토리얼 완료! Tier 2·3 성계와 전체 기능 해금!${rewardStr}`, 4.5);
      audio.playWarpComplete();
    } else if (unlockMsg) {
      this.addLog('해금', `🔓 ${unlockMsg}${rewardStr}`, 'good');
      this.showToast(`🔓 ${unlockMsg}${rewardStr}`, 4.0);
      audio.playSell();
    }
    this.saveProfile();
  }

  skipTutorial() {
    this.profile.tutorialStep = TUTORIAL_DONE_STEP;
    this.addLog('튜토리얼', '튜토리얼을 건너뛰어 모든 기능을 개방했습니다.', 'info');
    this.showToast('🔓 전체 기능이 개방되었습니다!', 3.2);
    audio.playChime(660, 0.14, 0.045);
    this.saveProfile();
  }

  restartTutorial() {
    this.profile.tutorialStep = 0;
    this.profile.tutorialFlags = {
      minedCount: 0,
      boughtUpgrade: false,
      switchedMode: false,
      usedSkill: false,
    };
    this.profile.preset = 'mine';
    this.profile.sectorId = 'tier1';
    this.docked = true;
    this.lastSummary = null;
    this.initSector('tier1');
    this.createPlayerEntity(true);
    this.addLog('튜토리얼', '튜토리얼을 처음부터 다시 시작합니다.', 'info');
    this.saveProfile();
  }

  getCurrentStation() {
    const id = this.docked ? (this.profile.dockedStationId || this.sector.id) : this.sector.id;
    return STATIONS[id] || STATIONS.tier1;
  }

  rollMarketTrends() {
    this.marketTrends = {};
    for (const id of Object.keys(LOOT_ITEMS)) {
      this.marketTrends[id] = Number((0.92 + Math.random() * 0.24).toFixed(2));
    }
  }

  getItemSellPrice(itemId, stationId = this.getCurrentStation().id) {
    const item = LOOT_ITEMS[itemId];
    if (!item) return 0;
    const st = STATIONS[stationId] || STATIONS.tier1;
    const stationBonus = st.priceBonus?.[itemId] || 1.0;
    const trend = this.marketTrends[itemId] || 1.0;
    return Math.max(1, Math.round(item.value * stationBonus * trend * this.getTradeMultiplier()));
  }

  buyTradeGood(itemId) {
    const item = LOOT_ITEMS[itemId];
    const stats = this.getPlayerDerivedStats();
    if (!item || !item.buyPrice) return false;
    if (this.profile.unbankedCargo.length >= stats.cargoCap) {
      this.showToast('화물칸이 가득 차 교역품을 실을 수 없습니다.');
      return false;
    }
    if (this.profile.credits < item.buyPrice) {
      this.showToast('크레딧이 부족합니다.');
      return false;
    }
    this.profile.credits -= item.buyPrice;
    this.profile.unbankedCargo.push(itemId);
    this.addLog('교역', `[${item.name}] 1개를 ${item.buyPrice} CR에 매입했습니다. 다른 정거장에 판매해 차익을 얻으세요!`, 'info');
    audio.playChime(587.33, 0.1, 0.04);
    this.saveProfile();
    return true;
  }

  buyOrEquipPaint(paintId) {
    const p = SHIP_PAINTS[paintId];
    if (!p) return false;
    if (!this.profile.ownedPaints.includes(paintId)) {
      if (this.profile.credits < p.price) return false;
      this.profile.credits -= p.price;
      this.profile.ownedPaints.push(paintId);
      this.addLog('도색', `함선 도색 [${p.name}]을(를) 구매했습니다!`, 'good');
      audio.playSell();
    }
    this.profile.paintId = paintId;
    if (this.player) this.player.paintId = paintId;
    this.saveProfile();
    return true;
  }

  buyOrEquipTrail(trailId) {
    const tr = ENGINE_TRAILS[trailId];
    if (!tr) return false;
    if (!this.profile.ownedTrails.includes(trailId)) {
      if (this.profile.credits < tr.price) return false;
      this.profile.credits -= tr.price;
      this.profile.ownedTrails.push(trailId);
      this.addLog('도색', `엔진 궤적 [${tr.name}]을(를) 구매했습니다!`, 'good');
      audio.playSell();
    }
    this.profile.trailId = trailId;
    this.saveProfile();
    return true;
  }

  getPlayerTrailColor(trailId = this.profile.trailId) {
    const tr = ENGINE_TRAILS[trailId] || ENGINE_TRAILS.mint;
    if (tr.color === 'rainbow') {
      const palette = ['#6be3d4', '#7cc4ff', '#c792ff', '#ff85a2', '#ffd978', '#7ce38b'];
      return palette[Math.floor(this.time * 5) % palette.length];
    }
    return tr.color;
  }

  // --- Real-Time Multiplayer Peers ---

  syncRemotePeers(peers) {
    const seen = new Set();
    for (const raw of peers) {
      if (raw.docked) continue;
      seen.add(raw.id);
      const existing = this.remotePeers.get(raw.id);
      if (existing) {
        existing.targetX = raw.x;
        existing.targetY = raw.y;
        existing.targetAngle = raw.angle;
        existing.callsign = `👤 ${raw.callsign}`;
        existing.sprite = raw.sprite || 'drifter';
        existing.paintId = raw.paintId || 'cyan';
        existing.trailId = raw.trailId || 'mint';
        existing.hp = raw.hp;
        existing.maxHp = raw.maxHp;
        existing.shield = raw.shield;
        existing.maxShield = raw.maxShield;
        existing.warpActive = raw.warpActive;
        existing.cloakTimer = raw.cloakTimer || 0;
        existing.bubble = raw.bubble ? { text: raw.bubble, life: 1, maxLife: 1 } : null;
      } else {
        this.remotePeers.set(raw.id, {
          id: raw.id,
          isPlayer: false,
          isRemotePlayer: true,
          faction: 'ally',
          role: 'remote',
          callsign: `👤 ${raw.callsign}`,
          sprite: raw.sprite || 'drifter',
          paintId: raw.paintId || 'cyan',
          trailId: raw.trailId || 'mint',
          x: raw.x,
          y: raw.y,
          targetX: raw.x,
          targetY: raw.y,
          angle: raw.angle || 0,
          targetAngle: raw.angle || 0,
          radius: 15,
          hp: raw.hp || 100,
          maxHp: raw.maxHp || 100,
          shield: raw.shield || 50,
          maxShield: raw.maxShield || 50,
          warpActive: Boolean(raw.warpActive),
          cloakTimer: raw.cloakTimer || 0,
          shieldPulse: 0,
          bubble: raw.bubble ? { text: raw.bubble, life: 1, maxLife: 1 } : null,
          trailTimer: 0,
        });
      }
    }
    for (const id of [...this.remotePeers.keys()]) {
      if (!seen.has(id)) this.remotePeers.delete(id);
    }
  }

  receiveRemoteBeacon(msg) {
    this.beacons.push({
      id: uid(),
      kind: msg.kind,
      x: msg.x,
      y: msg.y,
      life: 9.0,
      maxLife: 9.0,
      ownerId: msg.fromId,
    });
    const label = msg.kind === 'distress' ? '🆘 구조 요청' : '💎 광맥/집결 신호';
    this.addLog('멀티', `👤 ${msg.callsign}님이 [${label}] 신호탄을 발사했습니다!`, msg.kind === 'distress' ? 'warn' : 'info');
    this.showToast(`👤 ${msg.callsign}: ${label} 발신!`);
    audio.playBeacon(msg.kind === 'distress');
  }

  // --- Real-Time Chat & Emotes ---

  sendChat(text) {
    const clean = String(text || '').trim().slice(0, 80);
    if (!clean) return false;
    if (this.mpConnected && this.onChatSent) {
      this.onChatSent(clean);
    } else {
      this.addLog('채팅', `${this.profile.callsign}: ${clean}`, 'info');
      if (this.player && !this.docked) {
        this.addFloatingText(this.player.x, this.player.y - 30, clean.slice(0, 18), '#e2e8f5');
      }
      audio.playEmote();
    }
    return true;
  }

  receiveRemoteChat(msg) {
    const isMe = msg.fromId === this.mpClientId;
    this.addLog('채팅', `${isMe ? '' : '👤 '}${msg.callsign}: ${msg.text}`, 'info');
    if (isMe && this.player && !this.docked) {
      this.addFloatingText(this.player.x, this.player.y - 30, msg.text.slice(0, 18), '#6be3d4');
    } else {
      const peer = this.remotePeers.get(msg.fromId);
      if (peer) {
        this.addFloatingText(peer.x, peer.y - 30, msg.text.slice(0, 18), '#b3fff4');
      }
    }
    audio.playEmote();
  }

  sendEmote(emoji) {
    if (this.player && !this.docked) {
      this.setBubble(this.player, emoji, 2.5);
    }
    audio.playEmote();
    if (this.mpConnected && this.onEmoteSent) {
      this.onEmoteSent(emoji);
    } else {
      this.addLog('이모티콘', `${this.profile.callsign}: ${emoji}`, 'info');
    }
  }

  receiveRemoteEmote(msg) {
    const isMe = msg.fromId === this.mpClientId;
    if (!isMe) {
      const peer = this.remotePeers.get(msg.fromId);
      if (peer) {
        peer.bubble = { text: msg.emoji, life: 2.5, maxLife: 2.5 };
      }
      this.addLog('이모티콘', `👤 ${msg.callsign}: ${msg.emoji}`, 'info');
      audio.playEmote();
    }
  }

  // --- Shared Co-op Sector Raid Boss ---

  summonCoopRaid() {
    if (this.docked) {
      this.showToast('출항 후 우주에서 협동 레이드 보스를 호출할 수 있습니다!');
      return false;
    }
    if (this.activeRaidInfo) {
      this.focusRaidBoss();
      return true;
    }
    if (this.mpConnected && this.onRaidSummon) {
      this.onRaidSummon();
      return true;
    }
    // Solo / offline fallback Raid Boss
    const tier = this.sector.tier;
    const names = {
      1: '철갑 해적모선 "바실리스크"',
      2: '성운 약탈전함 "레비아탄"',
      3: '공허 지배자 "크라켄 프라임"',
    };
    const localBoss = {
      id: `local_raid_${uid()}`,
      sectorId: this.sector.id,
      name: names[tier] || names[1],
      x: 1560,
      y: 800,
      angle: Math.PI,
      hp: 650 * tier,
      maxHp: 650 * tier,
      shield: 260 * tier,
      maxShield: 260 * tier,
      rewardCredits: 240 * tier,
      loot: tier === 3 ? 'relic' : tier === 2 ? 'quantum' : 'ai_core',
      participants: 1,
      isLocalOnly: true,
    };
    this.onServerRaidSpawn(localBoss);
    return true;
  }

  focusRaidBoss() {
    if (this.docked) return;
    const boss = this.ships.find((s) => s.isRaidBoss);
    if (boss) {
      this.manualTarget = { type: 'ship', id: boss.id };
      this.manualWaypoint = null;
      this.showToast(`🔥 레이드 보스 [${boss.callsign}] 집중 교전!`);
      audio.playChime(580, 0.1, 0.04);
    }
  }

  onServerRaidSpawn(bossData) {
    if (!bossData || bossData.sectorId !== this.sector.id) return;
    this.syncServerRaidBoss(bossData);
    this.addShockwave(bossData.x, bossData.y, 140, '#ff6b78');
    this.addLog('협동 레이드', `🔥 [레이드 보스 출현] ${bossData.name}! 모든 유저·AI 함선 집결!`, 'warn');
    this.showToast(`🔥 협동 보스 레이드 시작: ${bossData.name}`, 4.5);
    audio.playBossHorn();
    // Rally nearby AI Mercenaries toward the Raid Boss!
    for (const s of this.ships) {
      if (s.faction === 'ally' && (s.role === 'merc' || s.role === 'medic')) {
        s.assistTarget = { x: bossData.x, y: bossData.y, timer: 25 };
        this.setBubble(s, '⚔', 2.2);
      }
    }
  }

  syncServerRaidBoss(bossData) {
    if (!bossData) {
      // Remove server-synced boss if ended (keep local-only boss if solo)
      if (this.activeRaidInfo && !this.activeRaidInfo.isLocalOnly) {
        this.ships = this.ships.filter((s) => !s.isRaidBoss);
        this.activeRaidInfo = null;
      }
      return;
    }

    this.activeRaidInfo = bossData;
    let entity = this.ships.find((s) => s.isRaidBoss && s.raidBossId === bossData.id);
    if (!entity) {
      this.ships = this.ships.filter((s) => !s.isRaidBoss);
      entity = {
        id: uid(),
        isPlayer: false,
        isRaidBoss: true,
        isLocalRaidOnly: Boolean(bossData.isLocalOnly),
        raidBossId: bossData.id,
        faction: 'pirate',
        role: 'boss',
        tag: '[레이드]',
        callsign: `🔥 ${bossData.name}`,
        sprite: 'boss',
        x: bossData.x,
        y: bossData.y,
        targetX: bossData.x,
        targetY: bossData.y,
        vx: 0,
        vy: 0,
        angle: bossData.angle || Math.PI,
        radius: 32,
        hp: bossData.hp,
        maxHp: bossData.maxHp,
        shield: bossData.shield,
        maxShield: bossData.maxShield,
        shieldRegen: 6,
        shieldDelay: 0,
        speed: 55,
        damage: 16 * this.sector.pirateScale,
        range: 340,
        fireCooldown: 0.72,
        weaponCooldown: 0.8,
        laserColor: '#ff5c7c',
        bounty: bossData.rewardCredits,
        rewardLoot: bossData.loot,
        waypoint: { x: 1520, y: 800 },
        damagedByPlayer: false,
        bubble: null,
        hitFlash: 0,
        shieldPulse: 0,
        trailTimer: 0,
      };
      this.ships.push(entity);
    } else if (!bossData.isLocalOnly) {
      entity.targetX = bossData.x;
      entity.targetY = bossData.y;
      entity.hp = bossData.hp;
      entity.maxHp = bossData.maxHp;
      entity.shield = bossData.shield;
      entity.maxShield = bossData.maxShield;
    }
  }

  onServerRaidDefeated(msg) {
    const boss = this.ships.find((s) => s.isRaidBoss && s.raidBossId === msg.bossId);
    if (boss) {
      this.spawnBurst(boss.x, boss.y, '#ffd166', 36);
      this.addShockwave(boss.x, boss.y, 190, '#ffd166');
      this.ships = this.ships.filter((s) => s.id !== boss.id);
    }
    this.activeRaidInfo = null;
    audio.playExplosion(true);
    audio.playRaidVictory();

    const participated =
      !msg.contributorIds ||
      msg.contributorIds.length === 0 ||
      msg.contributorIds.includes(this.mpClientId);

    if (participated) {
      this.profile.credits += msg.rewardCredits;
      this.addCargoItems([msg.loot || 'ai_core']);
      this.addReputation('bounty', 35);
      this.addReputation('pioneer', 20);
      this.grantWingmenExp(55);
      this.addCommunityProgress(80, '협동 레이드 보스 격파');
      const lootName = LOOT_ITEMS[msg.loot]?.name || '희귀 유물';
      this.addLog(
        '레이드 승리',
        `🏆 ${msg.bossName} 격파 (막타: ${msg.killer})! 보상 +${msg.rewardCredits} CR & [${lootName}] 획득!`,
        'good'
      );
      this.showToast(`🏆 협동 레이드 승리! +${msg.rewardCredits} CR & ${lootName}`, 5.0);
      this.saveProfile();
    } else {
      this.addLog('레이드', `${msg.bossName}이(가) ${msg.killer}님 일행에게 격파되었습니다.`, 'info');
    }
  }

  addShockwave(x, y, maxR = 70, color = '#6be3d4') {
    this.shockwaves.push({ x, y, r: 8, maxR, color, life: 0.55, maxLife: 0.55 });
  }

  getFactionLevel(factionId) {
    const f = FACTIONS[factionId];
    if (!f) return 0;
    const pts = this.profile.reputation?.[factionId] || 0;
    let lv = 0;
    for (let i = 1; i < f.thresholds.length; i++) {
      if (pts >= f.thresholds[i]) lv = i;
    }
    return lv;
  }

  // --- Wingmen Squad (AI Pilots) ---

  getWingmanRecord(id) {
    return this.profile.hiredWingmen.find((w) => w.id === id) || null;
  }

  hireWingman(id) {
    const def = WINGMEN_ROSTER[id];
    if (!def || this.getWingmanRecord(id)) return false;
    if (this.profile.credits < def.price) return false;

    this.profile.credits -= def.price;
    this.profile.hiredWingmen.push({ id, level: 1, exp: 0 });
    if (this.profile.activeWingmen.length < 2) {
      this.profile.activeWingmen.push(id);
    }
    this.addLog('선술집', `🤝 동료 파일럿 [${def.name}] (${def.roleLabel})을(를) 영입했습니다!`, 'good');
    this.showToast(`🤝 새 동료 영입: ${def.name} (${def.roleLabel})`, 3.6);
    audio.playSell();
    this.saveProfile();
    return true;
  }

  toggleDeployWingman(id) {
    if (!this.getWingmanRecord(id)) return false;
    const idx = this.profile.activeWingmen.indexOf(id);
    if (idx >= 0) {
      this.profile.activeWingmen.splice(idx, 1);
    } else {
      if (this.profile.activeWingmen.length >= 2) {
        this.showToast('편대 동행은 최대 2명까지 가능합니다.');
        return false;
      }
      this.profile.activeWingmen.push(id);
    }
    this.saveProfile();
    return true;
  }

  grantWingmenExp(amount) {
    if (!amount || this.profile.activeWingmen.length === 0) return;
    for (const id of this.profile.activeWingmen) {
      const rec = this.getWingmanRecord(id);
      const def = WINGMEN_ROSTER[id];
      if (!rec || !def) continue;
      rec.exp += amount;
      while (rec.level < WINGMAN_EXP_TABLE.length && rec.exp >= WINGMAN_EXP_TABLE[rec.level]) {
        rec.level += 1;
        this.addLog('편대 성장', `⭐ 동료 [${def.name}] Lv.${rec.level} 레벨업! 능력치가 강화되었습니다.`, 'good');
        this.showToast(`⭐ 동료 [${def.name}] Lv.${rec.level} 달성!`, 3.8);
        audio.playWarpComplete();
        const entity = this.ships.find((s) => s.isWingman && s.wingmanId === id);
        if (entity) {
          const mult = 1 + (rec.level - 1) * 0.14;
          entity.callsign = `★ ${def.name} Lv.${rec.level}`;
          entity.maxHp = Math.round(def.hp * mult);
          entity.hp = entity.maxHp;
          entity.maxShield = Math.round(def.shield * mult);
          entity.shield = entity.maxShield;
          entity.damage = Math.round(def.damage * mult);
          this.setBubble(entity, '⭐', 2.4);
        }
      }
    }
  }

  spawnActiveWingmen() {
    this.ships = this.ships.filter((s) => !s.isWingman);
    if (!this.player) return;
    this.profile.activeWingmen.forEach((id, idx) => {
      const def = WINGMEN_ROSTER[id];
      const rec = this.getWingmanRecord(id);
      if (!def || !rec) return;
      const mult = 1 + (rec.level - 1) * 0.14;
      const offsetY = idx === 0 ? -42 : 42;
      this.ships.push({
        id: uid(),
        isPlayer: false,
        isWingman: true,
        wingmanId: id,
        wingmanRole: def.role,
        faction: 'ally',
        role: 'wingman',
        tag: '★',
        callsign: `★ ${def.name} Lv.${rec.level}`,
        sprite: def.sprite,
        x: clamp(this.player.x - 36, 90, WORLD_WIDTH - 90),
        y: clamp(this.player.y + offsetY, 90, WORLD_HEIGHT - 90),
        vx: 0,
        vy: 0,
        angle: 0,
        radius: 14,
        hp: Math.round(def.hp * mult),
        maxHp: Math.round(def.hp * mult),
        shield: Math.round(def.shield * mult),
        maxShield: Math.round(def.shield * mult),
        shieldRegen: 7 * mult,
        shieldDelay: 0,
        speed: def.speed,
        damage: Math.round(def.damage * mult),
        range: def.range,
        fireCooldown: def.fireCooldown,
        weaponCooldown: 0.2,
        laserColor: def.color,
        isRailgun: def.role === 'sniper',
        miningProgress: 0,
        chatterTimer: randRange(9, 16),
        formationOffset: { x: -46, y: offsetY },
        bubble: { text: '👍', life: 1.8, maxLife: 1.8 },
        hitFlash: 0,
        shieldPulse: 0,
        trailTimer: 0,
      });
    });
  }

  clearWingmenFromSpace() {
    this.ships = this.ships.filter((s) => !s.isWingman);
    this.drones = [];
  }

  addReputation(factionId, delta) {
    const f = FACTIONS[factionId];
    if (!f || !delta) return;
    const prevLv = this.getFactionLevel(factionId);
    const cur = this.profile.reputation[factionId] || 0;
    this.profile.reputation[factionId] = Math.max(0, cur + delta);
    const nextLv = this.getFactionLevel(factionId);
    if (nextLv > prevLv) {
      this.addLog('평판', `⭐ [${f.name}] Lv.${nextLv} 달성! (${f.perkSummary(nextLv)})`, 'good');
      this.showToast(`⭐ ${f.icon} ${f.name} Lv.${nextLv} 달성!`, 4.0);
      audio.playWarpComplete();
    }
  }

  // --- Contracts Board ---

  refreshContracts(save = true) {
    const tier = this.sector ? this.sector.tier : 1;
    const activeIds = new Set(this.profile.activeContracts.map((c) => c.id));
    const list = [];

    // 1. Bounty Hunt
    const eligibleBounties = BOUNTY_TARGETS.filter((b) => b.tier <= Math.max(1, tier));
    const bTarget = pick(eligibleBounties);
    list.push({
      id: `cnt_${uid()}`,
      type: 'bounty',
      faction: 'bounty',
      icon: '🎯',
      title: `현상수배: ${bTarget.name}`,
      desc: `${bTarget.title} "${bTarget.name}"을(를) 섹터에서 추적해 격파하세요.`,
      targetName: bTarget.name,
      progress: 0,
      goal: 1,
      rewardCredits: Math.round(135 * tier),
      rewardRep: 28,
      status: 'available',
    });

    // 2. Blackbox Recovery (Extraction synergy!)
    list.push({
      id: `cnt_${uid()}`,
      type: 'recovery',
      faction: 'pioneer',
      icon: '📦',
      title: '표류 블랙박스 회수 작전',
      desc: '섹터의 [블랙박스 신호]를 회수한 뒤 워프 귀환으로 정거장까지 무사히 가져오세요.',
      progress: 0,
      goal: 1,
      extracted: false,
      rewardCredits: Math.round(145 * tier),
      rewardRep: 30,
      status: 'available',
    });

    // 3. Convoy Escort
    list.push({
      id: `cnt_${uid()}`,
      type: 'escort',
      faction: 'merchant',
      icon: '🚚',
      title: '상단 수송선 밀착 호위',
      desc: '섹터를 통과하는 AI 상단([상단]) 근처에서 20초간 안전하게 동행 호위하세요.',
      progress: 0,
      goal: 20,
      rewardCredits: Math.round(115 * tier),
      rewardRep: 26,
      status: 'available',
    });

    // 4. Resource Mining Order
    const oreId = tier === 1 ? pick(['iron', 'silicon']) : tier === 2 ? pick(['silicon', 'cobalt']) : pick(['cobalt', 'quantum']);
    const ore = LOOT_ITEMS[oreId];
    const oreGoal = tier === 1 ? 4 : 3;
    list.push({
      id: `cnt_${uid()}`,
      type: 'order',
      faction: 'merchant',
      icon: '⛏',
      title: `긴급 납품: ${ore.name} ${oreGoal}개`,
      desc: `${ore.name}을(를) ${oreGoal}개 채굴하면 일반 판매가 외에 추가 납품 보너스를 지급합니다.`,
      itemId: oreId,
      progress: 0,
      goal: oreGoal,
      rewardCredits: Math.round(ore.value * oreGoal * 1.45),
      rewardRep: 24,
      status: 'available',
    });

    this.profile.availableContracts = list.filter((c) => !activeIds.has(c.id));
    if (save) this.saveProfile();
  }

  acceptContract(contractId) {
    if (this.profile.activeContracts.length >= 2) {
      this.showToast('의뢰는 동시에 최대 2개까지 수주할 수 있습니다.');
      return false;
    }
    const idx = this.profile.availableContracts.findIndex((c) => c.id === contractId);
    if (idx === -1) return false;
    const [cnt] = this.profile.availableContracts.splice(idx, 1);
    cnt.status = 'active';
    this.profile.activeContracts.push(cnt);
    this.ensureContractWorldTargets();
    this.addLog('의뢰', `의뢰 수주: [${cnt.title}]`, 'info');
    audio.playChime(587.33, 0.12, 0.04);
    this.saveProfile();
    return true;
  }

  abandonContract(contractId) {
    this.profile.activeContracts = this.profile.activeContracts.filter((c) => c.id !== contractId);
    this.anomalies = this.anomalies.filter((a) => a.contractId !== contractId);
    if (this.trackedContractId === contractId) this.trackedContractId = null;
    this.saveProfile();
  }

  ensureContractWorldTargets() {
    for (const c of this.profile.activeContracts) {
      if (c.status !== 'active') continue;
      if (c.type === 'bounty') {
        const exists = this.ships.some((s) => s.contractId === c.id);
        if (!exists) {
          this.spawnBountyPirate(c);
        }
      } else if (c.type === 'recovery' && c.progress < c.goal) {
        const exists = this.anomalies.some((a) => a.contractId === c.id);
        if (!exists) {
          this.anomalies.push({
            id: uid(),
            kind: 'contract_box',
            contractId: c.id,
            label: '📦 의뢰: 블랙박스',
            x: randRange(WORLD_WIDTH * 0.42, WORLD_WIDTH - 220),
            y: randRange(200, WORLD_HEIGHT - 200),
            radius: 20,
          });
        }
      }
    }
  }

  spawnBountyPirate(contract) {
    const scale = this.sector.pirateScale * 1.2;
    const x = randRange(WORLD_WIDTH * 0.5, WORLD_WIDTH - 180);
    const y = randRange(180, WORLD_HEIGHT - 180);
    const ship = {
      id: uid(),
      isPlayer: false,
      faction: 'pirate',
      role: 'pirate',
      isBountyTarget: true,
      contractId: contract.id,
      tag: '[수배]',
      callsign: `🎯 ${contract.targetName}`,
      sprite: 'pirate',
      x,
      y,
      vx: 0,
      vy: 0,
      angle: Math.PI,
      radius: 17,
      hp: Math.round(145 * scale),
      maxHp: Math.round(145 * scale),
      shield: Math.round(80 * scale),
      maxShield: Math.round(80 * scale),
      shieldRegen: 4.5,
      shieldDelay: 0,
      speed: 88,
      damage: 12 * scale,
      range: 245,
      fireCooldown: 0.78,
      weaponCooldown: 0.5,
      laserColor: '#ff9a62',
      bounty: Math.round(75 * scale),
      waypoint: this.randomSectorPoint(true),
      damagedByPlayer: false,
      bubble: null,
      hitFlash: 0,
      shieldPulse: 0,
      trailTimer: 0,
    };
    this.ships.push(ship);
    return ship;
  }

  completeContract(contract) {
    if (!contract || contract.status === 'completed') return;
    contract.status = 'completed';
    const merchLv = this.getFactionLevel('merchant');
    const finalCredits = Math.round(contract.rewardCredits * (1 + merchLv * 0.1));
    this.profile.credits += finalCredits;
    this.profile.stats.contractsCompleted = (this.profile.stats.contractsCompleted || 0) + 1;
    this.addReputation(contract.faction, contract.rewardRep);
    this.grantWingmenExp(35);

    const fac = FACTIONS[contract.faction];
    this.addLog('의뢰 완료', `🎉 [${contract.title}] 완료! +${finalCredits} CR (${fac.name} +${contract.rewardRep})`, 'good');
    this.showToast(`🎉 의뢰 완료: ${contract.title} (+${finalCredits} CR)`, 4.2);
    audio.playWarpComplete();

    this.profile.activeContracts = this.profile.activeContracts.filter((c) => c.id !== contract.id);
    if (this.trackedContractId === contract.id) {
      this.trackedContractId = null;
    }
    if (this.profile.availableContracts.length < 2) {
      this.refreshContracts(false);
    }
    this.saveProfile();
  }

  focusContract(contractId) {
    if (this.docked || !this.player) return;
    const c = this.profile.activeContracts.find((x) => x.id === contractId);
    if (!c) return;

    // Toggle tracking off if already tracking this contract
    if (this.trackedContractId === contractId) {
      this.trackedContractId = null;
      this.manualTarget = null;
      this.showToast(`📍 의뢰 추적 해제: ${c.title}`);
      audio.playChime(420, 0.08, 0.03);
      return;
    }

    this.trackedContractId = contractId;
    this.manualWaypoint = null;
    this.manualTarget = null;

    if (c.type === 'bounty') {
      this.ensureContractWorldTargets();
      this.showToast(`🎯 추적 활성화: 현상수배 [${c.targetName}]`);
    } else if (c.type === 'recovery') {
      if (c.progress >= c.goal) {
        this.showToast('📦 블랙박스 회수 완료! [4] 워프 귀환으로 복귀하세요');
      } else {
        this.ensureContractWorldTargets();
        this.showToast('🎯 추적 활성화: 블랙박스 신호로 이동');
      }
    } else if (c.type === 'escort') {
      this.showToast('🎯 추적 활성화: AI 상단 밀착 호위');
    } else if (c.type === 'order') {
      const ore = LOOT_ITEMS[c.itemId];
      // Ensure at least one matching ore asteroid exists in the current sector
      const exists = this.asteroids.some((a) => a.itemId === c.itemId);
      if (!exists) {
        this.asteroids.push({
          id: uid(),
          kind: 'asteroid',
          sprite: 'asteroid_common',
          x: clamp(this.player.x + randRange(-260, 260), 180, WORLD_WIDTH - 180),
          y: clamp(this.player.y + randRange(-220, 220), 160, WORLD_HEIGHT - 160),
          radius: 18,
          rot: randRange(0, Math.PI * 2),
          rotSpeed: 0.1,
          itemId: c.itemId,
          charges: 2,
          maxCharges: 2,
        });
      }
      this.showToast(`🎯 추적 활성화: ${ore.name} 우선 채굴`);
    }
    audio.playChime(580, 0.1, 0.04);
  }

  // --- Cosmic Anomalies & Encounters ---

  spawnAnomaly() {
    const regularCount = this.anomalies.filter((a) => a.kind === 'encounter').length;
    if (regularCount >= 3) return;
    let x, y;
    for (let i = 0; i < 15; i++) {
      x = randRange(320, WORLD_WIDTH - 200);
      y = randRange(180, WORLD_HEIGHT - 180);
      if (Math.hypot(x - STATION_POS.x, y - STATION_POS.y) > 280) break;
    }
    const tpl = pick(ENCOUNTER_TEMPLATES);
    this.anomalies.push({
      id: uid(),
      kind: 'encounter',
      templateId: tpl.id,
      label: '? 미지 신호',
      x,
      y,
      radius: 19,
    });
  }

  focusNearestAnomaly() {
    if (this.docked || !this.player) return;
    const list = this.anomalies.filter((a) => a.kind === 'encounter');
    if (list.length === 0) return;
    list.sort((a, b) => dist(a, this.player) - dist(b, this.player));
    const nearest = list[0];
    this.manualTarget = { type: 'anomaly', id: nearest.id };
    this.manualWaypoint = null;
    this.showToast('❓ 가까운 미지 신호를 조사하러 이동합니다!');
    audio.playChime(600, 0.1, 0.035);
  }

  triggerAnomaly(anomaly) {
    if (anomaly.kind === 'contract_box') {
      this.anomalies = this.anomalies.filter((a) => a.id !== anomaly.id);
      const cnt = this.profile.activeContracts.find((c) => c.id === anomaly.contractId);
      if (cnt) {
        cnt.progress = cnt.goal;
        this.setBubble(this.player, '📦', 2.4);
        this.addFloatingText(this.player.x, this.player.y - 24, '블랙박스 회수 완료!', '#6be3d4');
        this.addLog('의뢰', '📦 블랙박스를 회수했습니다! 정거장으로 워프 귀환하면 보상이 지급됩니다.', 'good');
        this.showToast('📦 블랙박스 회수 완료! [4] 워프 귀환으로 정거장에 복귀하세요', 4.2);
        audio.playLoot();
      }
      if (this.manualTarget?.id === anomaly.id) this.manualTarget = null;
      this.saveProfile();
      return;
    }

    const tpl = ENCOUNTER_TEMPLATES.find((e) => e.id === anomaly.templateId) || pick(ENCOUNTER_TEMPLATES);
    this.activeEncounter = {
      anomalyId: anomaly.id,
      template: tpl,
    };
    this.encounterResult = null;
    if (this.manualTarget?.id === anomaly.id) this.manualTarget = null;
    audio.playChime(659.25, 0.14, 0.045);
  }

  addCargoItems(itemIds) {
    const stats = this.getPlayerDerivedStats();
    let added = 0;
    let overflowCr = 0;
    for (const id of itemIds) {
      if (this.profile.unbankedCargo.length < stats.cargoCap) {
        this.profile.unbankedCargo.push(id);
        added++;
      } else {
        const item = LOOT_ITEMS[id];
        if (item) {
          this.profile.credits += item.value;
          overflowCr += item.value;
        }
      }
    }
    return { added, overflowCr };
  }

  resolveEncounterChoice(choiceId) {
    if (!this.activeEncounter || !this.player) return null;
    const tpl = this.activeEncounter.template;
    const choice = tpl.choices.find((c) => c.id === choiceId);
    if (!choice) return null;

    if (choice.cost && this.profile.credits < choice.cost) {
      this.showToast('크레딧이 부족합니다.');
      return null;
    }
    if (choice.cost) {
      this.profile.credits -= choice.cost;
    }

    const p = this.player;
    const pioneerLv = this.getFactionLevel('pioneer');
    const luck = Math.min(0.88, 0.58 + pioneerLv * 0.08);
    let resultText = '';
    let tone = 'good';

    switch (choice.effect) {
      case 'safe_loot': {
        this.addCargoItems([pick(this.sector.orePool), 'scrap']);
        this.addReputation('pioneer', 12);
        resultText = '안전하게 외장 부품과 광석 2개를 회수했습니다! (개척단 평판 +12)';
        break;
      }
      case 'risk_hack': {
        if (Math.random() < luck) {
          this.addCargoItems([this.sector.tier >= 2 ? 'relic' : 'ai_core']);
          this.profile.credits += 95;
          this.addReputation('pioneer', 22);
          resultText = '🎉 해킹 대성공! 고가 유물과 +95 CR을 획득했습니다! (개척단 +22)';
        } else {
          p.shield = Math.max(0, p.shield - Math.round(p.maxShield * 0.6));
          this.spawnPirateNearPlayer();
          tone = 'warn';
          resultText = '⚠ 보안 경보 발동! 실드가 크게 흔들렸고 해적 1기가 신호를 듣고 접근합니다!';
        }
        break;
      }
      case 'scan_data': {
        this.profile.credits += 55;
        this.addReputation('pioneer', 18);
        resultText = '정밀 스캔 데이터를 정거장에 송신해 +55 CR과 개척단 평판 +18을 얻었습니다.';
        break;
      }
      case 'mystery_box': {
        this.addReputation('merchant', 10);
        if (Math.random() < luck) {
          this.addCargoItems([this.sector.richOre, 'ai_core']);
          this.profile.credits += 45;
          resultText = '🎁 대박 상자! 희귀 화물 2개와 보너스 +45 CR이 들어 있었습니다!';
        } else {
          this.addCargoItems([pick(this.sector.orePool), 'scrap']);
          resultText = '상자에서 실속 있는 광석과 고철 2개를 챙겼습니다. (상인회 +10)';
        }
        break;
      }
      case 'full_repair': {
        p.hp = p.maxHp;
        p.shield = p.maxShield;
        resultText = '야전 수리팀이 선체와 실드를 100% 말끔히 수리해 주었습니다!';
        break;
      }
      case 'leave': {
        tone = 'info';
        resultText = '상인에게 가볍게 손을 흔들고 다시 항로로 복귀했습니다.';
        break;
      }
      case 'rescue_pod': {
        this.profile.credits += 90;
        this.addReputation('pioneer', 25);
        this.profile.stats.rescues += 1;
        this.spawnPirateNearPlayer();
        resultText = '🆘 승무원을 무사히 구조했습니다! 사례금 +90 CR (개척단 +25). 근처 해적이 접근 중입니다!';
        break;
      }
      case 'relay_pod': {
        this.profile.credits += 35;
        this.addReputation('merchant', 12);
        resultText = '정거장 구난대에 좌표를 중계했습니다. (+35 CR, 상인회 +12)';
        break;
      }
      case 'loot_pod': {
        this.addCargoItems([this.sector.richOre, 'scrap']);
        this.addReputation('pioneer', -10);
        tone = 'warn';
        resultText = '표류 화물 2개를 챙겼습니다. (자유 개척단 평판 -10)';
        break;
      }
      case 'drone_overclock': {
        p.overclockTimer = 12;
        this.addCargoItems([pick(this.sector.orePool), pick(this.sector.orePool)]);
        this.addReputation('pioneer', 15);
        resultText = '🤖 드론 도크 재가동! 광석 2개를 넘겨받고 12초간 채굴·이동 가속 버프를 얻었습니다.';
        break;
      }
      case 'drone_dismantle': {
        this.addCargoItems([this.sector.richOre]);
        this.profile.credits += 45;
        this.addReputation('merchant', 12);
        resultText = '희귀 광물 1개와 부품 수익 +45 CR을 확보했습니다! (상인회 +12)';
        break;
      }
      case 'nebula_risk': {
        p.hp = Math.max(15, p.hp - Math.round(p.maxHp * 0.15));
        this.addCargoItems([this.sector.richOre, this.sector.tier >= 2 ? 'quantum' : 'cobalt']);
        this.addReputation('pioneer', 16);
        resultText = '🌌 성운 방사선을 뚫고 희귀 결정 2개를 확보했습니다! (체력 -15%, 개척단 +16)';
        break;
      }
      case 'nebula_safe': {
        this.profile.credits += 45;
        this.addReputation('pioneer', 14);
        resultText = '안전하게 외곽 샘플을 채취해 +45 CR과 개척단 평판 +14를 얻었습니다.';
        break;
      }
      case 'summon_merc': {
        const merc = this.spawnAIShip('merc');
        merc.x = clamp(p.x + randRange(-90, 90), 90, WORLD_WIDTH - 90);
        merc.y = clamp(p.y + randRange(-90, 90), 90, WORLD_HEIGHT - 90);
        merc.assistTarget = { x: p.x, y: p.y, timer: 18 };
        this.setBubble(merc, '⚔', 2.4);
        this.profile.credits += 40;
        this.addReputation('bounty', 20);
        resultText = `⚔ 용병 함선 [${merc.callsign}]이(가) 즉시 합류했습니다! (+40 CR, 현상금 길드 +20)`;
        break;
      }
      case 'intel_merc': {
        this.profile.credits += 30;
        this.addReputation('bounty', 10);
        resultText = '용병대에 해적 위치 정보를 공유했습니다. (+30 CR, 현상금 길드 +10)';
        break;
      }
      case 'free_heal': {
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.45));
        p.shield = p.maxShield;
        resultText = '🔧 정비 위성이 선체 체력 +45%와 실드를 완전히 복구해 주었습니다!';
        break;
      }
      case 'trade_nano': {
        this.addCargoItems([this.sector.richOre, 'ai_core']);
        this.addReputation('merchant', 15);
        resultText = '나노 코어 교환으로 고가 화물 2개를 확보했습니다! (상인회 +15)';
        break;
      }
      case 'vault_open': {
        this.addCargoItems([this.sector.tier >= 2 ? 'relic' : 'ai_core']);
        this.spawnPirateNearPlayer();
        this.addReputation('bounty', 14);
        resultText = '💎 보관함에서 귀중한 유물을 확보했습니다! 경보를 들은 해적이 다가옵니다.';
        break;
      }
      case 'vault_donate': {
        this.addCommunityProgress(65, '심우주 공명 신호 기증');
        this.profile.credits += 50;
        this.addReputation('pioneer', 20);
        resultText = '📡 정거장 공동 프로젝트에 신호를 기증했습니다! (+65 기여, +50 CR, 개척단 +20)';
        break;
      }
      default:
        resultText = '조사를 마쳤습니다.';
    }

    this.anomalies = this.anomalies.filter((a) => a.id !== this.activeEncounter.anomalyId);
    this.profile.stats.encountersResolved = (this.profile.stats.encountersResolved || 0) + 1;
    this.grantWingmenExp(15);
    this.addLog('조우', `${tpl.title}: ${resultText}`, tone);
    this.encounterResult = { title: tpl.title, icon: tpl.icon, text: resultText, tone };
    this.activeEncounter = null;
    audio.playSell();
    this.saveProfile();
    return this.encounterResult;
  }

  closeEncounterResult() {
    this.encounterResult = null;
  }

  spawnPirateNearPlayer() {
    if (!this.player) return;
    const pr = this.spawnPirate('pirate');
    const ang = randRange(0, Math.PI * 2);
    pr.x = clamp(this.player.x + Math.cos(ang) * 320, 120, WORLD_WIDTH - 120);
    pr.y = clamp(this.player.y + Math.sin(ang) * 320, 120, WORLD_HEIGHT - 120);
    return pr;
  }

  getPlayerDerivedStats() {
    const hull = HULLS[this.profile.hullId] || HULLS.drifter;
    const weapon = findModule('weapon', this.profile.equipped.weapon);
    const shield = findModule('shield', this.profile.equipped.shield);
    const engine = findModule('engine', this.profile.equipped.engine);
    const utility = findModule('utility', this.profile.equipped.utility);

    const pioneerLv = this.getFactionLevel('pioneer');
    const bountyLv = this.getFactionLevel('bounty');

    return {
      hull,
      weapon,
      shield,
      engine,
      utility,
      maxHp: hull.maxHp,
      maxShield: hull.baseShield + shield.shieldBonus,
      shieldRegen: shield.regen,
      cargoCap: hull.cargoCap + (utility.cargoBonus || 0),
      speed: hull.speed * engine.speedMult,
      damage: weapon.damage * hull.damageMult * (1 + bountyLv * 0.08),
      miningPower: hull.miningMult * (utility.miningBonus || 1.0) * (1 + pioneerLv * 0.1),
      warpTime: engine.warpTime,
      repairPower: hull.allyRepairAura + (utility.repairPower || 0),
    };
  }

  createPlayerEntity(resetPos = false) {
    const stats = this.getPlayerDerivedStats();
    const prevHp = this.profile.currentHp != null ? clamp(this.profile.currentHp, 20, stats.maxHp) : stats.maxHp;

    this.player = {
      id: 'player',
      isPlayer: true,
      faction: 'ally',
      role: 'player',
      callsign: this.profile.callsign,
      sprite: stats.hull.sprite,
      paintId: this.profile.paintId || 'cyan',
      x: resetPos ? STATION_POS.x + 86 : (this.player?.x ?? STATION_POS.x + 86),
      y: resetPos ? STATION_POS.y + randRange(-25, 25) : (this.player?.y ?? STATION_POS.y),
      vx: 0,
      vy: 0,
      angle: 0,
      radius: 15,
      hp: prevHp,
      maxHp: stats.maxHp,
      shield: stats.maxShield,
      maxShield: stats.maxShield,
      shieldRegen: stats.shieldRegen,
      shieldDelay: 0,
      speed: stats.speed,
      weaponCooldown: 0,
      skillCooldown: 0,
      beaconCooldown: 0,
      overclockTimer: 0,
      cloakTimer: 0,
      miningProgress: 0,
      miningTargetId: null,
      isMiningActive: false,
      warpActive: false,
      warpProgress: 0,
      warpJammed: false,
      statusText: '정거장 도킹 중',
      bubble: null,
      escortTick: 0,
      hitFlash: 0,
      shieldPulse: 0,
      trailTimer: 0,
    };
  }

  syncPlayerStats() {
    if (!this.player) return;
    const stats = this.getPlayerDerivedStats();
    const hpRatio = this.player.maxHp > 0 ? this.player.hp / this.player.maxHp : 1;
    this.player.callsign = this.profile.callsign;
    this.player.sprite = stats.hull.sprite;
    this.player.paintId = this.profile.paintId || 'cyan';
    this.player.maxHp = stats.maxHp;
    this.player.hp = clamp(Math.round(stats.maxHp * hpRatio), 1, stats.maxHp);
    this.player.maxShield = stats.maxShield;
    this.player.shield = Math.min(this.player.shield, stats.maxShield);
    this.player.shieldRegen = stats.shieldRegen;
    this.player.speed = stats.speed;
  }

  initSector(sectorId) {
    this.profile.sectorId = sectorId;
    this.sector = SECTORS[sectorId] || SECTORS.tier1;
    this.ships = [];
    this.asteroids = [];
    this.crates = [];
    this.projectiles = [];
    this.beams = [];
    this.particles = [];
    this.floatingTexts = [];
    this.beacons = [];
    this.anomalies = [];
    this.drones = [];
    this.activeEncounter = null;
    this.encounterResult = null;
    this.manualTarget = null;
    this.manualWaypoint = null;

    // Spawn asteroids & derelicts distributed away from immediate station docking ring
    for (let i = 0; i < this.sector.asteroidCount; i++) {
      this.spawnAsteroid(Math.random() < 0.16);
    }

    // Spawn a couple of floating derelicts/salvage wrecks
    for (let i = 0; i < 4; i++) {
      this.spawnWreck();
    }

    // Spawn cosmic anomalies (? encounters)
    for (let i = 0; i < 3; i++) {
      this.spawnAnomaly();
    }

    // Spawn allied AI ecosystem
    const extraMerc = this.getCommunityLevel() >= 4 ? 1 : 0;
    const counts = { ...this.sector.allyCount, merc: this.sector.allyCount.merc + extraMerc };
    for (let i = 0; i < counts.miner; i++) this.spawnAIShip('miner');
    for (let i = 0; i < counts.merc; i++) this.spawnAIShip('merc');
    for (let i = 0; i < counts.medic; i++) this.spawnAIShip('medic');
    for (let i = 0; i < counts.trader; i++) this.spawnAIShip('trader');

    // Spawn initial pirates out in the deeper half of the sector
    const initialPirates = Math.max(1, Math.floor(this.sector.maxPirates * 0.65));
    for (let i = 0; i < initialPirates; i++) {
      this.spawnPirate();
    }
  }

  spawnAsteroid(rich = false) {
    let x, y;
    for (let tries = 0; tries < 20; tries++) {
      x = randRange(180, WORLD_WIDTH - 160);
      y = randRange(140, WORLD_HEIGHT - 140);
      if (Math.hypot(x - STATION_POS.x, y - STATION_POS.y) > 250) break;
    }
    const itemId = rich ? this.sector.richOre : pick(this.sector.orePool);
    this.asteroids.push({
      id: uid(),
      kind: rich ? 'rich' : 'asteroid',
      sprite: rich ? 'asteroid_rich' : 'asteroid_common',
      x,
      y,
      radius: rich ? 20 : 18,
      rot: randRange(0, Math.PI * 2),
      rotSpeed: randRange(-0.18, 0.18),
      itemId,
      charges: rich ? 3 : 2,
      maxCharges: rich ? 3 : 2,
    });
  }

  spawnWreck() {
    const x = randRange(700, WORLD_WIDTH - 220);
    const y = randRange(180, WORLD_HEIGHT - 180);
    const itemId = pick(this.sector.pirateLoot);
    this.asteroids.push({
      id: uid(),
      kind: 'wreck',
      sprite: 'wreck',
      x,
      y,
      radius: 17,
      rot: randRange(0, Math.PI * 2),
      rotSpeed: randRange(-0.08, 0.08),
      itemId,
      charges: 2,
      maxCharges: 2,
    });
  }

  spawnAIShip(role) {
    const roleConfig = {
      miner: {
        tag: '[광부]',
        sprite: 'molder',
        hp: 135,
        shield: 65,
        speed: 78,
        damage: 7,
        range: 190,
        cooldown: 0.9,
        color: '#f2c46d',
      },
      merc: {
        tag: '[용병]',
        sprite: 'sentinel',
        hp: 195 * this.sector.pirateScale * 0.78,
        shield: 110 * this.sector.pirateScale * 0.78,
        speed: 102,
        damage: 14 * this.sector.pirateScale * 0.85,
        range: 255,
        cooldown: 0.62,
        color: '#6be3d4',
      },
      medic: {
        tag: '[수리]',
        sprite: 'lantern',
        hp: 150,
        shield: 95,
        speed: 92,
        damage: 8,
        range: 210,
        cooldown: 0.85,
        color: '#7ce38b',
      },
      trader: {
        tag: '[상단]',
        sprite: 'trader',
        hp: 270,
        shield: 130,
        speed: 62,
        damage: 9,
        range: 200,
        cooldown: 0.85,
        color: '#ffd978',
      },
    }[role];

    const angle = randRange(0, Math.PI * 2);
    const radius = role === 'trader' ? randRange(360, 520) : randRange(180, 620);
    const x = clamp(STATION_POS.x + Math.cos(angle) * radius, 140, WORLD_WIDTH - 140);
    const y = clamp(STATION_POS.y + Math.sin(angle) * radius, 140, WORLD_HEIGHT - 140);

    const ship = {
      id: uid(),
      isPlayer: false,
      faction: 'ally',
      role,
      tag: roleConfig.tag,
      callsign: `${roleConfig.tag} ${pick(AI_CALLSIGNS[role])}`,
      sprite: roleConfig.sprite,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: randRange(0, Math.PI * 2),
      radius: role === 'trader' ? 19 : 14,
      hp: Math.round(roleConfig.hp),
      maxHp: Math.round(roleConfig.hp),
      shield: Math.round(roleConfig.shield),
      maxShield: Math.round(roleConfig.shield),
      shieldRegen: 5.5,
      shieldDelay: 0,
      speed: roleConfig.speed,
      damage: roleConfig.damage,
      range: roleConfig.range,
      fireCooldown: roleConfig.cooldown,
      weaponCooldown: randRange(0, 0.5),
      laserColor: roleConfig.color,
      cargoCount: 0,
      cargoCap: 5,
      miningProgress: 0,
      aiState: 'active',
      waypoint: this.randomSectorPoint(role === 'trader'),
      distressCooldown: 0,
      distressActive: false,
      helpedByPlayer: false,
      bubble: null,
      hitFlash: 0,
      shieldPulse: 0,
      trailTimer: 0,
    };

    this.ships.push(ship);
    return ship;
  }

  spawnPirate(forceType = null) {
    const scale = this.sector.pirateScale;
    let role = forceType || 'pirate';
    if (!forceType) {
      if (Math.random() < this.sector.jammerChance) role = 'jammer';
    }

    const isBoss = role === 'boss';
    const isJammer = role === 'jammer';

    const x = randRange(WORLD_WIDTH * 0.52, WORLD_WIDTH - 140);
    const y = randRange(150, WORLD_HEIGHT - 150);

    const maxHp = isBoss ? Math.round(430 * scale) : isJammer ? Math.round(125 * scale) : Math.round(92 * scale);
    const maxShield = isBoss ? Math.round(240 * scale) : isJammer ? Math.round(80 * scale) : Math.round(45 * scale);

    const ship = {
      id: uid(),
      isPlayer: false,
      faction: 'pirate',
      role,
      tag: isBoss ? '[보스]' : isJammer ? '[방해]' : '[해적]',
      callsign: `${isBoss ? '[보스]' : isJammer ? '[방해]' : '[해적]'} ${pick(AI_CALLSIGNS[role])}`,
      sprite: isBoss ? 'boss' : isJammer ? 'jammer' : 'pirate',
      x,
      y,
      vx: 0,
      vy: 0,
      angle: Math.PI,
      radius: isBoss ? 26 : 14,
      hp: maxHp,
      maxHp,
      shield: maxShield,
      maxShield,
      shieldRegen: isBoss ? 8 : 3.5,
      shieldDelay: 0,
      speed: isBoss ? 64 : isJammer ? 92 : 90,
      damage: (isBoss ? 22 : isJammer ? 11 : 10) * scale,
      range: isBoss ? 300 : 230,
      fireCooldown: isBoss ? 0.65 : 0.85,
      weaponCooldown: randRange(0.2, 0.7),
      laserColor: isJammer ? '#d580ff' : '#ff6b78',
      bounty: isBoss ? Math.round(260 * scale) : isJammer ? Math.round(62 * scale) : Math.round(38 * scale),
      waypoint: this.randomSectorPoint(false),
      damagedByPlayer: false,
      bubble: null,
      hitFlash: 0,
      shieldPulse: 0,
      trailTimer: 0,
    };

    this.ships.push(ship);
    if (isBoss) {
      this.addLog('경보', `${ship.callsign}이(가) 섹터에 출현했습니다! 아군과 합류해 격퇴하세요.`, 'warn');
      this.showToast(`⚠ 보스 출현: ${ship.callsign}`);
      audio.playAlert();
    }
    return ship;
  }

  randomSectorPoint(outer = false) {
    return {
      x: outer ? randRange(WORLD_WIDTH * 0.48, WORLD_WIDTH - 180) : randRange(260, WORLD_WIDTH - 220),
      y: randRange(180, WORLD_HEIGHT - 180),
    };
  }

  // --- Player Station Actions ---

  undock(sectorId = this.profile.sectorId) {
    const unlocks = this.getUnlocks();
    const targetSector = unlocks.advancedSectors ? sectorId : 'tier1';
    if (targetSector !== this.sector.id) {
      this.initSector(targetSector);
    }
    this.createPlayerEntity(true);
    this.syncPlayerStats();
    this.player.shield = this.player.maxShield;
    this.player.warpActive = false;
    this.player.warpProgress = 0;
    this.player.statusText = '출항 완료';
    this.docked = false;
    this.lastSummary = null;
    this.profile.stats.sorties += 1;

    if (this.profile.tutorialStep === 0) {
      this.profile.preset = 'mine';
      this.profile.tutorialFlags.minedCount = 0;
      for (let i = 0; i < 3; i++) {
        this.asteroids.push({
          id: uid(),
          kind: i === 2 ? 'rich' : 'asteroid',
          sprite: i === 2 ? 'asteroid_rich' : 'asteroid_common',
          x: STATION_POS.x + 220 + i * 75,
          y: STATION_POS.y + (i - 1) * 70,
          radius: 18,
          rot: randRange(0, Math.PI * 2),
          rotSpeed: 0.1,
          itemId: i === 2 ? 'silicon' : 'iron',
          charges: 2,
          maxCharges: 2,
        });
      }
      this.advanceTutorial(0, '첫 출항 성공! 자동 채굴을 지켜보세요');
    } else if (this.profile.tutorialStep === 4 && this.hasBoughtAnyUpgrade()) {
      this.advanceTutorial(4, '기능 해금: [1] 모드 전환 · [2] 전술 스킬 · 레이더!');
    } else {
      this.showToast(`🚀 ${this.sector.name} 출항!`);
    }

    this.addLog('시스템', `${this.sector.name}로 출항했습니다. (모드: ${this.getPresetObj().label})`, 'info');
    this.ensureContractWorldTargets();
    this.spawnActiveWingmen();
    audio.playChime(523.25, 0.16, 0.045);
    this.saveProfile();
  }

  hasBoughtAnyUpgrade() {
    if (this.profile.tutorialFlags.boughtUpgrade) return true;
    const extraHull = this.profile.ownedHulls.length > 1;
    const extraMod = Object.values(this.profile.ownedModules).some((arr) => arr.length > 1);
    return extraHull || extraMod;
  }

  getPresetObj(id = this.profile.preset) {
    return PRESETS.find((p) => p.id === id) || PRESETS[0];
  }

  setPreset(presetId) {
    if (!this.getUnlocks().modesAndSkills) return;
    if (!PRESETS.some((p) => p.id === presetId)) return;
    this.profile.preset = presetId;
    this.manualTarget = null;
    this.manualWaypoint = null;
    const obj = this.getPresetObj(presetId);
    if (this.player && !this.docked) {
      this.setBubble(this.player, obj.icon, 1.4);
    }
    if (this.profile.tutorialStep === 5) {
      this.profile.tutorialFlags.switchedMode = true;
      this.checkStep5Completion();
    }
    this.saveProfile();
  }

  cycleMode() {
    if (!this.getUnlocks().modesAndSkills) return;
    const idx = PRESETS.findIndex((p) => p.id === this.profile.preset);
    const next = PRESETS[(idx + 1) % PRESETS.length];
    this.setPreset(next.id);
    this.showToast(`${next.icon} 모드 전환: ${next.label}`);
    audio.playChime(440 + ((idx + 1) * 45), 0.1, 0.035);
  }

  checkStep5Completion() {
    if (this.profile.tutorialStep !== 5) return;
    const f = this.profile.tutorialFlags;
    if (f.switchedMode && f.usedSkill) {
      this.advanceTutorial(5, '기능 해금: [3] 동료 호출 신호탄 & 자동 귀환!');
    }
  }

  triggerSkill() {
    if (!this.getUnlocks().modesAndSkills) return false;
    if (this.docked || !this.player) return false;
    if (this.player.skillCooldown > 0) return false;

    const stats = this.getPlayerDerivedStats();
    const util = stats.utility;
    this.player.skillCooldown = util.skillCooldown;
    audio.playSkill();

    if (util.skillId === 'shield_boost') {
      const gain = Math.round(this.player.maxShield * 0.65);
      this.player.shield = Math.min(this.player.maxShield, this.player.shield + gain);
      this.player.shieldPulse = 0.6;
      this.setBubble(this.player, '🛡', 1.6);
      this.addFloatingText(this.player.x, this.player.y - 20, `실드 +${gain}`, '#6be3d4');
      this.spawnBurst(this.player.x, this.player.y, '#6be3d4', 14);
      this.addShockwave(this.player.x, this.player.y, 78, '#6be3d4');
    } else if (util.skillId === 'overclock') {
      this.player.overclockTimer = 8.0;
      this.setBubble(this.player, '⚡', 1.6);
      this.addFloatingText(this.player.x, this.player.y - 20, '채굴 오버클럭!', '#f2c46d');
      this.spawnBurst(this.player.x, this.player.y, '#f2c46d', 14);
      this.addShockwave(this.player.x, this.player.y, 72, '#f2c46d');
    } else if (util.skillId === 'repair_pulse') {
      const healHp = Math.round(this.player.maxHp * 0.35);
      const healShd = Math.round(this.player.maxShield * 0.45);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + healHp);
      this.player.shield = Math.min(this.player.maxShield, this.player.shield + healShd);
      this.setBubble(this.player, '💚', 1.6);
      this.addFloatingText(this.player.x, this.player.y - 22, `광역 수리 +${healHp}`, '#7ce38b');
      this.spawnBurst(this.player.x, this.player.y, '#7ce38b', 18);
      this.addShockwave(this.player.x, this.player.y, 160, '#7ce38b');

      let healedCount = 0;
      for (const s of this.ships) {
        if (s.faction === 'ally' && dist(s, this.player) < 340) {
          s.hp = Math.min(s.maxHp, s.hp + 55);
          s.shield = Math.min(s.maxShield, s.shield + 55);
          this.setBubble(s, '👍', 1.5);
          healedCount++;
        }
      }
      if (healedCount > 0) {
        const bonus = Math.round(healedCount * 16 * stats.hull.coopBonus);
        this.profile.credits += bonus;
        this.addLog('협동', `주변 아군 ${healedCount}척을 수리해 협동 보너스 +${bonus} CR을 받았습니다.`, 'good');
      }
    } else if (util.skillId === 'salvo') {
      const enemies = this.ships
        .filter((s) => s.faction === 'pirate' && dist(s, this.player) < 420)
        .sort((a, b) => dist(a, this.player) - dist(b, this.player))
        .slice(0, 4);
      if (enemies.length === 0) {
        this.player.skillCooldown = 2;
        this.showToast('사거리 내에 적이 없습니다.');
        return false;
      }
      this.setBubble(this.player, '🚀', 1.5);
      for (const target of enemies) {
        for (let m = 0; m < 2; m++) {
          const ang = Math.atan2(target.y - this.player.y, target.x - this.player.x) + randRange(-0.35, 0.35);
          this.projectiles.push({
            id: uid(),
            ownerId: 'player',
            faction: 'ally',
            x: this.player.x,
            y: this.player.y,
            vx: Math.cos(ang) * 320,
            vy: Math.sin(ang) * 320,
            damage: Math.round(stats.damage * 1.45),
            color: '#ffd166',
            life: 2.2,
            homingTargetId: target.id,
            size: 4,
          });
        }
      }
      this.addFloatingText(this.player.x, this.player.y - 22, '미사일 일제 사격!', '#ffd166');
    } else if (util.skillId === 'cloak') {
      this.player.cloakTimer = 7.0;
      this.setBubble(this.player, '👻', 1.8);
      this.addFloatingText(this.player.x, this.player.y - 22, '스텔스 은신 가동!', '#c792ff');
      this.spawnBurst(this.player.x, this.player.y, '#c792ff', 14);
      this.addShockwave(this.player.x, this.player.y, 92, '#c792ff');
    }

    if (this.profile.tutorialStep === 5) {
      this.profile.tutorialFlags.usedSkill = true;
      this.checkStep5Completion();
    }

    return true;
  }

  triggerBeacon() {
    if (!this.getUnlocks().beacon) return false;
    if (this.docked || !this.player) return false;
    if (this.player.beaconCooldown > 0) return false;

    const nearbyPirate = this.ships.find((s) => s.faction === 'pirate' && dist(s, this.player) < 460);
    const kind = nearbyPirate ? 'distress' : 'gather';
    this.player.beaconCooldown = 12;

    this.beacons.push({
      id: uid(),
      kind,
      x: this.player.x,
      y: this.player.y,
      life: 9.0,
      maxLife: 9.0,
      ownerId: 'player',
    });

    if (kind === 'distress') {
      this.setBubble(this.player, '🆘', 2.4);
      this.addLog('통신', '주변 아군에게 [🆘 구조 요청] 신호탄을 발신했습니다!', 'warn');
      this.showToast('🆘 구조 신호 발신 — 근처 용병/수리 봇이 지원 이동합니다');
      audio.playBeacon(true);
      let responders = 0;
      for (const s of this.ships) {
        if (s.faction === 'ally' && (s.role === 'merc' || s.role === 'medic') && dist(s, this.player) < 950) {
          s.assistTarget = { x: this.player.x, y: this.player.y, timer: 10 };
          this.setBubble(s, '⚡', 2.0);
          responders++;
        }
      }
      if (responders > 0) {
        this.addLog('통신', `근처 아군 함선 ${responders}척이 지원 응답을 보냈습니다.`, 'good');
      }
    } else {
      this.setBubble(this.player, '💎', 2.4);
      this.addLog('통신', '주변에 [💎 광맥/집결 신호]를 공유했습니다.', 'info');
      this.showToast('💎 집결 신호 발신 — 주변 광부·호위 봇이 모여듭니다');
      audio.playBeacon(false);
      for (const s of this.ships) {
        if (s.faction === 'ally' && s.role !== 'trader' && dist(s, this.player) < 850) {
          s.assistTarget = { x: this.player.x + randRange(-70, 70), y: this.player.y + randRange(-70, 70), timer: 9 };
          this.setBubble(s, '👍', 1.8);
        }
      }
    }

    if (this.profile.tutorialStep === 6) {
      this.advanceTutorial(6);
    }

    if (this.onBeaconSent) {
      this.onBeaconSent(kind, this.player.x, this.player.y);
    }

    return true;
  }

  toggleWarp() {
    if (!this.getUnlocks().warp) return;
    if (this.docked || !this.player) return;
    if (this.player.warpActive) {
      this.player.warpActive = false;
      this.player.warpProgress = 0;
      this.showToast('워프 귀환이 취소되었습니다.');
    } else {
      this.player.warpActive = true;
      this.player.warpProgress = 0;
      this.setBubble(this.player, '🌀', 1.8);
      this.addLog('워프', '정거장 귀환 워프 드라이브 충전을 시작합니다...', 'info');
      this.showToast('🌀 워프 드라이브 충전 시작! 완료될 때까지 버티세요');
      audio.playWarpStart();
    }
  }

  handleWorldClick(worldX, worldY) {
    if (this.docked || !this.player || this.activeEncounter) return;

    // Check anomaly / contract box click first
    for (const an of this.anomalies) {
      if (dist(an, { x: worldX, y: worldY }) <= an.radius + 26) {
        this.manualTarget = { type: 'anomaly', id: an.id };
        this.manualWaypoint = null;
        this.showToast(`❓ 조사 이동: ${an.label}`);
        audio.playChime(580, 0.09, 0.035);
        return;
      }
    }

    // Check enemy click first
    for (const s of this.ships) {
      if (dist(s, { x: worldX, y: worldY }) <= s.radius + 16) {
        this.manualTarget = { type: 'ship', id: s.id };
        this.manualWaypoint = null;
        this.showToast(s.faction === 'pirate' ? `🎯 목표 지정: ${s.callsign}` : `🛡 동행 지정: ${s.callsign}`);
        audio.playChime(520, 0.08, 0.03);
        return;
      }
    }

    // Check asteroid/wreck click (generous hitbox)
    for (const a of this.asteroids) {
      if (dist(a, { x: worldX, y: worldY }) <= a.radius + 26) {
        this.manualTarget = { type: 'asteroid', id: a.id };
        this.manualWaypoint = null;
        const item = LOOT_ITEMS[a.itemId];
        this.showToast(`⛏ 채굴 목표 변경: ${item.name}`);
        audio.playChime(480, 0.08, 0.03);
        return;
      }
    }

    // Otherwise gentle waypoint
    this.manualTarget = null;
    this.manualWaypoint = { x: clamp(worldX, 90, WORLD_WIDTH - 90), y: clamp(worldY, 90, WORLD_HEIGHT - 90) };
    this.showToast('🧭 지정 지점으로 이동합니다');
  }

  updateHover(worldX, worldY) {
    if (this.docked || this.activeEncounter) {
      this.hoverEntity = null;
      return;
    }
    for (const an of this.anomalies) {
      if (dist(an, { x: worldX, y: worldY }) <= an.radius + 26) {
        this.hoverEntity = { type: 'anomaly', id: an.id };
        return;
      }
    }
    for (const a of this.asteroids) {
      if (dist(a, { x: worldX, y: worldY }) <= a.radius + 26) {
        this.hoverEntity = { type: 'asteroid', id: a.id };
        return;
      }
    }
    for (const s of this.ships) {
      if (dist(s, { x: worldX, y: worldY }) <= s.radius + 18) {
        this.hoverEntity = { type: 'ship', id: s.id };
        return;
      }
    }
    this.hoverEntity = null;
  }

  // --- Economy / Station Shop ---

  getTradeMultiplier() {
    const commBonus = this.getCommunityLevel() >= 2 ? 0.1 : 0;
    const merchBonus = this.getFactionLevel('merchant') * 0.1;
    return 1.0 + commBonus + merchBonus;
  }

  getUnbankedValue(stationId = this.getCurrentStation().id) {
    return this.profile.unbankedCargo.reduce((sum, id) => sum + this.getItemSellPrice(id, stationId), 0);
  }

  sellAllCargo() {
    if (this.profile.unbankedCargo.length === 0) return 0;
    const total = this.getUnbankedValue();
    const count = this.profile.unbankedCargo.length;
    this.profile.credits += total;
    this.profile.unbankedCargo = [];

    const contrib = Math.max(8, Math.round(total * 0.28));
    this.addCommunityProgress(contrib, '화물 정산 기여');
    this.addLog('정산', `화물 ${count}개를 판매해 +${total} CR을 획득했습니다!`, 'good');
    audio.playSell();
    if (this.profile.tutorialStep === 3) {
      this.advanceTutorial(3, '기능 해금: [2. 선체 & 장비] 상점!');
    }
    this.saveProfile();
    return total;
  }

  getRepairCost() {
    if (!this.player) return 0;
    const missing = Math.max(0, Math.round(this.player.maxHp - this.player.hp));
    if (missing <= 0) return 0;
    const discount = Math.max(0.5, 1 - this.getFactionLevel('merchant') * 0.15);
    return Math.max(5, Math.round(missing * 0.28 * discount));
  }

  repairShip() {
    if (!this.player) return false;
    const cost = this.getRepairCost();
    if (cost <= 0) return false;
    const actualCost = Math.min(cost, this.profile.credits);
    this.profile.credits -= actualCost;
    this.player.hp = this.player.maxHp;
    this.player.shield = this.player.maxShield;
    this.addLog('정비', `선체를 완전히 수리했습니다. (-${actualCost} CR)`, 'info');
    audio.playChime(660, 0.14, 0.04);
    this.saveProfile();
    return true;
  }

  buyOrEquipHull(hullId) {
    const hull = HULLS[hullId];
    if (!hull) return false;
    if (!this.profile.ownedHulls.includes(hullId)) {
      if (this.profile.credits < hull.price) return false;
      this.profile.credits -= hull.price;
      this.profile.ownedHulls.push(hullId);
      this.addLog('도크', `새 선체 [${hull.name}]를 구매했습니다!`, 'good');
      if (this.profile.tutorialStep === 4) {
        this.profile.tutorialFlags.boughtUpgrade = true;
        this.showToast('✔ 첫 업그레이드 완료! [1. 출항 & 정산]에서 출항해 보세요');
      }
      audio.playSell();
    }
    this.profile.hullId = hullId;
    this.syncPlayerStats();
    this.player.hp = this.player.maxHp;
    this.player.shield = this.player.maxShield;
    this.saveProfile();
    return true;
  }

  buyOrEquipModule(slot, moduleId) {
    const mod = findModule(slot, moduleId);
    if (!mod) return false;
    if (!this.profile.ownedModules[slot].includes(moduleId)) {
      if (this.profile.credits < mod.price) return false;
      this.profile.credits -= mod.price;
      this.profile.ownedModules[slot].push(moduleId);
      this.addLog('도크', `장비 [${mod.name}]를 구매했습니다!`, 'good');
      if (this.profile.tutorialStep === 4) {
        this.profile.tutorialFlags.boughtUpgrade = true;
        this.showToast('✔ 첫 장비 구매 완료! [1. 출항 & 정산]에서 출항해 보세요');
      }
      audio.playSell();
    }
    this.profile.equipped[slot] = moduleId;
    this.syncPlayerStats();
    this.saveProfile();
    return true;
  }

  addCommunityProgress(amount, reason = '') {
    const prevLevel = this.getCommunityLevel();
    this.profile.communityProgress += amount;
    const newLevel = this.getCommunityLevel();
    if (newLevel > prevLevel) {
      const info = COMMUNITY_LEVELS[newLevel - 1];
      this.addLog('공동 프로젝트', `🎉 정거장 Lv.${newLevel} [${info.name}] 달성! ${info.bonus}`, 'good');
      this.showToast(`🎉 정거장 Lv.${newLevel} 달성: ${info.name}`);
      audio.playWarpComplete();
      if (newLevel === 4) {
        this.spawnAIShip('merc');
      }
    } else if (reason && amount >= 15) {
      this.addLog('공동 프로젝트', `${reason} (+${amount} 기여)`, 'info');
    }
  }

  // --- Main Simulation Tick ---

  update(dt) {
    const clampedDt = Math.min(dt, 0.05);
    this.time += clampedDt;

    if (this.toast) {
      this.toast.timer -= clampedDt;
      if (this.toast.timer <= 0) this.toast = null;
    }

    this.updateTimersAndSpawners(clampedDt);
    this.updateStationDefense(clampedDt);

    if (!this.docked && this.player) {
      this.updatePlayer(clampedDt);
    }

    for (const s of this.ships) {
      this.updateAIShip(s, clampedDt);
    }

    // Smoothly interpolate connected multiplayer peers
    for (const peer of this.remotePeers.values()) {
      peer.x += (peer.targetX - peer.x) * Math.min(1, clampedDt * 9);
      peer.y += (peer.targetY - peer.y) * Math.min(1, clampedDt * 9);
      peer.angle = angleLerp(peer.angle, peer.targetAngle, Math.min(1, clampedDt * 10));
      peer.trailTimer -= clampedDt;
      if (peer.trailTimer <= 0 && Math.hypot(peer.targetX - peer.x, peer.targetY - peer.y) > 2) {
        peer.trailTimer = 0.1;
        this.particles.push({
          x: peer.x - Math.cos(peer.angle) * 14,
          y: peer.y - Math.sin(peer.angle) * 14,
          vx: 0,
          vy: 0,
          color: this.getPlayerTrailColor(peer.trailId),
          life: 0.36,
          maxLife: 0.36,
          size: 2,
        });
      }
    }

    this.updateProjectiles(clampedDt);
    this.updateCrates(clampedDt);
    this.updateEffects(clampedDt);
    this.cleanupDestroyedShips();
    this.updateTabAlert();
  }

  updateTimersAndSpawners(dt) {
    // Keep asteroids healthy
    if (this.asteroids.length < this.sector.asteroidCount) {
      if (Math.random() < dt * 0.65) {
        this.spawnAsteroid(Math.random() < 0.18);
      }
    }

    // Rotate asteroids slowly
    for (const a of this.asteroids) {
      a.rot += a.rotSpeed * dt;
    }

    // Maintain allied population
    const counts = { miner: 0, merc: 0, medic: 0, trader: 0, pirate: 0 };
    for (const s of this.ships) {
      if (s.faction === 'pirate') counts.pirate++;
      else if (counts[s.role] !== undefined) counts[s.role]++;
    }

    const extraMerc = this.getCommunityLevel() >= 4 ? 1 : 0;
    const targetAlly = { ...this.sector.allyCount, merc: this.sector.allyCount.merc + extraMerc };
    for (const role of ['miner', 'merc', 'medic', 'trader']) {
      if (counts[role] < targetAlly[role] && Math.random() < dt * 0.25) {
        this.spawnAIShip(role);
      }
    }

    // Pirate wave spawner
    this.pirateRespawnTimer -= dt;
    if (this.pirateRespawnTimer <= 0) {
      this.pirateRespawnTimer = randRange(7, 12);
      if (counts.pirate < this.sector.maxPirates) {
        this.spawnPirate();
      }
    }

    // Periodic ambient cosmic events
    this.eventTimer -= dt;
    if (this.eventTimer <= 0) {
      this.eventTimer = randRange(24, 38);
      const roll = Math.random();
      if (roll < 0.42) {
        this.spawnAsteroid(true);
        const oreName = LOOT_ITEMS[this.sector.richOre].name;
        this.addLog('스캔', `희귀 광맥 [${oreName}] 소행성이 섹터에 포착되었습니다.`, 'info');
      } else if (roll < 0.72 && this.sector.bossChance > 0 && Math.random() < this.sector.bossChance) {
        const hasBoss = this.ships.some((s) => s.role === 'boss');
        if (!hasBoss) this.spawnPirate('boss');
      } else {
        this.spawnWreck();
        this.addLog('스캔', '표류 중인 우주선 잔해가 레이더에 감지되었습니다.', 'info');
      }
    }

    // AI Trader periodic station community delivery
    this.ambientTraderTimer -= dt;
    if (this.ambientTraderTimer <= 0) {
      this.ambientTraderTimer = randRange(22, 34);
      const trader = this.ships.find((s) => s.role === 'trader');
      if (trader) {
        const amt = Math.round(randRange(16, 28));
        this.addCommunityProgress(amt, `${trader.callsign} 정기 납품`);
      }
    }

    // Periodic cosmic anomaly respawn
    this.anomalyTimer -= dt;
    if (this.anomalyTimer <= 0) {
      this.anomalyTimer = randRange(24, 34);
      this.spawnAnomaly();
    }
  }

  updateStationDefense(dt) {
    if (this.getCommunityLevel() < 1) return;
    this.stationTurretCooldown -= dt;
    if (this.stationTurretCooldown > 0) return;

    const intruder = this.ships.find((s) => s.faction === 'pirate' && dist(s, STATION_POS) < 340);
    if (intruder) {
      this.stationTurretCooldown = 0.75;
      const ang = Math.atan2(intruder.y - STATION_POS.y, intruder.x - STATION_POS.x);
      this.projectiles.push({
        id: uid(),
        ownerId: 'station',
        faction: 'ally',
        x: STATION_POS.x + Math.cos(ang) * 32,
        y: STATION_POS.y + Math.sin(ang) * 32,
        vx: Math.cos(ang) * 520,
        vy: Math.sin(ang) * 520,
        damage: 24,
        color: '#6be3d4',
        life: 1.0,
        size: 4,
      });
    }
  }

  updatePlayer(dt) {
    const p = this.player;
    const stats = this.getPlayerDerivedStats();

    p.weaponCooldown = Math.max(0, p.weaponCooldown - dt);
    p.skillCooldown = Math.max(0, p.skillCooldown - dt);
    p.beaconCooldown = Math.max(0, p.beaconCooldown - dt);
    p.overclockTimer = Math.max(0, p.overclockTimer - dt);
    p.cloakTimer = Math.max(0, p.cloakTimer - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt);
    p.shieldPulse = Math.max(0, p.shieldPulse - dt);
    p.shieldDelay = Math.max(0, p.shieldDelay - dt);

    if (p.shieldDelay <= 0 && p.shield < p.maxShield) {
      p.shield = Math.min(p.maxShield, p.shield + p.shieldRegen * dt);
    }

    // Passive ally repair aura (Lantern hull or Nano Repair Drone)
    if (stats.repairPower > 0) {
      const hurtAlly = this.ships.find(
        (s) => s.faction === 'ally' && s.hp < s.maxHp * 0.95 && dist(s, p) < 220
      );
      if (hurtAlly) {
        hurtAlly.hp = Math.min(hurtAlly.maxHp, hurtAlly.hp + stats.repairPower * dt);
        this.beams.push({
          x1: p.x,
          y1: p.y,
          x2: hurtAlly.x,
          y2: hurtAlly.y,
          color: '#7ce38b',
          width: 2,
          life: 0.08,
        });
      }
    }

    // Auto-warp safety checks (active once unlocked)
    const cargoFull = this.profile.unbankedCargo.length >= stats.cargoCap;
    const lowHp = p.hp / p.maxHp <= 0.35;

    // Safeguard: if returning save already had full cargo at Step 1, immediately unlock Step 2 (Warp)
    if (this.profile.tutorialStep === 1 && cargoFull) {
      this.advanceTutorial(1, '화물칸 만재! [4] 워프 귀환 기능이 해금되었습니다');
    }

    p.miningTargetId = null;
    p.isMiningActive = false;

    if (!p.warpActive && this.getUnlocks().autoSafety) {
      if (this.profile.autoWarpHp && lowHp) {
        this.toggleWarp();
        this.addLog('안전장치', '체력이 35% 이하로 떨어져 자동 워프 귀환을 시작합니다!', 'warn');
        audio.playAlert();
      } else if (this.profile.autoWarpFull && cargoFull) {
        this.toggleWarp();
        this.addLog('안전장치', '화물칸이 가득 차 자동 워프 귀환을 시작합니다.', 'info');
      }
    }

    // Handle warp extraction charging
    if (p.warpActive) {
      const jammer = this.ships.find((s) => s.role === 'jammer' && dist(s, p) < 340);
      p.warpJammed = Boolean(jammer);
      const rate = jammer ? 0.5 : 1.0;
      p.warpProgress += (dt * rate) / stats.warpTime;
      p.statusText = jammer ? '⚠ 워프 방해 감지! 충전 중' : '🌀 정거장 워프 충전 중';

      if (Math.random() < dt * 16) {
        const ang = randRange(0, Math.PI * 2);
        const r = randRange(18, 34);
        this.particles.push({
          x: p.x + Math.cos(ang) * r,
          y: p.y + Math.sin(ang) * r,
          vx: -Math.cos(ang) * 35,
          vy: -Math.sin(ang) * 35,
          color: jammer ? '#d580ff' : '#6be3d4',
          life: 0.4,
          maxLife: 0.4,
          size: 2,
        });
      }

      if (p.warpProgress >= 1) {
        this.completeExtraction();
        return;
      }
    }

    // Auto-combat firing at nearest pirate in weapon range
    let combatTarget = null;
    if (this.manualTarget?.type === 'ship') {
      const cand = this.ships.find((s) => s.id === this.manualTarget.id);
      if (!cand) this.manualTarget = null;
      else if (cand.faction === 'pirate') combatTarget = cand;
    }

    const nearestPirate = this.findNearestShip(p, 'pirate', 700);
    if (!combatTarget && nearestPirate && dist(p, nearestPirate) <= stats.weapon.range + 40) {
      combatTarget = nearestPirate;
    }

    if (combatTarget && dist(p, combatTarget) <= stats.weapon.range && p.weaponCooldown <= 0) {
      this.fireWeapon(p, combatTarget, stats.damage, stats.weapon.color, stats.weapon.projSpeed, stats.weapon.isRailgun);
      p.weaponCooldown = stats.weapon.cooldown * (p.overclockTimer > 0 ? 0.8 : 1.0);
      combatTarget.damagedByPlayer = true;
      audio.playLaser(true, Boolean(stats.weapon.isRailgun));
    }

    // Combat Drones (when Drone Bay weapon is equipped)
    this.updateCombatDrones(dt, stats);

    // Determine autopilot movement objective
    const moveSpeed =
      p.speed *
      (p.overclockTimer > 0 ? 1.32 : 1.0) *
      (p.cloakTimer > 0 ? 1.45 : 1.0) *
      (p.warpActive ? 0.45 : 1.0);
    let desiredTarget = null;
    let orbitDist = 0;

    // 1. Manual click override
    if (this.manualTarget) {
      if (this.manualTarget.type === 'ship') {
        const targetShip = this.ships.find((s) => s.id === this.manualTarget.id);
        if (targetShip) {
          desiredTarget = targetShip;
          orbitDist = targetShip.faction === 'pirate' ? stats.weapon.range * 0.7 : 75;
          if (!p.warpActive) {
            p.statusText = targetShip.faction === 'pirate' ? `⚔ ${targetShip.callsign} 교전` : `🛡 ${targetShip.callsign} 동행`;
          }
        } else {
          this.manualTarget = null;
        }
      } else if (this.manualTarget.type === 'anomaly') {
        const an = this.anomalies.find((a) => a.id === this.manualTarget.id);
        if (an) {
          desiredTarget = an;
          orbitDist = 0;
          if (!p.warpActive) p.statusText = `❓ ${an.label} 조사 이동 중`;
          if (dist(p, an) < 58 && !this.activeEncounter) {
            this.triggerAnomaly(an);
          }
        } else {
          this.manualTarget = null;
        }
      } else if (this.manualTarget.type === 'asteroid') {
        const ast = this.asteroids.find((a) => a.id === this.manualTarget.id);
        if (ast && !cargoFull) {
          desiredTarget = ast;
          orbitDist = 62;
          p.miningTargetId = ast.id;
          this.tryMineAsteroid(p, ast, dt, stats);
        } else {
          this.manualTarget = null;
        }
      }
    } else if (this.manualWaypoint) {
      desiredTarget = this.manualWaypoint;
      if (!p.warpActive) p.statusText = '🧭 지정 항로 이동';
      if (dist(p, this.manualWaypoint) < 35) this.manualWaypoint = null;
    }

    // 2. Active Tracked Contract autopilot override (continuous tracking!)
    if (!desiredTarget && this.trackedContractId) {
      const tc = this.profile.activeContracts.find((c) => c.id === this.trackedContractId);
      if (!tc) {
        this.trackedContractId = null;
      } else if (tc.type === 'bounty') {
        const target = this.ships.find((s) => s.contractId === tc.id);
        if (target) {
          desiredTarget = target;
          orbitDist = stats.weapon.range * 0.7;
          if (!p.warpActive) p.statusText = `🎯 수배 추적: ${tc.targetName}`;
        }
      } else if (tc.type === 'recovery') {
        if (tc.progress >= tc.goal) {
          desiredTarget = STATION_POS;
          orbitDist = 110;
          if (!p.warpActive) p.statusText = '📦 블랙박스 확보! [4] 워프 귀환하세요';
        } else {
          const box = this.anomalies.find((a) => a.contractId === tc.id);
          if (box) {
            desiredTarget = box;
            orbitDist = 0;
            if (!p.warpActive) p.statusText = '🎯 의뢰 추적: 블랙박스 회수 이동';
          }
        }
      } else if (tc.type === 'escort') {
        const trader = this.ships.find((s) => s.role === 'trader');
        if (trader) {
          desiredTarget = trader;
          orbitDist = 72;
          if (!p.warpActive) p.statusText = `🎯 상단 호위 추적 (${Math.floor(tc.progress)}/${tc.goal}s)`;
        }
      } else if (tc.type === 'order') {
        if (cargoFull) {
          desiredTarget = STATION_POS;
          orbitDist = 110;
          if (!p.warpActive) p.statusText = '📦 화물 만재! [4] 워프 귀환 권장';
        } else {
          const ast = this.findBestAsteroid(p, tc.itemId);
          if (ast) {
            desiredTarget = ast;
            orbitDist = 62;
            p.miningTargetId = ast.id;
            this.tryMineAsteroid(p, ast, dt, stats);
          }
        }
      }
    }

    // 3. Preset autopilot logic
    if (!desiredTarget) {
      const preset = this.profile.preset;

      // Always grab nearby floating loot crate if cargo has room
      const nearCrate = !cargoFull ? this.findNearestCrate(p, 210) : null;
      if (nearCrate) {
        desiredTarget = nearCrate;
        if (!p.warpActive) p.statusText = '📦 잔해 화물 회수';
      } else if (preset === 'combat') {
        const pirate = this.findNearestShip(p, 'pirate', 1800);
        if (pirate) {
          desiredTarget = pirate;
          orbitDist = stats.weapon.range * 0.72;
          if (!p.warpActive) p.statusText = `⚔ ${pirate.callsign} 추적 중`;
        } else {
          desiredTarget = { x: WORLD_WIDTH * 0.62, y: WORLD_HEIGHT * 0.5 };
          if (!p.warpActive) p.statusText = '⚔ 해적 순찰 중';
        }
      } else if (preset === 'convoy') {
        const trader = this.ships.find((s) => s.role === 'trader');
        if (trader) {
          desiredTarget = trader;
          orbitDist = 72;
          if (!p.warpActive) p.statusText = `🚚 ${trader.callsign} 호위 중`;
          if (dist(p, trader) < 180) {
            p.escortTick += dt;
            if (p.escortTick >= 8.5) {
              p.escortTick = 0;
              const pay = Math.round(14 * this.sector.tier * stats.hull.coopBonus);
              this.profile.credits += pay;
              this.addFloatingText(p.x, p.y - 20, `호위 수당 +${pay} CR`, '#ffd978');
              this.setBubble(trader, '👍', 1.4);
            }
          }
        } else {
          desiredTarget = STATION_POS;
          orbitDist = 180;
          if (!p.warpActive) p.statusText = '🚚 다음 상단 대기 중';
        }
      } else if (preset === 'escort') {
        // Prioritize distressed ally, else nearest miner/ally
        const distressed = this.ships.find((s) => s.faction === 'ally' && s.distressActive);
        const ally = distressed || this.ships.find((s) => s.faction === 'ally' && s.role === 'miner') || this.ships.find((s) => s.faction === 'ally');
        if (ally) {
          desiredTarget = ally;
          orbitDist = 78;
          if (!p.warpActive) p.statusText = distressed ? `🆘 ${ally.callsign} 긴급 지원!` : `🛡 ${ally.callsign} 호위 중`;
        } else {
          desiredTarget = STATION_POS;
          orbitDist = 200;
        }
      } else {
        // Default: 'mine' (Safe Mining)
        if (cargoFull) {
          desiredTarget = STATION_POS;
          orbitDist = 110;
          if (!p.warpActive) p.statusText = '📦 화물 만재! [4] 워프 귀환 권장';
        } else {
          const ast = this.findBestAsteroid(p);
          if (ast) {
            desiredTarget = ast;
            orbitDist = 62;
            p.miningTargetId = ast.id;
            this.tryMineAsteroid(p, ast, dt, stats);
          }
        }
      }
    }

    // Steer smoothly (slow gently while reading an encounter choice card)
    if (desiredTarget) {
      const effSpeed = this.activeEncounter ? moveSpeed * 0.15 : moveSpeed;
      this.steerTowards(p, desiredTarget, effSpeed, orbitDist, dt);
    }

    // Auto-trigger contract recovery box if flying right over it
    if (!this.activeEncounter) {
      for (const an of this.anomalies) {
        if (an.kind === 'contract_box' && dist(p, an) < 54) {
          this.triggerAnomaly(an);
          break;
        }
      }
    }

    // Track active Convoy Escort contract progress whenever near any allied Trader
    const nearTrader = this.ships.find((s) => s.role === 'trader' && dist(s, p) < 235);
    if (nearTrader) {
      for (const c of [...this.profile.activeContracts]) {
        if (c.type === 'escort' && c.status === 'active') {
          c.progress = Math.min(c.goal, c.progress + dt);
          if (c.progress >= c.goal) {
            this.completeContract(c);
          }
        }
      }
    }

    // Gently return to station dock if flying right into station while cargo full? Keep warp explicit for extraction tension!
    this.integratePosition(p, dt, this.getPlayerTrailColor());
  }

  tryMineAsteroid(p, ast, dt, stats) {
    const item = LOOT_ITEMS[ast.itemId];
    if (dist(p, ast) > 140) {
      if (!p.warpActive) p.statusText = `🧭 ${item.name} 소행성으로 이동 중...`;
      return;
    }

    p.isMiningActive = true;
    const rate = 0.62 * stats.miningPower * (p.overclockTimer > 0 ? 1.55 : 1.0);
    p.miningProgress += dt * rate;
    if (!p.warpActive) {
      p.statusText = `⛏ ${item.name} 자동 채굴 중 (${Math.min(100, Math.round(p.miningProgress * 100))}%)`;
    }

    this.beams.push({
      x1: p.x,
      y1: p.y,
      x2: ast.x,
      y2: ast.y,
      color: ast.kind === 'rich' ? '#6ef5d2' : '#f2c46d',
      width: 4,
      glow: true,
      life: 0.08,
    });
    if (Math.random() < dt * 14) {
      this.particles.push({
        x: ast.x + randRange(-10, 10),
        y: ast.y + randRange(-10, 10),
        vx: randRange(-32, 32),
        vy: randRange(-32, 32),
        color: ast.kind === 'rich' ? '#6ef5d2' : '#ffd978',
        life: 0.4,
        maxLife: 0.4,
        size: 2,
      });
    }

    if (p.miningProgress >= 1.0) {
      p.miningProgress = 0;
      if (this.profile.unbankedCargo.length < stats.cargoCap) {
        this.profile.unbankedCargo.push(ast.itemId);
        this.profile.stats.oresMined += 1;
        this.addFloatingText(ast.x, ast.y - 20, `+1 ${item.name} 채굴!`, item.color);
        audio.playLoot();
        this.grantWingmenExp(5);

        // Update active Resource Order contracts
        for (const c of [...this.profile.activeContracts]) {
          if (c.type === 'order' && c.status === 'active' && c.itemId === ast.itemId) {
            c.progress += 1;
            if (c.progress >= c.goal) {
              this.completeContract(c);
            }
          }
        }

        if (this.profile.tutorialStep === 1) {
          this.profile.tutorialFlags.minedCount += 1;
          if (this.profile.tutorialFlags.minedCount >= 3) {
            this.advanceTutorial(1, '기능 해금: [4] 워프 귀환! 이제 정거장으로 돌아가 보세요');
          }
        }
      }
      ast.charges -= 1;
      if (ast.charges <= 0) {
        this.spawnBurst(ast.x, ast.y, item.color, 10);
        this.asteroids = this.asteroids.filter((a) => a.id !== ast.id);
        if (this.manualTarget?.id === ast.id) this.manualTarget = null;
      }
      if (this.profile.unbankedCargo.length >= stats.cargoCap) {
        this.setBubble(p, '📦', 2.2);
        this.showToast('📦 화물칸이 가득 찼습니다! [4] 워프로 안전 귀환하세요');
        audio.playAlert();
      }
    }
  }

  updateAIShip(s, dt) {
    s.weaponCooldown = Math.max(0, s.weaponCooldown - dt);
    s.hitFlash = Math.max(0, s.hitFlash - dt);
    s.shieldPulse = Math.max(0, s.shieldPulse - dt);
    s.shieldDelay = Math.max(0, s.shieldDelay - dt);
    s.distressCooldown = Math.max(0, s.distressCooldown - dt);

    if (s.shieldDelay <= 0 && s.shield < s.maxShield) {
      s.shield = Math.min(s.maxShield, s.shield + s.shieldRegen * dt);
    }

    if (s.assistTarget) {
      s.assistTarget.timer -= dt;
      if (s.assistTarget.timer <= 0) s.assistTarget = null;
    }

    if (s.faction === 'pirate') {
      this.updatePirateAI(s, dt);
    } else if (s.isWingman) {
      this.updateWingmanAI(s, dt);
    } else {
      this.updateAllyAI(s, dt);
    }

    this.integratePosition(s, dt, s.faction === 'pirate' ? '#ff6b78' : '#8fb8de');
  }

  updateAllyAI(s, dt) {
    // Self-defense / merc combat
    const enemy = this.findNearestShip(s, 'pirate', s.role === 'merc' ? 540 : 250);
    if (enemy && dist(s, enemy) <= s.range && s.weaponCooldown <= 0) {
      this.fireWeapon(s, enemy, s.damage, s.laserColor, 420);
      s.weaponCooldown = s.fireCooldown;
      audio.playLaser(false);
    }

    // Distress trigger if miner/trader under attack
    if ((s.role === 'miner' || s.role === 'trader') && s.hp < s.maxHp * 0.78 && enemy && s.distressCooldown <= 0) {
      s.distressActive = true;
      s.distressCooldown = 18;
      this.setBubble(s, '🆘', 3.0);
      this.beacons.push({
        id: uid(),
        kind: 'distress',
        x: s.x,
        y: s.y,
        life: 6.5,
        maxLife: 6.5,
        ownerId: s.id,
      });
      this.addLog('조난', `${s.callsign}: "해적에게 습격당하고 있어요! 지원 바랍니다!"`, 'warn');
    } else if (!enemy) {
      s.distressActive = false;
    }

    // Assisting player beacon
    if (s.assistTarget) {
      this.steerTowards(s, s.assistTarget, s.speed * 1.12, 65, dt);
      return;
    }

    if (s.role === 'merc') {
      if (enemy) {
        this.steerTowards(s, enemy, s.speed, s.range * 0.72, dt);
      } else {
        if (dist(s, s.waypoint) < 60) s.waypoint = this.randomSectorPoint(false);
        this.steerTowards(s, s.waypoint, s.speed * 0.85, 0, dt);
      }
    } else if (s.role === 'medic') {
      // Heal hurt player or allies
      let hurt = null;
      if (!this.docked && this.player && this.player.hp < this.player.maxHp * 0.92 && dist(s, this.player) < 520) {
        hurt = this.player;
      } else {
        hurt = this.ships.find((a) => a.id !== s.id && a.faction === 'ally' && a.hp < a.maxHp * 0.9 && dist(s, a) < 520);
      }

      if (hurt) {
        this.steerTowards(s, hurt, s.speed * 1.05, 95, dt);
        if (dist(s, hurt) < 165) {
          hurt.hp = Math.min(hurt.maxHp, hurt.hp + 10 * dt);
          hurt.shield = Math.min(hurt.maxShield, hurt.shield + 8 * dt);
          this.beams.push({
            x1: s.x,
            y1: s.y,
            x2: hurt.x,
            y2: hurt.y,
            color: '#7ce38b',
            width: 2,
            life: 0.08,
          });
        }
      } else {
        if (dist(s, s.waypoint) < 60) s.waypoint = this.randomSectorPoint(false);
        this.steerTowards(s, s.waypoint, s.speed * 0.8, 0, dt);
      }
    } else if (s.role === 'trader') {
      if (dist(s, s.waypoint) < 75) {
        const atStation = dist(s, STATION_POS) < 220;
        s.waypoint = atStation ? this.randomSectorPoint(true) : { x: STATION_POS.x + 110, y: STATION_POS.y + randRange(-80, 80) };
        if (atStation) {
          this.setBubble(s, '📦', 1.8);
        }
      }
      this.steerTowards(s, s.waypoint, s.speed, 0, dt);
    } else {
      // Miner bot
      if (s.cargoCount >= s.cargoCap) {
        this.steerTowards(s, STATION_POS, s.speed, 90, dt);
        if (dist(s, STATION_POS) < 130) {
          s.cargoCount = 0;
          this.setBubble(s, '💰', 1.5);
        }
      } else {
        const ast = this.findBestAsteroid(s);
        if (ast) {
          this.steerTowards(s, ast, s.speed, 62, dt);
          if (dist(s, ast) < 100) {
            s.miningProgress += dt * 0.32;
            this.beams.push({
              x1: s.x,
              y1: s.y,
              x2: ast.x,
              y2: ast.y,
              color: '#f2c46d',
              width: 1.5,
              life: 0.07,
            });
            if (s.miningProgress >= 1) {
              s.miningProgress = 0;
              s.cargoCount++;
            }
          }
        } else {
          if (dist(s, s.waypoint) < 60) s.waypoint = this.randomSectorPoint(false);
          this.steerTowards(s, s.waypoint, s.speed * 0.8, 0, dt);
        }
      }
    }
  }

  updateCombatDrones(dt, stats) {
    const desired = stats.weapon.droneCount || 0;
    if (desired === 0 || this.docked || !this.player) {
      this.drones = [];
      return;
    }
    while (this.drones.length < desired) {
      const idx = this.drones.length;
      this.drones.push({
        orbitAngle: (idx * Math.PI * 2) / desired,
        x: this.player.x,
        y: this.player.y,
        fireCooldown: randRange(0.1, 0.5),
      });
    }
    if (this.drones.length > desired) {
      this.drones.length = desired;
    }

    const p = this.player;
    for (let i = 0; i < this.drones.length; i++) {
      const dr = this.drones[i];
      dr.orbitAngle += dt * 1.9;
      const targetX = p.x + Math.cos(dr.orbitAngle) * 36;
      const targetY = p.y + Math.sin(dr.orbitAngle) * 36;
      dr.x += (targetX - dr.x) * Math.min(1, dt * 8);
      dr.y += (targetY - dr.y) * Math.min(1, dt * 8);
      dr.fireCooldown = Math.max(0, dr.fireCooldown - dt);

      if (dr.fireCooldown <= 0) {
        const enemy = this.findNearestShip(dr, 'pirate', 270);
        if (enemy) {
          dr.fireCooldown = 0.72;
          const ang = Math.atan2(enemy.y - dr.y, enemy.x - dr.x);
          this.projectiles.push({
            id: uid(),
            ownerId: 'player',
            faction: 'ally',
            x: dr.x,
            y: dr.y,
            vx: Math.cos(ang) * 470,
            vy: Math.sin(ang) * 470,
            damage: Math.max(6, Math.round(stats.damage * 0.55)),
            color: '#6be3d4',
            life: 0.75,
            size: 2,
          });
          enemy.damagedByPlayer = true;
        }
      }
    }
  }

  updateWingmanAI(s, dt) {
    if (this.docked || !this.player) return;
    const p = this.player;
    const stats = this.getPlayerDerivedStats();
    const def = WINGMEN_ROSTER[s.wingmanId];
    const rec = this.getWingmanRecord(s.wingmanId);
    const lvMult = rec ? 1 + (rec.level - 1) * 0.14 : 1;

    // Occasional cozy flavor chatter
    s.chatterTimer -= dt;
    if (s.chatterTimer <= 0 && def) {
      s.chatterTimer = randRange(18, 30);
      this.setBubble(s, s.wingmanRole === 'miner' ? '⛏' : s.wingmanRole === 'medic' ? '💚' : '⚡', 1.7);
    }

    // Combat firing (sniper prioritizes bounty/boss targets)
    let enemy = null;
    if (s.wingmanRole === 'sniper') {
      enemy =
        this.ships.find((e) => e.faction === 'pirate' && (e.isBountyTarget || e.role === 'boss') && dist(s, e) <= s.range) ||
        this.findNearestShip(s, 'pirate', s.range);
    } else {
      enemy = this.findNearestShip(s, 'pirate', s.wingmanRole === 'escort' ? 440 : 320);
    }

    if (enemy && dist(s, enemy) <= s.range && s.weaponCooldown <= 0) {
      this.fireWeapon(s, enemy, s.damage, s.laserColor, s.isRailgun ? 820 : 440, s.isRailgun);
      s.weaponCooldown = s.fireCooldown;
      enemy.damagedByPlayer = true;
      audio.playLaser(false);
    }

    const formationSpot = {
      x: clamp(p.x + s.formationOffset.x, 80, WORLD_WIDTH - 80),
      y: clamp(p.y + s.formationOffset.y, 80, WORLD_HEIGHT - 80),
    };

    if (s.wingmanRole === 'medic') {
      const hurt = [p, ...this.ships.filter((x) => x.isWingman && x.id !== s.id)].find(
        (a) => a.hp < a.maxHp * 0.96 || a.shield < a.maxShield * 0.92
      );
      if (hurt && dist(s, hurt) < 220) {
        hurt.hp = Math.min(hurt.maxHp, hurt.hp + 9 * lvMult * dt);
        hurt.shield = Math.min(hurt.maxShield, hurt.shield + 11 * lvMult * dt);
        this.beams.push({
          x1: s.x,
          y1: s.y,
          x2: hurt.x,
          y2: hurt.y,
          color: '#7ce38b',
          width: 2.2,
          life: 0.08,
        });
      }
      this.steerTowards(s, hurt || formationSpot, s.speed, 68, dt);
    } else if (s.wingmanRole === 'miner') {
      const cargoRoom = this.profile.unbankedCargo.length < stats.cargoCap;
      const ast = cargoRoom ? this.findBestAsteroid(p) : null;
      if (ast && dist(ast, p) < 420) {
        this.steerTowards(s, ast, s.speed, 58, dt);
        if (dist(s, ast) < 120) {
          s.miningProgress += dt * 0.45 * lvMult;
          this.beams.push({
            x1: s.x,
            y1: s.y,
            x2: ast.x,
            y2: ast.y,
            color: '#f2c46d',
            width: 2,
            life: 0.08,
          });
          if (s.miningProgress >= 1) {
            s.miningProgress = 0;
            const item = LOOT_ITEMS[ast.itemId];
            if (this.profile.unbankedCargo.length < stats.cargoCap) {
              this.profile.unbankedCargo.push(ast.itemId);
              this.profile.stats.oresMined += 1;
              this.addFloatingText(ast.x, ast.y - 18, `+1 ${item.name} (${def.name})`, item.color);
              for (const c of [...this.profile.activeContracts]) {
                if (c.type === 'order' && c.status === 'active' && c.itemId === ast.itemId) {
                  c.progress += 1;
                  if (c.progress >= c.goal) this.completeContract(c);
                }
              }
            }
            ast.charges -= 1;
            if (ast.charges <= 0) {
              this.asteroids = this.asteroids.filter((a) => a.id !== ast.id);
            }
          }
        }
      } else {
        this.steerTowards(s, formationSpot, s.speed, 0, dt);
      }
    } else if (s.wingmanRole === 'scavenger') {
      const cargoRoom = this.profile.unbankedCargo.length < stats.cargoCap;
      const crate = cargoRoom ? this.findNearestCrate(p, 420) : null;
      if (crate) {
        this.steerTowards(s, crate, s.speed * 1.1, 0, dt);
        if (dist(s, crate) < 28) {
          const item = LOOT_ITEMS[crate.itemId];
          this.profile.unbankedCargo.push(crate.itemId);
          this.crates = this.crates.filter((c) => c.id !== crate.id);
          this.addFloatingText(s.x, s.y - 18, `인양: ${item.name} (${def.name})`, item.color);
          audio.playLoot();
        }
      } else if (enemy && dist(enemy, p) < 380) {
        this.steerTowards(s, enemy, s.speed, s.range * 0.72, dt);
      } else {
        this.steerTowards(s, formationSpot, s.speed, 0, dt);
      }
    } else if (s.wingmanRole === 'escort' && enemy && dist(enemy, p) < 440) {
      this.steerTowards(s, enemy, s.speed, s.range * 0.65, dt);
    } else {
      this.steerTowards(s, formationSpot, s.speed, 0, dt);
    }
  }

  updatePirateAI(s, dt) {
    // Server-synced Raid Boss glides smoothly along authoritative path & fires back
    if (s.isRaidBoss && !s.isLocalRaidOnly && typeof s.targetX === 'number') {
      s.x += (s.targetX - s.x) * Math.min(1, dt * 6);
      s.y += (s.targetY - s.y) * Math.min(1, dt * 6);
      if (s.weaponCooldown <= 0) {
        const tgt = !this.docked && this.player && this.player.cloakTimer <= 0 && dist(s, this.player) < s.range
          ? this.player
          : this.findNearestShip(s, 'ally', s.range);
        if (tgt) {
          this.fireWeapon(s, tgt, s.damage, s.laserColor, 390);
          s.weaponCooldown = s.fireCooldown;
        }
      }
      return;
    }

    // Pick nearest valid target (player if undocked & away from station safe zone, or ally ships)
    let bestTarget = null;
    let bestDist = 520;

    // Keep early mining tutorial (Steps 1-2) peaceful and respect Stealth Cloaking!
    const playerProtected = this.profile.tutorialStep <= 2 || (this.player && this.player.cloakTimer > 0);
    if (!this.docked && !playerProtected && this.player && dist(this.player, STATION_POS) > 210) {
      const d = dist(s, this.player);
      if (d < bestDist) {
        bestDist = d;
        bestTarget = this.player;
      }
    }

    for (const a of this.ships) {
      if (a.faction !== 'ally') continue;
      if (dist(a, STATION_POS) < 200) continue;
      const d = dist(s, a);
      if (d < bestDist) {
        bestDist = d;
        bestTarget = a;
      }
    }

    // Avoid station defense zone unless boss
    if (dist(s, STATION_POS) < 260 && s.role !== 'boss') {
      const awayAngle = Math.atan2(s.y - STATION_POS.y, s.x - STATION_POS.x);
      this.steerTowards(
        s,
        { x: s.x + Math.cos(awayAngle) * 200, y: s.y + Math.sin(awayAngle) * 200 },
        s.speed,
        0,
        dt
      );
      return;
    }

    if (bestTarget) {
      this.steerTowards(s, bestTarget, s.speed, s.range * 0.68, dt);
      if (dist(s, bestTarget) <= s.range && s.weaponCooldown <= 0) {
        this.fireWeapon(s, bestTarget, s.damage, s.laserColor, 360);
        s.weaponCooldown = s.fireCooldown;
      }
    } else {
      if (dist(s, s.waypoint) < 70) {
        s.waypoint = this.randomSectorPoint(true);
      }
      this.steerTowards(s, s.waypoint, s.speed * 0.8, 0, dt);
    }
  }

  steerTowards(ship, target, speed, orbitDist, dt) {
    const dx = target.x - ship.x;
    const dy = target.y - ship.y;
    const d = Math.hypot(dx, dy) || 1;

    let desiredAngle = Math.atan2(dy, dx);
    let desiredSpeed = speed;

    if (orbitDist > 0 && d < orbitDist * 1.25) {
      // Smooth orbital strafing so battles look calm and graceful
      const tangent = desiredAngle + Math.PI * 0.5;
      if (d < orbitDist * 0.78) {
        desiredAngle = Math.atan2(-dy, -dx) * 0.4 + tangent * 0.6;
      } else {
        desiredAngle = tangent;
      }
      desiredSpeed = speed * 0.75;
    }

    // Gentle separation from nearby ships
    let sepX = 0;
    let sepY = 0;
    const all = !this.docked && this.player ? [this.player, ...this.ships] : this.ships;
    for (const other of all) {
      if (other.id === ship.id) continue;
      const od = dist(ship, other);
      const minSep = ship.radius + other.radius + 18;
      if (od > 0 && od < minSep) {
        const push = (minSep - od) / minSep;
        sepX += ((ship.x - other.x) / od) * push * 80;
        sepY += ((ship.y - other.y) / od) * push * 80;
      }
    }

    const tvx = Math.cos(desiredAngle) * desiredSpeed + sepX;
    const tvy = Math.sin(desiredAngle) * desiredSpeed + sepY;

    ship.vx += (tvx - ship.vx) * Math.min(1, dt * 4.2);
    ship.vy += (tvy - ship.vy) * Math.min(1, dt * 4.2);

    if (Math.hypot(ship.vx, ship.vy) > 6) {
      ship.angle = angleLerp(ship.angle, Math.atan2(ship.vy, ship.vx), Math.min(1, dt * 6.5));
    }
  }

  integratePosition(ship, dt, trailColor) {
    ship.x = clamp(ship.x + ship.vx * dt, 70, WORLD_WIDTH - 70);
    ship.y = clamp(ship.y + ship.vy * dt, 70, WORLD_HEIGHT - 70);

    ship.trailTimer -= dt;
    if (ship.trailTimer <= 0 && Math.hypot(ship.vx, ship.vy) > 20) {
      ship.trailTimer = 0.09;
      this.particles.push({
        x: ship.x - Math.cos(ship.angle) * (ship.radius * 0.9),
        y: ship.y - Math.sin(ship.angle) * (ship.radius * 0.9),
        vx: -ship.vx * 0.12 + randRange(-6, 6),
        vy: -ship.vy * 0.12 + randRange(-6, 6),
        color: trailColor,
        life: 0.42,
        maxLife: 0.42,
        size: 2,
      });
    }
  }

  fireWeapon(shooter, target, damage, color, projSpeed, isRailgun = false) {
    const ang = Math.atan2(target.y - shooter.y, target.x - shooter.x) + randRange(-0.04, 0.04);
    if (isRailgun) {
      this.beams.push({
        x1: shooter.x,
        y1: shooter.y,
        x2: target.x,
        y2: target.y,
        color,
        width: 3,
        glow: true,
        life: 0.14,
      });
    }
    this.projectiles.push({
      id: uid(),
      ownerId: shooter.id,
      faction: shooter.faction,
      x: shooter.x + Math.cos(ang) * (shooter.radius + 4),
      y: shooter.y + Math.sin(ang) * (shooter.radius + 4),
      vx: Math.cos(ang) * projSpeed,
      vy: Math.sin(ang) * projSpeed,
      damage,
      color,
      life: isRailgun ? 0.75 : 1.15,
      size: isRailgun ? 4 : shooter.role === 'boss' ? 4 : 3,
    });
  }

  updateProjectiles(dt) {
    const remaining = [];
    for (const pr of this.projectiles) {
      pr.life -= dt;
      if (pr.life <= 0) continue;

      // Homing missile support
      if (pr.homingTargetId) {
        const tgt = this.ships.find((s) => s.id === pr.homingTargetId);
        if (tgt) {
          const desired = Math.atan2(tgt.y - pr.y, tgt.x - pr.x);
          const cur = Math.atan2(pr.vy, pr.vx);
          const nextAng = angleLerp(cur, desired, dt * 7);
          const spd = Math.hypot(pr.vx, pr.vy);
          pr.vx = Math.cos(nextAng) * spd;
          pr.vy = Math.sin(nextAng) * spd;
        }
      }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      let hit = false;
      const targets = pr.faction === 'ally'
        ? this.ships.filter((s) => s.faction === 'pirate')
        : [...this.ships.filter((s) => s.faction === 'ally'), ...(!this.docked && this.player ? [this.player] : [])];

      for (const t of targets) {
        if (dist(pr, t) <= t.radius + 5) {
          this.applyDamage(t, pr.damage, pr.ownerId);
          hit = true;
          break;
        }
      }

      if (!hit) remaining.push(pr);
    }
    this.projectiles = remaining;
  }

  applyDamage(target, amount, ownerId) {
    // Cozy protection while reading a Cosmic Encounter choice popup
    if (target.isPlayer && this.activeEncounter) return;
    target.shieldDelay = 3.2;
    target.hitFlash = 0.14;

    // Server-authoritative Co-op Raid Boss hit forwarding
    if (target.isRaidBoss && !target.isLocalRaidOnly && this.mpConnected && this.onBossHit) {
      target.shieldPulse = 0.35;
      this.spawnBurst(target.x, target.y, '#ffd166', 4);
      if (ownerId === 'player' || this.ships.some((x) => x.isWingman && x.id === ownerId)) {
        this.onBossHit(target.raidBossId, amount);
      }
      return;
    }

    if (target.shield > 0) {
      const absorbed = Math.min(target.shield, amount);
      target.shield -= absorbed;
      target.shieldPulse = 0.35;
      amount -= absorbed;
    }

    if (amount > 0) {
      target.hp -= amount;
    }

    if (target.isRaidBoss && target.isLocalRaidOnly && this.activeRaidInfo) {
      this.activeRaidInfo.hp = Math.max(0, Math.ceil(target.hp));
      this.activeRaidInfo.shield = Math.max(0, Math.ceil(target.shield));
      if (target.hp <= 0) {
        this.onServerRaidDefeated({
          bossId: target.raidBossId,
          bossName: this.activeRaidInfo.name,
          killer: this.profile.callsign,
          rewardCredits: this.activeRaidInfo.rewardCredits,
          loot: this.activeRaidInfo.loot,
          contributorIds: [],
        });
        return;
      }
    }

    if (ownerId === 'player' && target.faction === 'pirate') {
      target.damagedByPlayer = true;
    }

    this.spawnBurst(target.x, target.y, target.shield > 0 ? '#6be3d4' : '#ff8c7a', 4);

    if (target.isPlayer && target.hp <= 0) {
      this.handlePlayerDestroyed();
    }
  }

  cleanupDestroyedShips() {
    const alive = [];
    for (const s of this.ships) {
      if (s.hp > 0) {
        alive.push(s);
        continue;
      }

      this.spawnBurst(s.x, s.y, s.faction === 'pirate' ? '#ff9a62' : '#7cc4ff', s.role === 'boss' ? 28 : 14);
      this.addShockwave(s.x, s.y, s.role === 'boss' ? 120 : 48, s.faction === 'pirate' ? '#ff8c7a' : '#7cc4ff');
      audio.playExplosion(s.role === 'boss');

      if (s.faction === 'pirate') {
        const lootCount = s.role === 'boss' ? 3 : 1;
        for (let i = 0; i < lootCount; i++) {
          const itemId = s.role === 'boss' ? 'relic' : pick(this.sector.pirateLoot);
          this.crates.push({
            id: uid(),
            itemId,
            x: s.x + randRange(-20, 20),
            y: s.y + randRange(-20, 20),
            life: 65,
          });
        }

        const nearPlayer = !this.docked && this.player && dist(s, this.player) < 520;
        if (s.damagedByPlayer || nearPlayer) {
          const stats = this.getPlayerDerivedStats();
          const bountyBonus = 1 + this.getFactionLevel('bounty') * 0.15 + (this.profile.activeWingmen.includes('jett') ? 0.15 : 0);
          const bounty = Math.round(s.bounty * stats.hull.coopBonus * bountyBonus);
          this.profile.credits += bounty;
          this.profile.stats.piratesDefeated += 1;
          this.addReputation('bounty', s.role === 'boss' ? 25 : 4);
          this.grantWingmenExp(s.role === 'boss' ? 45 : 18);
          this.addFloatingText(s.x, s.y - 18, `현상금 +${bounty} CR`, '#ffd978');
          this.addLog('전투', `${s.callsign} 격파! 현상금 +${bounty} CR`, 'good');

          // Complete active Bounty Contract if this was the target!
          if (s.contractId) {
            const cnt = this.profile.activeContracts.find((c) => c.id === s.contractId);
            if (cnt) {
              cnt.progress = cnt.goal;
              this.completeContract(cnt);
            }
          }

          // Check if we rescued a distressed ally nearby!
          const rescuedAlly = this.ships.find(
            (a) => a.faction === 'ally' && a.distressActive && dist(a, s) < 420
          );
          if (rescuedAlly) {
            rescuedAlly.distressActive = false;
            this.setBubble(rescuedAlly, '👍', 2.5);
            const tip = Math.round(35 * this.sector.tier * stats.hull.coopBonus);
            this.profile.credits += tip;
            this.profile.stats.rescues += 1;
            this.addLog('구조', `${rescuedAlly.callsign}: "구해주셔서 감사해요!" (+${tip} CR 사례금)`, 'good');
          }
        }
      } else {
        this.addLog('우주', `${s.callsign}이(가) 긴급 워프로 정거장에 복귀했습니다.`, 'info');
      }
    }
    this.ships = alive;
  }

  updateCrates(dt) {
    const stats = this.getPlayerDerivedStats();
    const keep = [];
    for (const c of this.crates) {
      c.life -= dt;
      if (c.life <= 0) continue;

      if (!this.docked && this.player && this.profile.unbankedCargo.length < stats.cargoCap) {
        const d = dist(this.player, c);
        if (d < stats.hull.pickupRadius) {
          // Gentle magnetic pull
          c.x += ((this.player.x - c.x) / (d || 1)) * 180 * dt;
          c.y += ((this.player.y - c.y) / (d || 1)) * 180 * dt;
        }
        if (d < 24) {
          const item = LOOT_ITEMS[c.itemId];
          this.profile.unbankedCargo.push(c.itemId);
          this.addFloatingText(this.player.x, this.player.y - 20, `회수: ${item.name}`, item.color);
          audio.playLoot();
          continue;
        }
      }
      keep.push(c);
    }
    this.crates = keep;
  }

  updateEffects(dt) {
    this.beams = this.beams.filter((b) => {
      b.life -= dt;
      return b.life > 0;
    });

    this.particles = this.particles.filter((pt) => {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      return pt.life > 0;
    });

    this.shockwaves = this.shockwaves.filter((sw) => {
      sw.life -= dt;
      const p = 1 - sw.life / sw.maxLife;
      sw.r = 8 + (sw.maxR - 8) * p;
      return sw.life > 0;
    });

    this.floatingTexts = this.floatingTexts.filter((ft) => {
      ft.life -= dt;
      ft.y -= 24 * dt;
      return ft.life > 0;
    });

    this.beacons = this.beacons.filter((bc) => {
      bc.life -= dt;
      return bc.life > 0;
    });

    const allShips = this.player ? [this.player, ...this.ships] : this.ships;
    for (const s of allShips) {
      if (s.bubble) {
        s.bubble.life -= dt;
        if (s.bubble.life <= 0) s.bubble = null;
      }
    }
  }

  completeExtraction() {
    const cargoCount = this.profile.unbankedCargo.length;
    const cargoVal = this.getUnbankedValue();
    this.player.warpActive = false;
    this.player.warpProgress = 0;
    this.player.statusText = '정거장 도킹 중';
    this.profile.dockedStationId = this.sector.id;
    this.rollMarketTrends();
    this.docked = true;
    this.clearWingmenFromSpace();
    this.profile.stats.extractions += 1;

    this.lastSummary = {
      type: 'extracted',
      title: '워프 귀환 성공!',
      message:
        cargoCount > 0
          ? `미정산 화물 ${cargoCount}개 (예상 가치 ${cargoVal} CR)를 무사히 정거장으로 가져왔습니다.`
          : '함선이 무사히 정거장에 도킹했습니다.',
    };

    this.addLog('워프', `정거장 귀환 완료! (화물 ${cargoCount}개 안전 확보)`, 'good');
    audio.playWarpComplete();

    // Complete any retrieved Blackbox Recovery contracts upon safe extraction!
    for (const c of [...this.profile.activeContracts]) {
      if (c.type === 'recovery' && c.status === 'active' && c.progress >= c.goal) {
        this.completeContract(c);
      }
    }

    if (this.profile.tutorialStep === 2) {
      if (this.profile.unbankedCargo.length === 0) {
        this.profile.unbankedCargo.push('iron', 'silicon');
      }
      this.advanceTutorial(2, '기능 해금: 화물 정산 & 선체 수리!');
    }
    this.saveProfile();
  }

  handlePlayerDestroyed() {
    const p = this.player;
    const droppedCount = this.profile.unbankedCargo.length;
    const droppedValue = this.getUnbankedValue();

    // Drop unbanked cargo into space as salvage crates!
    for (const itemId of this.profile.unbankedCargo) {
      this.crates.push({
        id: uid(),
        itemId,
        x: p.x + randRange(-26, 26),
        y: p.y + randRange(-26, 26),
        life: 120,
      });
    }
    this.profile.unbankedCargo = [];
    // Reset retrieved-but-unextracted blackbox contract progress on ship loss
    for (const c of this.profile.activeContracts) {
      if (c.type === 'recovery' && c.status === 'active' && c.progress >= c.goal) {
        c.progress = 0;
      }
    }
    this.activeEncounter = null;
    this.spawnBurst(p.x, p.y, '#ff8c7a', 22);

    const towFee = Math.min(this.profile.credits, 15 + this.sector.tier * 10);
    this.profile.credits -= towFee;

    p.hp = Math.round(p.maxHp * 0.45);
    p.shield = p.maxShield;
    p.warpActive = false;
    p.warpProgress = 0;
    p.statusText = '구난선 예인 복귀';
    this.profile.dockedStationId = this.sector.id;
    this.rollMarketTrends();
    this.docked = true;
    this.clearWingmenFromSpace();

    this.lastSummary = {
      type: 'rescued',
      title: '긴급 구난 예인 완료',
      message:
        droppedCount > 0
          ? `선체와 장착 장비는 안전하게 보존되었습니다 (예인비 -${towFee} CR). 미정산 화물 ${droppedCount}개(${droppedValue} CR 상당)는 우주에 표류했습니다.`
          : `선체와 장착 장비는 안전하게 보존되었습니다 (예인비 -${towFee} CR). 수리 후 다시 출항하세요.`,
    };

    this.addLog('구난', `선체가 정거장으로 예인되었습니다. (장비 보존 / 화물 ${droppedCount}개 드롭)`, 'warn');
    audio.playAlert();
    this.saveProfile();
  }

  updateTabAlert() {
    let title = 'DRIFTWOOD SECTOR';
    if (!this.docked && this.player) {
      const stats = this.getPlayerDerivedStats();
      if (this.player.warpActive) {
        title = `[🌀 워프 ${Math.round(this.player.warpProgress * 100)}%] DRIFTWOOD SECTOR`;
      } else if (this.player.hp / this.player.maxHp < 0.4) {
        title = '[⚠ 체력 주의] DRIFTWOOD SECTOR';
      } else if (this.profile.unbankedCargo.length >= stats.cargoCap) {
        title = '[📦 화물 만재] DRIFTWOOD SECTOR';
      }
    }
    if (document.title !== title) {
      document.title = title;
    }
  }

  // --- Helpers ---

  findNearestShip(origin, faction, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const s of this.ships) {
      if (s.faction !== faction) continue;
      const d = dist(origin, s);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  findBestAsteroid(origin, forcedItemId = null) {
    // Prioritize ores needed by active Resource Order contracts for the player
    const neededOres = new Set();
    if (origin.isPlayer) {
      if (forcedItemId) {
        neededOres.add(forcedItemId);
      } else {
        for (const c of this.profile.activeContracts) {
          if (c.type === 'order' && c.status === 'active') {
            neededOres.add(c.itemId);
          }
        }
      }
    }

    let best = null;
    let bestScore = Infinity;
    for (const a of this.asteroids) {
      const d = dist(origin, a);
      let bonus = a.kind === 'rich' ? 0.62 : a.kind === 'wreck' ? 0.78 : 1.0;
      if (neededOres.has(a.itemId)) {
        bonus *= forcedItemId ? 0.12 : 0.28;
      }
      const score = d * bonus;
      if (score < bestScore) {
        bestScore = score;
        best = a;
      }
    }
    return best;
  }

  findNearestCrate(origin, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const c of this.crates) {
      const d = dist(origin, c);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  spawnBurst(x, y, color, count = 8) {
    for (let i = 0; i < count; i++) {
      const ang = randRange(0, Math.PI * 2);
      const spd = randRange(24, 95);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color,
        life: randRange(0.25, 0.55),
        maxLife: 0.55,
        size: Math.random() < 0.5 ? 2 : 3,
      });
    }
  }

  setBubble(ship, text, duration = 1.8) {
    ship.bubble = { text, life: duration, maxLife: duration };
  }

  addFloatingText(x, y, text, color = '#e2e8f5') {
    this.floatingTexts.push({ x, y, text, color, life: 1.35, maxLife: 1.35 });
  }

  addLog(tag, text, tone = 'info') {
    this.logs.unshift({ id: uid(), tag, text, tone });
    if (this.logs.length > 6) this.logs.pop();
  }

  showToast(text, duration = 3.2) {
    this.toast = { text, timer: duration };
  }
}
