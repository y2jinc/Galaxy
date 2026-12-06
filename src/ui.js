import {
  HULLS,
  MODULES,
  LOOT_ITEMS,
  SECTORS,
  PRESETS,
  COMMUNITY_LEVELS,
  FACTIONS,
  WINGMEN_ROSTER,
  WINGMAN_EXP_TABLE,
  STATIONS,
  SHIP_PAINTS,
  ENGINE_TRAILS,
  TUTORIAL_STEPS,
} from './data.js';
import { audio } from './audio.js';

export class GameUI {
  constructor(sim, renderer) {
    this.sim = sim;
    this.renderer = renderer;
    this.activeTab = 'launch';
    this.selectedSectorId = sim.profile.sectorId;
    this.lastLogSignature = '';
    this.lastTutSignature = '';
    this.lastTrackerSignature = '';
    this.lastEncounterSignature = '';
    this.wasDocked = null;

    this.el = {
      sectorBadge: document.getElementById('hud-sector-badge'),
      popBadge: document.getElementById('hud-pop-badge'),
      commBadge: document.getElementById('hud-comm-badge'),
      btnAudio: document.getElementById('btn-audio'),
      btnRaid: document.getElementById('btn-raid'),
      btnOpenDock: document.getElementById('btn-open-dock'),
      btnZoomIn: document.getElementById('btn-zoom-in'),
      btnZoomOut: document.getElementById('btn-zoom-out'),

      raidHud: document.getElementById('raid-hud'),
      raidName: document.getElementById('raid-name'),
      raidHpText: document.getElementById('raid-hp-text'),
      raidHpFill: document.getElementById('raid-hp-fill'),
      raidShdFill: document.getElementById('raid-shd-fill'),

      chatForm: document.getElementById('chat-form'),
      chatInput: document.getElementById('chat-input'),

      callsign: document.getElementById('hud-callsign'),
      hullName: document.getElementById('hud-hull-name'),
      credits: document.getElementById('hud-credits'),
      unbanked: document.getElementById('hud-unbanked'),
      barHp: document.getElementById('bar-hp'),
      valHp: document.getElementById('val-hp'),
      barShd: document.getElementById('bar-shd'),
      valShd: document.getElementById('val-shd'),
      barCargo: document.getElementById('bar-cargo'),
      valCargo: document.getElementById('val-cargo'),
      status: document.getElementById('hud-status'),
      hudSquad: document.getElementById('hud-squad'),
      missionTracker: document.getElementById('mission-tracker'),

      rightCol: document.getElementById('hud-right-col'),
      commsLog: document.getElementById('comms-log'),
      tutorialHud: document.getElementById('tutorial-hud'),
      toast: document.getElementById('toast-banner'),
      warpOverlay: document.getElementById('warp-overlay'),
      warpLabel: document.getElementById('warp-label'),
      warpFill: document.getElementById('warp-fill'),

      presetRow: document.getElementById('preset-row'),
      presetButtons: document.getElementById('preset-buttons'),
      safetyGroup: document.getElementById('safety-group'),
      dockMinimalHint: document.getElementById('dock-minimal-hint'),
      actionRow: document.getElementById('action-row'),
      chkAutoHp: document.getElementById('chk-auto-hp'),
      chkAutoFull: document.getElementById('chk-auto-full'),
      actMode: document.getElementById('act-mode'),
      actModeTitle: document.getElementById('act-mode-title'),
      actSkill: document.getElementById('act-skill'),
      actSkillTitle: document.getElementById('act-skill-title'),
      actSkillSub: document.getElementById('act-skill-sub'),
      actBeacon: document.getElementById('act-beacon'),
      actBeaconSub: document.getElementById('act-beacon-sub'),
      actWarp: document.getElementById('act-warp'),
      actWarpTitle: document.getElementById('act-warp-title'),
      actWarpSub: document.getElementById('act-warp-sub'),

      stationModal: document.getElementById('station-modal'),
      stationTitle: document.getElementById('station-title'),
      stationSub: document.getElementById('station-sub'),
      stationTutorial: document.getElementById('station-tutorial'),
      stationBody: document.getElementById('station-body'),
      stationCredits: document.getElementById('station-credits'),
      inputCallsign: document.getElementById('input-callsign'),
      tabContracts: document.getElementById('tab-contracts'),
      tabHangar: document.getElementById('tab-hangar'),
      tabLounge: document.getElementById('tab-lounge'),
      tabCommunity: document.getElementById('tab-community'),

      encounterModal: document.getElementById('encounter-modal'),
      encounterCard: document.getElementById('encounter-card'),
    };

    this.bindEvents();
    this.renderPresetButtons();
    this.renderStation();
  }

  bindEvents() {
    this.el.btnAudio.addEventListener('click', () => {
      const mode = audio.cycleMode();
      this.el.btnAudio.textContent =
        mode === 'bgm' ? '🎵 BGM+소리' : mode === 'sfx' ? '🔊 효과음' : '🔇 음소거';
    });

    this.el.btnRaid?.addEventListener('click', () => {
      this.sim.summonCoopRaid();
    });

    this.el.raidHud?.addEventListener('click', () => {
      this.sim.focusRaidBoss();
    });

    document.querySelectorAll('.emote-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sim.sendEmote(btn.dataset.emote);
      });
    });

    this.el.chatForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = this.el.chatInput.value.trim();
      if (!val) return;
      this.sim.sendChat(val);
      this.el.chatInput.value = '';
      this.el.chatInput.blur();
    });

    this.el.btnZoomIn.addEventListener('click', () => this.renderer.adjustZoom(0.15));
    this.el.btnZoomOut.addEventListener('click', () => this.renderer.adjustZoom(-0.15));

    this.el.btnOpenDock.addEventListener('click', () => {
      if (this.sim.docked) {
        this.renderStation();
      } else {
        this.sim.toggleWarp();
      }
    });

    this.el.chkAutoHp.checked = this.sim.profile.autoWarpHp;
    this.el.chkAutoFull.checked = this.sim.profile.autoWarpFull;
    this.el.chkAutoHp.addEventListener('change', (e) => {
      this.sim.profile.autoWarpHp = e.target.checked;
      this.sim.saveProfile();
    });
    this.el.chkAutoFull.addEventListener('change', (e) => {
      this.sim.profile.autoWarpFull = e.target.checked;
      this.sim.saveProfile();
    });

    this.el.actMode.addEventListener('click', () => {
      this.sim.cycleMode();
      this.renderPresetButtons();
    });
    this.el.actSkill.addEventListener('click', () => this.sim.triggerSkill());
    this.el.actBeacon.addEventListener('click', () => this.sim.triggerBeacon());
    this.el.actWarp.addEventListener('click', () => this.sim.toggleWarp());

    this.el.inputCallsign.value = this.sim.profile.callsign;
    this.el.inputCallsign.addEventListener('input', (e) => {
      const v = e.target.value.trim() || '드리프터-01';
      this.sim.profile.callsign = v;
      if (this.sim.player) this.sim.player.callsign = v;
      this.sim.saveProfile();
    });

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const unlocks = this.sim.getUnlocks();
        const tab = btn.dataset.tab;
        if (tab === 'contracts' && this.sim.profile.tutorialStep === 0) return;
        if (tab === 'lounge' && this.sim.profile.tutorialStep === 0) return;
        if (tab === 'hangar' && !unlocks.hangar) return;
        if (tab === 'community' && !unlocks.community) return;
        this.switchStationTab(tab);
      });
    });

    // Keyboard shortcuts 1~4 (respecting progressive unlocks)
    window.addEventListener('keydown', (e) => {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      if (this.sim.docked || this.sim.activeEncounter) return;
      const unlocks = this.sim.getUnlocks();
      if (e.key === '1' && unlocks.modesAndSkills) {
        this.sim.cycleMode();
        this.renderPresetButtons();
      } else if (e.key === '2' && unlocks.modesAndSkills) {
        this.sim.triggerSkill();
      } else if (e.key === '3' && unlocks.beacon) {
        this.sim.triggerBeacon();
      } else if (e.key === '4' && unlocks.warp) {
        this.sim.toggleWarp();
      }
    });
  }

  switchStationTab(tab) {
    this.activeTab = tab;
    document.querySelectorAll('.tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    this.renderStation();
  }

  renderPresetButtons() {
    this.el.presetButtons.innerHTML = '';
    for (const pr of PRESETS) {
      const btn = document.createElement('button');
      btn.className = `preset-pill ${this.sim.profile.preset === pr.id ? 'active' : ''}`;
      btn.textContent = `${pr.icon} ${pr.label}`;
      btn.title = pr.desc;
      btn.addEventListener('click', () => {
        this.sim.setPreset(pr.id);
        this.renderPresetButtons();
      });
      this.el.presetButtons.appendChild(btn);
    }
  }

  buildTutorialCardHTML(info) {
    const dots = TUTORIAL_STEPS.map((st) => {
      const cls = st.step < info.step ? 'done' : st.step === info.step ? 'now' : '';
      return `<i class="tut-dot ${cls}"></i>`;
    }).join('');

    return `
      <div class="tut-top">
        <div class="tut-title"><span class="tut-dots">${dots}</span>관제사 안내 · ${info.title}</div>
        <button class="tut-skip" data-action="skip-tutorial">건너뛰기 (전체 개방)</button>
      </div>
      <div class="tut-guide">${info.guide}</div>
      <div class="tut-footer">
        <span class="tut-progress">${info.progressText || ''}</span>
        <span class="tut-unlock">🔓 ${info.unlockHint}${info.reward > 0 ? ` (+${info.reward} CR)` : ''}</span>
      </div>
    `;
  }

  attachSkipHandler(container) {
    const btn = container.querySelector('[data-action="skip-tutorial"]');
    if (btn) {
      btn.addEventListener('click', () => {
        this.sim.skipTutorial();
        this.lastTutSignature = '';
        this.renderPresetButtons();
        this.renderStation();
      });
    }
  }

  formatContractProgress(c) {
    if (c.type === 'recovery') {
      return c.progress >= c.goal ? '✔ 회수 완료! [4] 워프 귀환 시 정산' : '📦 섹터의 블랙박스 신호로 이동';
    }
    if (c.type === 'escort') {
      return `호위 진행 ${Math.floor(c.progress)}s / ${c.goal}s`;
    }
    if (c.type === 'bounty') {
      return `수배범 격파 ${c.progress} / ${c.goal}`;
    }
    return `채굴 진행 ${c.progress} / ${c.goal}`;
  }

  updateMissionTracker() {
    const sim = this.sim;
    if (sim.docked) {
      this.el.missionTracker.classList.add('hidden');
      return;
    }

    const active = sim.profile.activeContracts;
    const encounterCount = sim.anomalies.filter((a) => a.kind === 'encounter').length;
    const showTracker = active.length > 0 || (encounterCount > 0 && sim.profile.tutorialStep >= 1);

    if (!showTracker) {
      this.el.missionTracker.classList.add('hidden');
      return;
    }

    this.el.missionTracker.classList.remove('hidden');
    const sig =
      active.map((c) => `${c.id}:${Math.floor(c.progress)}`).join('|') +
      `#trk:${sim.trackedContractId || 'none'}#anom:${encounterCount}`;
    if (sig === this.lastTrackerSignature) return;
    this.lastTrackerSignature = sig;

    const contractsHtml = active
      .map((c) => {
        const isTracking = sim.trackedContractId === c.id;
        return `
        <div class="tracker-item ${isTracking ? 'tracking' : ''}" data-focus-contract="${c.id}" title="${isTracking ? '클릭하면 추적을 해제합니다' : '클릭하면 목표를 계속 추적합니다'}">
          <div class="tracker-top">
            <span>${c.icon} ${c.title}</span>
            <span class="track-pill ${isTracking ? 'active' : ''}">${isTracking ? '🎯 추적 중' : '📍 추적'}</span>
          </div>
          <div class="tracker-prog">${this.formatContractProgress(c)}</div>
        </div>`;
      })
      .join('');

    const anomHtml =
      encounterCount > 0
        ? `<button class="anomaly-btn" id="btn-go-anomaly">❓ 미지 신호 ${encounterCount}개 포착 · 클릭해 조사 가기</button>`
        : '';

    this.el.missionTracker.innerHTML = `
      <div class="panel-title" style="margin-bottom:2px;">진행 중인 의뢰 &amp; 신호</div>
      ${contractsHtml}
      ${anomHtml}
    `;

    this.el.missionTracker.querySelectorAll('[data-focus-contract]').forEach((el) => {
      el.addEventListener('click', () => sim.focusContract(el.dataset.focusContract));
    });

    document.getElementById('btn-go-anomaly')?.addEventListener('click', () => {
      sim.focusNearestAnomaly();
    });
  }

  updateEncounterModal() {
    const sim = this.sim;
    const enc = sim.activeEncounter;
    const res = sim.encounterResult;

    const sig = enc
      ? `enc:${enc.anomalyId}:${sim.profile.credits}`
      : res
      ? `res:${res.title}:${res.text}`
      : 'none';

    if (sig === this.lastEncounterSignature) return;
    this.lastEncounterSignature = sig;

    if (!enc && !res) {
      this.el.encounterModal.classList.add('hidden');
      return;
    }

    this.el.encounterModal.classList.remove('hidden');

    if (enc) {
      const tpl = enc.template;
      const choicesHtml = tpl.choices
        .map((ch) => {
          const cantAfford = ch.cost && sim.profile.credits < ch.cost;
          return `
            <button class="enc-choice-btn" data-choice="${ch.id}" ${cantAfford ? 'disabled' : ''}>
              <span class="enc-choice-label">${ch.label}</span>
              <span class="enc-choice-hint">${cantAfford ? '크레딧 부족 · ' : ''}${ch.hint}</span>
            </button>`;
        })
        .join('');

      this.el.encounterCard.innerHTML = `
        <div class="enc-header">
          <div class="enc-icon">${tpl.icon}</div>
          <div>
            <div class="enc-title">${tpl.title}</div>
            <div class="enc-sub">우주 조우 이벤트 · 선택하는 동안 선체는 안전하게 보호됩니다</div>
          </div>
        </div>
        <div class="enc-desc">${tpl.desc}</div>
        <div class="enc-choices">${choicesHtml}</div>
      `;

      this.el.encounterCard.querySelectorAll('[data-choice]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sim.resolveEncounterChoice(btn.dataset.choice);
          this.lastEncounterSignature = '';
          this.updateEncounterModal();
        });
      });
    } else if (res) {
      this.el.encounterCard.innerHTML = `
        <div class="enc-header">
          <div class="enc-icon">${res.icon}</div>
          <div>
            <div class="enc-title">${res.title} — 결과</div>
            <div class="enc-sub">조사가 완료되었습니다</div>
          </div>
        </div>
        <div class="enc-desc" style="border-color:${res.tone === 'warn' ? '#e86a73' : '#6be3d4'};">${res.text}</div>
        <button id="btn-close-enc" class="primary-btn">확인 — 항해 계속하기</button>
      `;

      document.getElementById('btn-close-enc')?.addEventListener('click', () => {
        sim.closeEncounterResult();
        this.lastEncounterSignature = '';
        this.updateEncounterModal();
      });
    }
  }

  updateHUD() {
    const sim = this.sim;
    const p = sim.player;
    const stats = sim.getPlayerDerivedStats();
    const unlocks = sim.getUnlocks();
    const tutInfo = sim.getTutorialInfo();
    const step = sim.profile.tutorialStep;

    // Top bar (progressive visibility + live Multiplayer count)
    this.el.sectorBadge.textContent = `${sim.sector.name} ${sim.sector.stars}`;
    const aiCount = sim.ships.length;
    const remoteInSector = sim.remotePeers.size;
    const realPlayersInSector = remoteInSector + (sim.docked ? 0 : 1);
    const totalCount = aiCount + realPlayersInSector;
    if (sim.mpConnected) {
      this.el.popBadge.textContent = `🌐 온라인 ${sim.onlinePlayersCount}명 · 섹터 ${totalCount}척 (유저 ${realPlayersInSector} + AI ${aiCount})`;
    } else {
      this.el.popBadge.textContent = `👥 섹터 함선: ${totalCount} (AI ${aiCount}${sim.docked ? '' : ' + 나'})`;
    }
    this.el.commBadge.textContent = `🛰 정거장 Lv.${sim.getCommunityLevel()}`;
    this.el.commBadge.classList.toggle('hidden', !unlocks.community);
    this.el.btnRaid?.classList.toggle('hidden', sim.docked || !unlocks.modesAndSkills);
    if (this.el.btnRaid) {
      this.el.btnRaid.textContent = sim.activeRaidInfo ? '🔥 보스 집결' : '🔥 레이드 호출';
    }
    this.el.btnOpenDock.classList.toggle('hidden', !sim.docked && !unlocks.warp);
    this.el.btnOpenDock.textContent = sim.docked ? '🛰 도크 열림' : '🌀 워프 귀환';

    // Raid Boss Top HP Bar
    if (!sim.docked && sim.activeRaidInfo && !tutInfo) {
      const b = sim.activeRaidInfo;
      this.el.raidHud.classList.remove('hidden');
      this.el.raidName.textContent = `🔥 ${b.name} (클릭해 집중 공격)`;
      this.el.raidHpText.textContent = `HP ${b.hp}/${b.maxHp}`;
      this.el.raidHpFill.style.width = `${Math.max(0, Math.min(100, (b.hp / b.maxHp) * 100))}%`;
      this.el.raidShdFill.style.width = `${b.maxShield > 0 ? Math.max(0, Math.min(100, (b.shield / b.maxShield) * 100)) : 0}%`;
    } else {
      this.el.raidHud?.classList.add('hidden');
    }

    // Radar & Comms column (unlocks at Step 5)
    this.el.rightCol.classList.toggle('hidden', !unlocks.radar);

    // Ship Card
    this.el.callsign.textContent = sim.profile.callsign;
    this.el.hullName.textContent = `${stats.hull.name} · ${stats.hull.role}`;
    this.el.credits.textContent = `${sim.profile.credits.toLocaleString()} CR`;
    const unbankedVal = sim.getUnbankedValue();
    this.el.unbanked.textContent = `미정산 +${unbankedVal.toLocaleString()} CR`;

    if (p) {
      const hpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
      const shdPct = Math.max(0, Math.min(100, (p.shield / p.maxShield) * 100));
      const cargoLen = sim.profile.unbankedCargo.length;
      const cargoPct = Math.max(0, Math.min(100, (cargoLen / stats.cargoCap) * 100));

      this.el.barHp.style.width = `${hpPct}%`;
      this.el.valHp.textContent = `${Math.ceil(p.hp)}/${p.maxHp}`;
      this.el.barShd.style.width = `${shdPct}%`;
      this.el.valShd.textContent = `${Math.floor(p.shield)}/${p.maxShield}`;
      this.el.barCargo.style.width = `${cargoPct}%`;
      this.el.valCargo.textContent = `${cargoLen}/${stats.cargoCap}`;
      this.el.status.textContent =
        p.cloakTimer > 0 ? `👻 스텔스 은신 중 (${p.cloakTimer.toFixed(1)}s)` : p.statusText;
    }

    // Active Wingmen chips inside Ship Card
    if (sim.profile.activeWingmen.length > 0) {
      this.el.hudSquad.classList.remove('hidden');
      this.el.hudSquad.innerHTML = sim.profile.activeWingmen
        .map((id) => {
          const def = WINGMEN_ROSTER[id];
          const rec = sim.getWingmanRecord(id);
          return def && rec ? `<span class="squad-chip">★ ${def.name} Lv.${rec.level}</span>` : '';
        })
        .join('');
    } else {
      this.el.hudSquad.classList.add('hidden');
    }

    // Active contracts & anomaly quick-go panel
    this.updateMissionTracker();
    this.updateEncounterModal();

    // In-Space Tutorial Card
    if (!sim.docked && tutInfo) {
      const tutSig = `${tutInfo.step}|${tutInfo.progressText}`;
      if (tutSig !== this.lastTutSignature) {
        this.lastTutSignature = tutSig;
        this.el.tutorialHud.innerHTML = this.buildTutorialCardHTML(tutInfo);
        this.attachSkipHandler(this.el.tutorialHud);
      }
      this.el.tutorialHud.classList.remove('hidden');
    } else {
      this.el.tutorialHud.classList.add('hidden');
    }

    // Comms log (re-render only on change)
    const sig = sim.logs.map((l) => l.id).join(',');
    if (sig !== this.lastLogSignature) {
      this.lastLogSignature = sig;
      this.el.commsLog.innerHTML = sim.logs
        .map((l) => `<div class="comm-item ${l.tone}"><span class="comm-tag">[${l.tag}]</span>${l.text}</div>`)
        .join('');
    }

    // Toast
    if (sim.toast) {
      this.el.toast.textContent = sim.toast.text;
      this.el.toast.style.top = !sim.docked && tutInfo ? '156px' : '54px';
      this.el.toast.classList.remove('hidden');
    } else {
      this.el.toast.classList.add('hidden');
    }

    // Warp Overlay
    if (!sim.docked && p && p.warpActive) {
      const rem = Math.max(0, (1 - p.warpProgress) * stats.warpTime * (p.warpJammed ? 2 : 1));
      this.el.warpOverlay.classList.remove('hidden');
      this.el.warpOverlay.classList.toggle('jammed', p.warpJammed);
      this.el.warpLabel.textContent = p.warpJammed
        ? `⚠ 워프 방해 감지! 충전 감속 중... ${rem.toFixed(1)}s`
        : `🌀 정거장 워프 충전 중... ${rem.toFixed(1)}s`;
      this.el.warpFill.style.width = `${Math.min(100, p.warpProgress * 100)}%`;
    } else {
      this.el.warpOverlay.classList.add('hidden');
    }

    // Progressive Bottom Dock visibility & highlights
    this.el.presetRow.classList.toggle('hidden', !unlocks.modesAndSkills);
    this.el.safetyGroup.classList.toggle('hidden', !unlocks.autoSafety);

    const showAnyAction = unlocks.warp;
    this.el.dockMinimalHint.classList.toggle('hidden', showAnyAction);
    this.el.actionRow.classList.toggle('hidden', !showAnyAction);

    this.el.actMode.classList.toggle('hidden', !unlocks.modesAndSkills);
    this.el.actSkill.classList.toggle('hidden', !unlocks.modesAndSkills);
    this.el.actBeacon.classList.toggle('hidden', !unlocks.beacon);
    this.el.actWarp.classList.toggle('hidden', !unlocks.warp);

    const visibleCount =
      (unlocks.modesAndSkills ? 2 : 0) + (unlocks.beacon ? 1 : 0) + (unlocks.warp ? 1 : 0);
    this.el.actionRow.classList.toggle('cols-1', visibleCount === 1);
    this.el.actionRow.classList.toggle('cols-3', visibleCount === 3);

    const flags = sim.profile.tutorialFlags;
    this.el.actWarp.classList.toggle('tutorial-pulse', !sim.docked && step === 2 && !(p && p.warpActive));
    this.el.actMode.classList.toggle('tutorial-pulse', !sim.docked && step === 5 && !flags.switchedMode);
    this.el.actSkill.classList.toggle('tutorial-pulse', !sim.docked && step === 5 && !flags.usedSkill);
    this.el.actBeacon.classList.toggle('tutorial-pulse', !sim.docked && step === 6);

    const presetObj = sim.getPresetObj();
    this.el.actModeTitle.textContent = `${presetObj.icon} 모드: ${presetObj.label}`;
    this.el.actSkillTitle.textContent = `⚡ ${stats.utility.skillName}`;
    if (p && p.skillCooldown > 0) {
      this.el.actSkill.disabled = true;
      this.el.actSkillSub.textContent = `재사용 대기 ${Math.ceil(p.skillCooldown)}s`;
    } else {
      this.el.actSkill.disabled = sim.docked;
      this.el.actSkillSub.textContent = '준비 완료';
    }

    if (p && p.beaconCooldown > 0) {
      this.el.actBeacon.disabled = true;
      this.el.actBeaconSub.textContent = `재사용 대기 ${Math.ceil(p.beaconCooldown)}s`;
    } else {
      this.el.actBeacon.disabled = sim.docked;
      this.el.actBeaconSub.textContent = '적 근처 🆘 / 안전시 💎';
    }

    this.el.actWarp.disabled = sim.docked;
    if (p && p.warpActive) {
      this.el.actWarp.classList.add('active-warp');
      this.el.actWarpTitle.textContent = '❌ 워프 취소';
      this.el.actWarpSub.textContent = `충전 중 ${Math.round(p.warpProgress * 100)}%`;
    } else {
      this.el.actWarp.classList.remove('active-warp');
      this.el.actWarpTitle.textContent = '🌀 워프 귀환';
      this.el.actWarpSub.textContent = `충전 ${stats.warpTime.toFixed(1)}s 후 안전 정산`;
    }

    if (this.wasDocked !== sim.docked) {
      this.wasDocked = sim.docked;
      this.el.stationModal.classList.toggle('hidden', !sim.docked);
      if (sim.docked) {
        this.switchStationTab('launch');
      }
    }
  }

  renderStation() {
    const sim = this.sim;
    const unlocks = sim.getUnlocks();
    const tutInfo = sim.getTutorialInfo();
    const step = sim.profile.tutorialStep;

    const curStation = sim.getCurrentStation();
    if (this.el.stationTitle) {
      this.el.stationTitle.textContent = `🛰 ${curStation.name}`;
    }
    if (this.el.stationSub) {
      this.el.stationSub.textContent = `${curStation.tagline} · 시세 우대: ${curStation.bonusHint}`;
    }

    this.el.stationCredits.textContent = `${sim.profile.credits.toLocaleString()} CR`;

    // Tab states
    const contractsLocked = step === 0;
    this.el.tabContracts.classList.toggle('locked', contractsLocked);
    const activeCnt = sim.profile.activeContracts.length;
    this.el.tabContracts.textContent = contractsLocked
      ? '🔒 2. 의뢰 게시판'
      : `2. 의뢰 게시판${activeCnt > 0 ? ` (${activeCnt}/2)` : ''}`;

    this.el.tabHangar.classList.toggle('locked', !unlocks.hangar);
    this.el.tabHangar.textContent = unlocks.hangar ? '3. 선체 & 장비' : '🔒 3. 선체 & 장비';
    this.el.tabHangar.classList.toggle(
      'tutorial-pulse',
      step === 4 && !sim.hasBoughtAnyUpgrade() && this.activeTab !== 'hangar'
    );

    const loungeLocked = step === 0;
    const activeW = sim.profile.activeWingmen.length;
    this.el.tabLounge.classList.toggle('locked', loungeLocked);
    this.el.tabLounge.textContent = loungeLocked
      ? '🔒 4. 선술집 (동료)'
      : `4. 선술집${activeW > 0 ? ` (${activeW}/2)` : ' (동료)'}`;

    const launchTabBtn = document.querySelector('.tab-btn[data-tab="launch"]');
    if (launchTabBtn) {
      launchTabBtn.classList.toggle(
        'tutorial-pulse',
        step === 4 && sim.hasBoughtAnyUpgrade() && this.activeTab !== 'launch'
      );
    }

    this.el.tabCommunity.classList.toggle('locked', !unlocks.community);
    this.el.tabCommunity.textContent = unlocks.community ? '5. 평판 & 정거장' : '🔒 5. 평판 & 정거장';

    if (tutInfo) {
      this.el.stationTutorial.innerHTML = this.buildTutorialCardHTML(tutInfo);
      this.el.stationTutorial.classList.remove('hidden');
      this.attachSkipHandler(this.el.stationTutorial);
    } else {
      this.el.stationTutorial.classList.add('hidden');
    }

    if (this.activeTab === 'launch') {
      this.renderLaunchTab();
    } else if (this.activeTab === 'contracts') {
      this.renderContractsTab();
    } else if (this.activeTab === 'hangar') {
      this.renderHangarTab();
    } else if (this.activeTab === 'lounge') {
      this.renderLoungeTab();
    } else {
      this.renderCommunityTab();
    }
  }

  renderLaunchTab() {
    const sim = this.sim;
    const unlocks = sim.getUnlocks();
    const step = sim.profile.tutorialStep;

    if (step === 0) {
      const sec = SECTORS.tier1;
      const stats = sim.getPlayerDerivedStats();
      this.el.stationBody.innerHTML = `
        <div class="welcome-launch">
          <div class="card-box">
            <h2>🚀 내 첫 우주선 준비 완료</h2>
            <div class="sector-desc" style="margin-bottom:12px;">
              현재 탑승 선체: <strong style="color:#6be3d4;">${stats.hull.name}</strong> (체력 ${stats.maxHp} · 실드 ${stats.maxShield} · 화물칸 ${stats.cargoCap})<br/>
              출항하면 함선이 알아서 소행성을 찾아 채굴합니다. 천천히 지켜보며 의뢰·조우 이벤트·장비 기능을 하나씩 열어보세요!
            </div>
            <div class="sector-card selected" style="cursor:default;">
              <div class="sector-top">
                <span>${sec.name}</span>
                <span style="color:#6be3d4">${sec.stars} ${sec.riskLabel}</span>
              </div>
              <div class="sector-desc">${sec.desc}</div>
            </div>
            <button id="btn-launch" class="primary-btn tutorial-pulse" style="margin-top:10px;">
              🚀 첫 출항하기
            </button>
          </div>
        </div>
      `;
      document.getElementById('btn-launch')?.addEventListener('click', () => {
        sim.undock('tier1');
        this.renderPresetButtons();
      });
      return;
    }

    if (!unlocks.advancedSectors) {
      this.selectedSectorId = 'tier1';
    }

    const curStation = sim.getCurrentStation();
    const counts = {};
    for (const id of sim.profile.unbankedCargo) {
      counts[id] = (counts[id] || 0) + 1;
    }
    const cargoEntries = Object.entries(counts);
    const totalVal = sim.getUnbankedValue(curStation.id);
    const repairCost = sim.getRepairCost();
    const hp = sim.player ? Math.ceil(sim.player.hp) : 120;
    const maxHp = sim.player ? sim.player.maxHp : 120;

    const summaryHtml = sim.lastSummary
      ? `<div class="summary-banner ${sim.lastSummary.type === 'rescued' ? 'rescued' : ''}">
           <div class="summary-title">${sim.lastSummary.title}</div>
           <div>${sim.lastSummary.message}</div>
         </div>`
      : '';

    const cargoHtml =
      cargoEntries.length > 0
        ? cargoEntries
            .map(([id, cnt]) => {
              const item = LOOT_ITEMS[id];
              const unit = sim.getItemSellPrice(id, curStation.id);
              const sub = unit * cnt;
              const stationRate = curStation.priceBonus?.[id] || 1.0;
              const bonusTag = stationRate > 1.05 ? ` <span style="color:#7ce38b; font-size:10.5px;">(우대 ${stationRate}x)</span>` : '';
              return `<div class="cargo-item">
                <span style="color:${item.color}">${item.name} × ${cnt}${bonusTag}</span>
                <span>+${sub} CR</span>
              </div>`;
            })
            .join('')
        : `<div class="sector-desc">보유 중인 미정산 화물이 없습니다. 의뢰를 수주하거나 교역품/광석을 모아보세요!</div>`;

    const sectorHtml = Object.values(SECTORS)
      .map((sec) => {
        const locked = sec.tier > 1 && !unlocks.advancedSectors;
        const stInfo = STATIONS[sec.id];
        const uniqueOres = [...new Set(sec.orePool)];
        const oreTags = uniqueOres
          .map((id) => {
            const it = LOOT_ITEMS[id];
            return `<span class="ore-tag" style="color:${it.color}; border-color:${it.color}44;">${it.name}</span>`;
          })
          .join('');
        const richItem = LOOT_ITEMS[sec.richOre];
        const richTag = `<span class="ore-tag" style="color:${richItem.color}; border-color:${richItem.color}66;">✨ ${richItem.name}</span>`;
        return `
        <div class="sector-card ${this.selectedSectorId === sec.id ? 'selected' : ''} ${locked ? 'locked' : ''}" data-sector="${sec.id}" data-locked="${locked ? '1' : '0'}">
          <div class="sector-top">
            <span>${locked ? '🔒 ' : ''}${sec.name}</span>
            <span style="color:${sec.tier === 3 ? '#e86a73' : sec.tier === 2 ? '#f2c46d' : '#6be3d4'}">${locked ? '튜토리얼 완료 시 해금' : `${sec.stars} ${sec.riskLabel}`}</span>
          </div>
          <div class="sector-desc">${sec.desc}</div>
          <div class="sector-desc" style="color:#a9c4eb; margin-top:3px;">🛰 ${stInfo.name} · ${stInfo.bonusHint}</div>
          <div class="sector-ores"><span class="ore-lbl">획득 광물:</span> ${oreTags} ${richTag}</div>
        </div>`;
      })
      .join('');

    const tradeGood = LOOT_ITEMS[curStation.sellGoodId];
    const stats = sim.getPlayerDerivedStats();
    const canBuyTrade =
      tradeGood &&
      sim.profile.credits >= tradeGood.buyPrice &&
      sim.profile.unbankedCargo.length < stats.cargoCap;
    const tradeBoxHtml =
      unlocks.advancedSectors && tradeGood
        ? `<div class="trade-box">
             <div style="font-size:11.5px; font-weight:700; color:#ffd978;">🏪 이 정거장 특산 교역품 (다른 성계 판매 시 고수익)</div>
             <div class="trade-row">
               <div>
                 <div style="color:${tradeGood.color}; font-weight:700;">${tradeGood.name}</div>
                 <div class="sector-desc">매입가 ${tradeGood.buyPrice} CR · 화물칸 ${sim.profile.unbankedCargo.length}/${stats.cargoCap}</div>
               </div>
               <button id="btn-buy-trade" class="icon-btn accent-btn" ${!canBuyTrade ? 'disabled' : ''}>
                 📦 1개 매입 (-${tradeGood.buyPrice} CR)
               </button>
             </div>
           </div>`
        : '';

    const mult = sim.getTradeMultiplier();
    const bonusPct = Math.round((mult - 1) * 100);
    const pulseSell = step === 3 && totalVal > 0;
    const pulseLaunch = step === 4 && sim.hasBoughtAnyUpgrade();

    this.el.stationBody.innerHTML = `
      ${summaryHtml}
      <div class="two-col">
        <div class="card-box">
          <h2>📦 미정산 화물 &amp; 정거장 교역</h2>
          <div class="cargo-list">${cargoHtml}</div>
          <button id="btn-sell-all" class="secondary-btn ${pulseSell ? 'tutorial-pulse' : ''}" ${totalVal <= 0 ? 'disabled' : ''}>
            💰 화물 일괄 판매 (+${totalVal.toLocaleString()} CR${bonusPct > 0 ? `, 보너스 +${bonusPct}%` : ''})
          </button>
          ${tradeBoxHtml}
          <div style="margin-top:12px; padding-top:10px; border-top:1px solid #26365c;">
            <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
              <span>선체 내구도</span>
              <span style="color:#7ce38b; font-weight:700;">${hp} / ${maxHp}</span>
            </div>
            <button id="btn-repair" class="secondary-btn" ${repairCost <= 0 ? 'disabled' : ''}>
              🔧 선체 완전 수리 (${repairCost > 0 ? `-${Math.min(repairCost, sim.profile.credits)} CR` : '완전 상태'})
            </button>
          </div>
          <div style="margin-top:10px; padding-top:8px; border-top:1px solid #26365c; display:flex; justify-content:space-between; align-items:center;">
            <span class="sector-desc">수주 중인 의뢰: <strong style="color:#6be3d4;">${sim.profile.activeContracts.length} / 2</strong></span>
            <button id="btn-go-contracts" class="icon-btn">📜 의뢰 보러가기</button>
          </div>
        </div>

        <div class="card-box">
          <h2>🌌 출항할 성계 선택</h2>
          ${sectorHtml}
          <button id="btn-launch" class="primary-btn ${pulseLaunch ? 'tutorial-pulse' : ''}" style="margin-top:8px;">
            🚀 ${SECTORS[this.selectedSectorId].name} 출항하기
          </button>
        </div>
      </div>
    `;

    document.getElementById('btn-sell-all')?.addEventListener('click', () => {
      sim.sellAllCargo();
      this.renderStation();
    });

    document.getElementById('btn-buy-trade')?.addEventListener('click', () => {
      sim.buyTradeGood(curStation.sellGoodId);
      this.renderStation();
    });

    document.getElementById('btn-repair')?.addEventListener('click', () => {
      sim.repairShip();
      this.renderStation();
    });

    document.getElementById('btn-go-contracts')?.addEventListener('click', () => {
      this.switchStationTab('contracts');
    });

    document.querySelectorAll('.sector-card').forEach((card) => {
      card.addEventListener('click', () => {
        if (card.dataset.locked === '1') return;
        this.selectedSectorId = card.dataset.sector;
        this.renderStation();
      });
    });

    document.getElementById('btn-launch')?.addEventListener('click', () => {
      sim.undock(this.selectedSectorId);
      this.renderPresetButtons();
    });
  }

  renderContractsTab() {
    const sim = this.sim;
    const active = sim.profile.activeContracts;
    const avail = sim.profile.availableContracts;
    const merchLv = sim.getFactionLevel('merchant');

    const activeHtml =
      active.length > 0
        ? active
            .map((c) => {
              const fac = FACTIONS[c.faction];
              const bonusCr = Math.round(c.rewardCredits * (1 + merchLv * 0.1));
              return `
                <div class="contract-card active-contract">
                  <div>
                    <div class="contract-head">
                      <span class="shop-title">${c.icon} ${c.title}</span>
                      <span class="contract-reward">+${bonusCr} CR</span>
                    </div>
                    <div class="shop-role" style="color:${fac.color}; margin-top:2px;">${fac.icon} ${fac.name} +${c.rewardRep}</div>
                    <div class="shop-desc" style="margin-top:5px;">${c.desc}</div>
                    <div class="tracker-prog" style="margin-top:6px;">${this.formatContractProgress(c)}</div>
                  </div>
                  <button class="secondary-btn btn-abandon" data-id="${c.id}">의뢰 포기</button>
                </div>`;
            })
            .join('')
        : `<div class="sector-desc" style="margin-bottom:12px;">현재 수주 중인 의뢰가 없습니다. 아래 게시판에서 최대 2개까지 골라보세요!</div>`;

    const availHtml = avail
      .map((c) => {
        const fac = FACTIONS[c.faction];
        const bonusCr = Math.round(c.rewardCredits * (1 + merchLv * 0.1));
        const full = active.length >= 2;
        return `
          <div class="contract-card">
            <div>
              <div class="contract-head">
                <span class="shop-title">${c.icon} ${c.title}</span>
                <span class="contract-reward">+${bonusCr} CR</span>
              </div>
              <div class="shop-role" style="color:${fac.color}; margin-top:2px;">${fac.icon} ${fac.name} +${c.rewardRep}</div>
              <div class="shop-desc" style="margin-top:5px;">${c.desc}</div>
            </div>
            <button class="secondary-btn btn-accept" data-id="${c.id}" ${full ? 'disabled' : ''}>
              ${full ? '최대 2개 수주 중' : '📜 의뢰 수주하기'}
            </button>
          </div>`;
      })
      .join('');

    this.el.stationBody.innerHTML = `
      <div class="section-heading">📌 진행 중인 의뢰 (${active.length} / 2)</div>
      <div class="contract-grid">${activeHtml}</div>

      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <div class="section-heading" style="margin:0;">📜 정거장 의뢰 게시판</div>
        <button id="btn-refresh-contracts" class="icon-btn">🔄 새 의뢰 목록 갱신</button>
      </div>
      <div class="contract-grid">${availHtml}</div>
    `;

    document.querySelectorAll('.btn-accept').forEach((btn) => {
      btn.addEventListener('click', () => {
        sim.acceptContract(btn.dataset.id);
        this.renderStation();
      });
    });

    document.querySelectorAll('.btn-abandon').forEach((btn) => {
      btn.addEventListener('click', () => {
        sim.abandonContract(btn.dataset.id);
        this.renderStation();
      });
    });

    document.getElementById('btn-refresh-contracts')?.addEventListener('click', () => {
      sim.refreshContracts(true);
      this.renderStation();
    });
  }

  renderHangarTab() {
    const sim = this.sim;
    const needFirstBuy = sim.profile.tutorialStep === 4 && !sim.hasBoughtAnyUpgrade();

    const hullsHtml = Object.values(HULLS)
      .map((h) => {
        const owned = sim.profile.ownedHulls.includes(h.id);
        const equipped = sim.profile.hullId === h.id;
        const canBuy = sim.profile.credits >= h.price;
        return `
          <div class="shop-card ${equipped ? 'equipped' : ''}">
            <div>
              <div class="shop-title">${h.name}</div>
              <div class="shop-role">${h.role}</div>
              <div class="shop-stats" style="margin:5px 0;">HP ${h.maxHp} · SHD ${h.baseShield} · 화물 ${h.cargoCap} · 속도 ${h.speed}</div>
              <div class="shop-desc">${h.desc}</div>
            </div>
            <button class="secondary-btn btn-hull" data-hull="${h.id}" ${!owned && !canBuy ? 'disabled' : ''}>
              ${equipped ? '✔ 탑승 중' : owned ? '탑승하기' : `구매 (${h.price} CR)`}
            </button>
          </div>`;
      })
      .join('');

    const slotNames = {
      weapon: '⚔ 무기 (Weapon)',
      shield: '🛡 방어막 (Shield)',
      engine: '🚀 엔진 (Engine)',
      utility: '🔧 특수 장비 & 전술 스킬 [2]',
    };

    const modulesHtml = Object.keys(slotNames)
      .map((slot) => {
        const cards = MODULES[slot]
          .map((m) => {
            const owned = sim.profile.ownedModules[slot].includes(m.id);
            const equipped = sim.profile.equipped[slot] === m.id;
            const canBuy = sim.profile.credits >= m.price;
            const highlightBuy = needFirstBuy && !owned && canBuy && m.price > 0 && m.price <= 260;
            return `
              <div class="shop-card ${equipped ? 'equipped' : ''}">
                <div>
                  <div class="shop-title">${m.name}</div>
                  <div class="shop-desc" style="margin-top:4px;">${m.desc}</div>
                </div>
                <button class="secondary-btn btn-mod ${highlightBuy ? 'tutorial-pulse' : ''}" data-slot="${slot}" data-mod="${m.id}" ${!owned && !canBuy ? 'disabled' : ''}>
                  ${equipped ? '✔ 장착 중' : owned ? '장착하기' : `구매 (${m.price} CR)`}
                </button>
              </div>`;
          })
          .join('');
        return `<div class="section-heading">${slotNames[slot]}</div><div class="shop-grid">${cards}</div>`;
      })
      .join('');

    const paintBtns = Object.values(SHIP_PAINTS)
      .map((pt) => {
        const owned = sim.profile.ownedPaints.includes(pt.id);
        const equipped = sim.profile.paintId === pt.id;
        const canBuy = sim.profile.credits >= pt.price;
        return `
          <button class="swatch-btn btn-paint ${equipped ? 'equipped' : ''}" data-paint="${pt.id}" ${!owned && !canBuy ? 'disabled' : ''}>
            <span class="swatch-dot" style="background:${pt.preview};"></span>
            <span>${pt.name}${equipped ? ' ✔' : owned ? '' : ` (${pt.price} CR)`}</span>
          </button>`;
      })
      .join('');

    const trailBtns = Object.values(ENGINE_TRAILS)
      .map((tr) => {
        const owned = sim.profile.ownedTrails.includes(tr.id);
        const equipped = sim.profile.trailId === tr.id;
        const canBuy = sim.profile.credits >= tr.price;
        const dotCls = tr.color === 'rainbow' ? 'swatch-dot rainbow' : 'swatch-dot';
        const dotStyle = tr.color === 'rainbow' ? '' : `background:${tr.color};`;
        return `
          <button class="swatch-btn btn-trail ${equipped ? 'equipped' : ''}" data-trail="${tr.id}" ${!owned && !canBuy ? 'disabled' : ''}>
            <span class="${dotCls}" style="${dotStyle}"></span>
            <span>${tr.name}${equipped ? ' ✔' : owned ? '' : ` (${tr.price} CR)`}</span>
          </button>`;
      })
      .join('');

    this.el.stationBody.innerHTML = `
      <div class="section-heading">🎨 함선 도색 &amp; 엔진 궤적 커스터마이징</div>
      <div class="swatch-row">${paintBtns}</div>
      <div class="swatch-row">${trailBtns}</div>

      <div class="section-heading">🚀 선체 (Hull) — 내 함선 1척의 역할 결정</div>
      <div class="shop-grid">${hullsHtml}</div>
      ${modulesHtml}
    `;

    document.querySelectorAll('.btn-paint').forEach((btn) => {
      btn.addEventListener('click', () => {
        sim.buyOrEquipPaint(btn.dataset.paint);
        this.renderStation();
      });
    });

    document.querySelectorAll('.btn-trail').forEach((btn) => {
      btn.addEventListener('click', () => {
        sim.buyOrEquipTrail(btn.dataset.trail);
        this.renderStation();
      });
    });

    document.querySelectorAll('.btn-hull').forEach((btn) => {
      btn.addEventListener('click', () => {
        sim.buyOrEquipHull(btn.dataset.hull);
        this.renderStation();
      });
    });

    document.querySelectorAll('.btn-mod').forEach((btn) => {
      btn.addEventListener('click', () => {
        sim.buyOrEquipModule(btn.dataset.slot, btn.dataset.mod);
        this.renderStation();
      });
    });
  }

  renderLoungeTab() {
    const sim = this.sim;
    const activeIds = sim.profile.activeWingmen;

    const cards = Object.values(WINGMEN_ROSTER)
      .map((w) => {
        const rec = sim.getWingmanRecord(w.id);
        const deployed = activeIds.includes(w.id);
        const canBuy = sim.profile.credits >= w.price;
        const lv = rec ? rec.level : 1;
        const nextExp = WINGMAN_EXP_TABLE[lv] || WINGMAN_EXP_TABLE[WINGMAN_EXP_TABLE.length - 1];
        const expText = rec
          ? lv >= WINGMAN_EXP_TABLE.length
            ? `Lv.${lv} (MAX)`
            : `Lv.${lv} · EXP ${rec.exp}/${nextExp}`
          : '미영입';

        return `
          <div class="shop-card ${deployed ? 'equipped' : ''}">
            <div>
              <div class="contract-head">
                <span class="shop-title">★ ${w.name}</span>
                <span class="shop-role" style="color:${w.color};">${w.roleLabel}</span>
              </div>
              <div class="shop-stats" style="margin:4px 0;">${w.title} · ${expText}</div>
              <div class="shop-desc">${w.desc}</div>
              <div class="pilot-quote">"${w.lines[0]}"</div>
            </div>
            ${
              rec
                ? `<button class="secondary-btn btn-deploy-wingman" data-id="${w.id}">
                     ${deployed ? '✔ 편대 동행 중 (해제)' : activeIds.length >= 2 ? '편대 만원 (2/2)' : '🚀 편대에 합류시키기'}
                   </button>`
                : `<button class="secondary-btn btn-hire-wingman" data-id="${w.id}" ${!canBuy ? 'disabled' : ''}>
                     🤝 영입하기 (${w.price} CR)
                   </button>`
            }
          </div>`;
      })
      .join('');

    this.el.stationBody.innerHTML = `
      <div class="section-heading">🍻 정거장 선술집 — AI 동료 파일럿 영입 &amp; 편대 편성 (${activeIds.length} / 2 동행 중)</div>
      <div class="sector-desc" style="margin-bottom:12px;">
        최대 2명의 동료 파일럿과 함께 출항할 수 있습니다. 함께 채굴·전투·의뢰를 수행하면 동료가 레벨업(Lv.1 → Lv.5)하며 영구적으로 강해집니다!
      </div>
      <div class="shop-grid">${cards}</div>
    `;

    document.querySelectorAll('.btn-hire-wingman').forEach((btn) => {
      btn.addEventListener('click', () => {
        sim.hireWingman(btn.dataset.id);
        this.renderStation();
      });
    });

    document.querySelectorAll('.btn-deploy-wingman').forEach((btn) => {
      btn.addEventListener('click', () => {
        sim.toggleDeployWingman(btn.dataset.id);
        this.renderStation();
      });
    });
  }

  renderCommunityTab() {
    const sim = this.sim;
    const prog = Math.floor(sim.profile.communityProgress);

    // 3 Factions Reputation
    const factionsHtml = Object.values(FACTIONS)
      .map((fac) => {
        const pts = sim.profile.reputation?.[fac.id] || 0;
        const lv = sim.getFactionLevel(fac.id);
        const nextGoal = fac.thresholds[lv + 1] || fac.thresholds[fac.thresholds.length - 1];
        const pct = Math.min(100, Math.round((pts / nextGoal) * 100));
        return `
          <div class="faction-card">
            <div style="display:flex; justify-content:space-between; font-weight:700;">
              <span style="color:${fac.color}">${fac.icon} ${fac.name}</span>
              <span>Lv.${lv} (${pts}/${nextGoal})</span>
            </div>
            <div class="comm-bar-track"><div class="comm-bar-fill" style="width:${pct}%; background:${fac.color};"></div></div>
            <div class="sector-desc">${fac.perkSummary(lv)}</div>
          </div>`;
      })
      .join('');

    const rows = COMMUNITY_LEVELS.map((lvl) => {
      const done = prog >= lvl.goal;
      const pct = Math.min(100, Math.round((prog / lvl.goal) * 100));
      return `
        <div class="comm-row ${done ? 'done' : ''}">
          <div style="display:flex; justify-content:space-between; font-weight:700;">
            <span>Lv.${lvl.level} — ${lvl.name}</span>
            <span style="color:${done ? '#7ce38b' : '#f2c46d'}">${done ? '✔ 가동 중' : `${prog} / ${lvl.goal}`}</span>
          </div>
          <div class="comm-bar-track"><div class="comm-bar-fill" style="width:${pct}%"></div></div>
          <div class="sector-desc">${lvl.bonus}</div>
        </div>`;
    }).join('');

    const st = sim.profile.stats;
    this.el.stationBody.innerHTML = `
      <div class="section-heading">⭐ 3대 세력 평판 &amp; 영구 특전 (의뢰·우주 조우 선택으로 성장)</div>
      <div class="faction-grid">${factionsHtml}</div>

      <div class="section-heading">🛰 정거장 공동 프로젝트 (유저 화물 정산 + AI 상단 납품)</div>
      ${rows}

      <div class="section-heading" style="margin-top:16px;">📊 항해 기록</div>
      <div class="stats-grid">
        <div class="stat-tile"><div class="stat-num">${st.sorties}</div><div class="stat-lbl">총 출항</div></div>
        <div class="stat-tile"><div class="stat-num">${st.extractions}</div><div class="stat-lbl">무사 귀환</div></div>
        <div class="stat-tile"><div class="stat-num">${st.contractsCompleted || 0}</div><div class="stat-lbl">의뢰 완료</div></div>
        <div class="stat-tile"><div class="stat-num">${st.encountersResolved || 0}</div><div class="stat-lbl">조우 해결</div></div>
        <div class="stat-tile"><div class="stat-num">${st.piratesDefeated}</div><div class="stat-lbl">해적 격파</div></div>
        <div class="stat-tile"><div class="stat-num">${st.oresMined}</div><div class="stat-lbl">채굴 광석</div></div>
      </div>
      <div style="margin-top:16px; display:flex; justify-content:flex-end; gap:8px;">
        <button id="btn-restart-tut" class="icon-btn">튜토리얼 다시 시작</button>
        <button id="btn-reset-save" class="icon-btn" style="border-color:#e86a73; color:#f29aa1;">저장 데이터 초기화</button>
      </div>
    `;

    document.getElementById('btn-restart-tut')?.addEventListener('click', () => {
      sim.restartTutorial();
      this.selectedSectorId = 'tier1';
      this.switchStationTab('launch');
    });

    document.getElementById('btn-reset-save')?.addEventListener('click', () => {
      if (window.confirm('정말 모든 진행도를 초기화할까요?')) {
        sim.resetSave();
        this.selectedSectorId = sim.profile.sectorId;
        this.el.inputCallsign.value = sim.profile.callsign;
        this.renderPresetButtons();
        this.switchStationTab('launch');
      }
    });
  }
}
