import {
  HULLS,
  MODULES,
  LOOT_ITEMS,
  SECTORS,
  PRESETS,
  COMMUNITY_LEVELS,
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
    this.wasDocked = null;

    this.el = {
      sectorBadge: document.getElementById('hud-sector-badge'),
      popBadge: document.getElementById('hud-pop-badge'),
      commBadge: document.getElementById('hud-comm-badge'),
      btnAudio: document.getElementById('btn-audio'),
      btnOpenDock: document.getElementById('btn-open-dock'),
      btnZoomIn: document.getElementById('btn-zoom-in'),
      btnZoomOut: document.getElementById('btn-zoom-out'),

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
      stationTutorial: document.getElementById('station-tutorial'),
      stationBody: document.getElementById('station-body'),
      stationCredits: document.getElementById('station-credits'),
      inputCallsign: document.getElementById('input-callsign'),
      tabHangar: document.getElementById('tab-hangar'),
      tabCommunity: document.getElementById('tab-community'),
    };

    this.bindEvents();
    this.renderPresetButtons();
    this.renderStation();
  }

  bindEvents() {
    this.el.btnAudio.addEventListener('click', () => {
      const on = audio.toggle();
      this.el.btnAudio.textContent = on ? '🔊 소리' : '🔇 소리';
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
        if (tab === 'hangar' && !unlocks.hangar) return;
        if (tab === 'community' && !unlocks.community) return;
        this.switchStationTab(tab);
      });
    });

    // Keyboard shortcuts 1~4 (respecting progressive unlocks)
    window.addEventListener('keydown', (e) => {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      if (this.sim.docked) return;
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

  updateHUD() {
    const sim = this.sim;
    const p = sim.player;
    const stats = sim.getPlayerDerivedStats();
    const unlocks = sim.getUnlocks();
    const tutInfo = sim.getTutorialInfo();
    const step = sim.profile.tutorialStep;

    // Top bar (progressive visibility)
    this.el.sectorBadge.textContent = `${sim.sector.name} ${sim.sector.stars}`;
    const aiCount = sim.ships.length;
    const totalCount = aiCount + (sim.docked ? 0 : 1);
    this.el.popBadge.textContent = `👥 섹터 함선: ${totalCount} (AI ${aiCount}${sim.docked ? '' : ' + 나'})`;
    this.el.commBadge.textContent = `🛰 정거장 Lv.${sim.getCommunityLevel()}`;
    this.el.commBadge.classList.toggle('hidden', !unlocks.community);
    this.el.btnOpenDock.classList.toggle('hidden', !sim.docked && !unlocks.warp);
    this.el.btnOpenDock.textContent = sim.docked ? '🛰 도크 열림' : '🌀 워프 귀환';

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
      this.el.status.textContent = p.statusText;
    }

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

    // Toast (shift slightly below tutorial HUD when tutorial active)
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

    // Gentle pulse highlights on current tutorial target buttons
    const flags = sim.profile.tutorialFlags;
    this.el.actWarp.classList.toggle('tutorial-pulse', !sim.docked && step === 2 && !(p && p.warpActive));
    this.el.actMode.classList.toggle('tutorial-pulse', !sim.docked && step === 5 && !flags.switchedMode);
    this.el.actSkill.classList.toggle('tutorial-pulse', !sim.docked && step === 5 && !flags.usedSkill);
    this.el.actBeacon.classList.toggle('tutorial-pulse', !sim.docked && step === 6);

    // Bottom 4 Action Button labels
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

    // Toggle station modal visibility when docked state flips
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

    this.el.stationCredits.textContent = `${sim.profile.credits.toLocaleString()} CR`;

    // Update tab lock states & gentle tutorial highlights
    this.el.tabHangar.classList.toggle('locked', !unlocks.hangar);
    this.el.tabHangar.textContent = unlocks.hangar ? '2. 선체 & 장비' : '🔒 2. 선체 & 장비';
    this.el.tabHangar.classList.toggle(
      'tutorial-pulse',
      step === 4 && !sim.hasBoughtAnyUpgrade() && this.activeTab !== 'hangar'
    );

    const launchTabBtn = document.querySelector('.tab-btn[data-tab="launch"]');
    if (launchTabBtn) {
      launchTabBtn.classList.toggle(
        'tutorial-pulse',
        step === 4 && sim.hasBoughtAnyUpgrade() && this.activeTab !== 'launch'
      );
    }

    this.el.tabCommunity.classList.toggle('locked', !unlocks.community);
    this.el.tabCommunity.textContent = unlocks.community ? '3. 공동 프로젝트 & 기록' : '🔒 3. 공동 프로젝트 & 기록';

    // Station tutorial guide header
    if (tutInfo) {
      this.el.stationTutorial.innerHTML = this.buildTutorialCardHTML(tutInfo);
      this.el.stationTutorial.classList.remove('hidden');
      this.attachSkipHandler(this.el.stationTutorial);
    } else {
      this.el.stationTutorial.classList.add('hidden');
    }

    if (this.activeTab === 'launch') {
      this.renderLaunchTab();
    } else if (this.activeTab === 'hangar') {
      this.renderHangarTab();
    } else {
      this.renderCommunityTab();
    }
  }

  renderLaunchTab() {
    const sim = this.sim;
    const unlocks = sim.getUnlocks();
    const step = sim.profile.tutorialStep;

    // Step 0: Ultra-clean, welcoming First Launch view (no overwhelming panels!)
    if (step === 0) {
      const sec = SECTORS.tier1;
      const stats = sim.getPlayerDerivedStats();
      this.el.stationBody.innerHTML = `
        <div class="welcome-launch">
          <div class="card-box">
            <h2>🚀 내 첫 우주선 준비 완료</h2>
            <div class="sector-desc" style="margin-bottom:12px;">
              현재 탑승 선체: <strong style="color:#6be3d4;">${stats.hull.name}</strong> (체력 ${stats.maxHp} · 실드 ${stats.maxShield} · 화물칸 ${stats.cargoCap})<br/>
              출항하면 함선이 알아서 소행성을 찾아 채굴합니다. 천천히 지켜보며 기능을 하나씩 열어보세요!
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

    const mult = sim.getTradeMultiplier();
    const counts = {};
    for (const id of sim.profile.unbankedCargo) {
      counts[id] = (counts[id] || 0) + 1;
    }
    const cargoEntries = Object.entries(counts);
    const totalVal = sim.getUnbankedValue();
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
              const sub = Math.round(item.value * mult) * cnt;
              return `<div class="cargo-item">
                <span style="color:${item.color}">${item.name} × ${cnt}</span>
                <span>+${sub} CR</span>
              </div>`;
            })
            .join('')
        : `<div class="sector-desc">보유 중인 미정산 화물이 없습니다. 출항하여 광석과 잔해를 수집해 보세요!</div>`;

    const sectorHtml = Object.values(SECTORS)
      .map((sec) => {
        const locked = sec.tier > 1 && !unlocks.advancedSectors;
        return `
        <div class="sector-card ${this.selectedSectorId === sec.id ? 'selected' : ''} ${locked ? 'locked' : ''}" data-sector="${sec.id}" data-locked="${locked ? '1' : '0'}">
          <div class="sector-top">
            <span>${locked ? '🔒 ' : ''}${sec.name}</span>
            <span style="color:${sec.tier === 3 ? '#e86a73' : sec.tier === 2 ? '#f2c46d' : '#6be3d4'}">${locked ? '튜토리얼 완료 시 해금' : `${sec.stars} ${sec.riskLabel}`}</span>
          </div>
          <div class="sector-desc">${sec.desc}</div>
        </div>`;
      })
      .join('');

    const pulseSell = step === 3 && totalVal > 0;
    const pulseLaunch = step === 4 && sim.hasBoughtAnyUpgrade();

    this.el.stationBody.innerHTML = `
      ${summaryHtml}
      <div class="two-col">
        <div class="card-box">
          <h2>📦 미정산 화물 &amp; 정비</h2>
          <div class="cargo-list">${cargoHtml}</div>
          <button id="btn-sell-all" class="secondary-btn ${pulseSell ? 'tutorial-pulse' : ''}" ${totalVal <= 0 ? 'disabled' : ''}>
            💰 화물 일괄 판매 (+${totalVal.toLocaleString()} CR${mult > 1 ? ', 무역 보너스 +10%' : ''})
          </button>
          <div style="margin-top:12px; padding-top:10px; border-top:1px solid #26365c;">
            <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
              <span>선체 내구도</span>
              <span style="color:#7ce38b; font-weight:700;">${hp} / ${maxHp}</span>
            </div>
            <button id="btn-repair" class="secondary-btn" ${repairCost <= 0 ? 'disabled' : ''}>
              🔧 선체 완전 수리 (${repairCost > 0 ? `-${Math.min(repairCost, sim.profile.credits)} CR` : '완전 상태'})
            </button>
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

    document.getElementById('btn-repair')?.addEventListener('click', () => {
      sim.repairShip();
      this.renderStation();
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

    this.el.stationBody.innerHTML = `
      <div class="section-heading">🚀 선체 (Hull) — 내 함선 1척의 역할 결정</div>
      <div class="shop-grid">${hullsHtml}</div>
      ${modulesHtml}
    `;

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

  renderCommunityTab() {
    const sim = this.sim;
    const prog = Math.floor(sim.profile.communityProgress);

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
      <div class="section-heading">🛰 정거장 공동 프로젝트 (유저 화물 정산 + AI 상단 정기 납품)</div>
      <div class="sector-desc" style="margin-bottom:10px;">
        우주 정거장의 발전은 혼자만의 몫이 아닙니다. 당신의 화물 정산과 AI 상단들의 납품이 합쳐져 섹터 전체가 안전하고 풍요로워집니다.
      </div>
      ${rows}
      <div class="section-heading" style="margin-top:16px;">📊 항해 기록</div>
      <div class="stats-grid">
        <div class="stat-tile"><div class="stat-num">${st.sorties}</div><div class="stat-lbl">총 출항</div></div>
        <div class="stat-tile"><div class="stat-num">${st.extractions}</div><div class="stat-lbl">무사 귀환</div></div>
        <div class="stat-tile"><div class="stat-num">${st.oresMined}</div><div class="stat-lbl">채굴 광석</div></div>
        <div class="stat-tile"><div class="stat-num">${st.piratesDefeated}</div><div class="stat-lbl">해적 격파</div></div>
        <div class="stat-tile"><div class="stat-num">${st.rescues}</div><div class="stat-lbl">조난 구조</div></div>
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
