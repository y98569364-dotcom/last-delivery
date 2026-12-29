import './styles.css';
import { V_ROADS, H_ROADS } from '../world/cityBuilder.js';

// STRICTLY ZERO UNICODE EMOJIS — Pure Monochrome Inline SVG Vector Icons
const ICONS = {
  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.09a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  star: `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  arrow: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z"/></svg>`,
  interact: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a2 2 0 0 0-4 0v4"/><path d="M14 10V4a2 2 0 0 0-4 0v6"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg>`,
  sprint: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="15" cy="4" r="2"/><path d="M7 21l3-6 2.5 2L14 12l-3-2-4 2"/><path d="M14 12l4-1 2-3"/></svg>`,
  scooter: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M9 17h6l2-7h-3l-1-4h-3"/><path d="M5 12h7"/></svg>`,
  horn: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
  pistol: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h16v4H11l-2 7H5l1.5-7H3z"/><path d="M19 9h2v2h-2"/><path d="M11 12l1 3"/></svg>`,
  fire: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="7"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>`,
  gas: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/><polyline points="18 9 12 3 6 9"/></svg>`,
  brake: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="2"/><line x1="9" y1="12" x2="15" y2="12"/></svg>`,
  chevLeft: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="15 18 9 12 15 6"/></svg>`,
  chevRight: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="9 18 15 12 9 6"/></svg>`,
};

export class HudController {
  constructor(callbacks) {
    this.cb = callbacks;
    this.root = document.getElementById('hud-layer');

    this.input = {
      moveX: 0,
      moveY: 0,
      steer: 0,
      throttle: 0,
      brake: 0,
      sprint: false,
    };

    this.keys = {};
    this.alertTimer = 0;
    this.subtitleTimer = 0;
    this.isRidingUI = false;
    this.lookPointerId = null;
    this.lastLookX = 0;
    this.lastLookY = 0;
    this.joyPointerId = null;

    this._renderDOM();
    this._bindControls();
  }

  _renderDOM() {
    this.root.innerHTML = `
      <div class="horror-vignette" id="horror-vignette"></div>
      <div class="crosshair" id="crosshair"></div>

      <div class="hud-safe" id="hud-safe">
        <!-- Top-Left Minimap -->
        <div class="minimap-wrap">
          <canvas id="minimap-canvas" width="160" height="160"></canvas>
        </div>
        <div class="district-tag" id="district-tag">OLD TOWN</div>

        <!-- Top-Center Objective, Timer, Waypoint & Alerts -->
        <div class="top-center-hud">
          <div class="glass-pill objective-bar">
            <div class="obj-text-group">
              <div class="obj-title" id="obj-title">ENTER MARCO'S PIZZA SHOP</div>
              <div class="obj-sub" id="obj-sub">Pick up the hot pizza from the counter</div>
            </div>
            <div class="timer-badge" id="timer-badge">01:30</div>
          </div>
          <div class="waypoint-pill" id="waypoint-pill">
            <span id="waypoint-arrow">${ICONS.arrow}</span>
            <span id="waypoint-dist">0 m</span>
          </div>
          <div class="alert-banner" id="alert-banner"></div>
        </div>

        <!-- Top-Right Cash, Rating & Settings -->
        <div class="top-right-hud">
          <div class="glass-pill stats-pill">
            <span class="stat-cash" id="stat-cash">$25</span>
            <span class="stat-stars" id="stat-stars">${ICONS.star}<span>5.0</span></span>
          </div>
          <button class="icon-btn" id="btn-settings" aria-label="Settings">${ICONS.settings}</button>
        </div>

        <!-- Stamina Bar (auto-hides when full) -->
        <div class="stamina-wrap" id="stamina-wrap">
          <div class="stamina-fill" id="stamina-fill"></div>
        </div>

        <!-- Non-overlapping Subtitle Pill -->
        <div class="subtitle-pill" id="subtitle-pill">
          <span class="subtitle-speaker" id="sub-speaker"></span>
          <span id="sub-text"></span>
        </div>

        <!-- Bottom-Left Joystick (Walk 2D OR Scooter Steering-Only 1D) -->
        <div class="left-controls">
          <div class="joystick-base" id="joystick-base">
            <div class="steer-hints" id="steer-hints" style="display:none;">
              ${ICONS.chevLeft}${ICONS.chevRight}
            </div>
            <div class="joystick-knob" id="joystick-knob"></div>
          </div>
        </div>

        <!-- Bottom-Right Action Buttons (Pure SVG, >= 14px gap, zero overlaid text) -->
        <div class="right-controls">
          <!-- Upper row: contextual Interact (with pill ABOVE), Mount/Dismount, Horn, Pistol -->
          <div class="btn-row">
            <div class="interact-slot">
              <div class="interact-label hidden" id="interact-label">INTERACT</div>
              <button class="icon-btn hidden" id="btn-interact" aria-label="Interact">${ICONS.interact}</button>
            </div>
            <button class="icon-btn hidden" id="btn-mount" aria-label="Mount or Dismount Scooter">${ICONS.scooter}</button>
            <button class="icon-btn hidden" id="btn-horn" aria-label="Scooter Horn">${ICONS.horn}</button>
            <button class="icon-btn" id="btn-pistol" aria-label="Draw or Holster Pistol">${ICONS.pistol}</button>
          </div>

          <!-- Lower row: On-foot Sprint + Fire OR Scooter Separate Brake/Reverse + Accelerator -->
          <div class="btn-row" id="foot-row">
            <button class="icon-btn" id="btn-sprint" aria-label="Sprint">${ICONS.sprint}</button>
            <button class="icon-btn accent-fire hidden" id="btn-fire" aria-label="Fire Pistol">${ICONS.fire}</button>
          </div>

          <div class="btn-row hidden" id="scooter-row" style="display:none;">
            <button class="icon-btn accent-brake" id="btn-brake" aria-label="Brake or Reverse">${ICONS.brake}</button>
            <button class="icon-btn accent-gas" id="btn-gas" aria-label="Accelerate">${ICONS.gas}</button>
          </div>
        </div>
      </div>

      <!-- District Transition Cutscene Letterbox Overlay -->
      <div class="cutscene-overlay" id="cutscene-overlay">
        <div class="letterbox-top"></div>
        <div class="cutscene-banner">
          <div class="cutscene-title" id="cutscene-title">WELCOME TO NORTHVIEW CITY</div>
          <div class="cutscene-sub" id="cutscene-sub"></div>
        </div>
        <div class="letterbox-bot"></div>
        <button class="cutscene-skip" id="btn-cutscene-skip">SKIP</button>
      </div>

      <!-- Start Screen Modal -->
      <div class="modal-backdrop" id="modal-start">
        <div class="modal-card">
          <div class="modal-title">LAST DELIVERY</div>
          <div class="modal-sub">
            Deliver hot pizzas across Old Town and Northview City before the timer hits 0:00.
            Watch out for customers who refuse to pay—and never stay out in the streets once the clock runs dry.
          </div>
          <div class="modal-actions">
            <button class="btn-primary" id="btn-start-game">START SHIFT</button>
          </div>
        </div>
      </div>

      <!-- Settings / Pause Modal -->
      <div class="modal-backdrop hidden" id="modal-settings">
        <div class="modal-card">
          <div class="modal-title">SETTINGS</div>
          <div class="modal-sub">Landscape controls tuned for mobile touch and desktop keyboard.</div>

          <div class="setting-row">
            <span>Look Sensitivity (<strong id="val-sens">1.0x</strong>)</span>
            <input type="range" id="rng-sens" min="0.5" max="3.0" step="0.1" value="1.0" />
          </div>
          <div class="setting-row">
            <span>Master Volume</span>
            <input type="range" id="rng-master" min="0" max="1" step="0.05" value="0.85" />
          </div>
          <div class="setting-row">
            <span>SFX Volume</span>
            <input type="range" id="rng-sfx" min="0" max="1" step="0.05" value="0.85" />
          </div>
          <div class="setting-row">
            <span>Horror Audio</span>
            <input type="range" id="rng-horror" min="0" max="1" step="0.05" value="0.90" />
          </div>
          <div class="setting-row">
            <span>Graphics Quality</span>
            <button class="btn-secondary" id="btn-quality">HIGH</button>
          </div>

          <div class="modal-actions">
            <button class="btn-primary" id="btn-resume">RESUME</button>
            <button class="btn-secondary" id="btn-restart">RESTART SHIFT</button>
            <button class="btn-danger" id="btn-test-horror">TEST HORROR HUNT</button>
          </div>
        </div>
      </div>

      <!-- Game Over Modal -->
      <div class="modal-backdrop hidden" id="modal-gameover">
        <div class="modal-card">
          <div class="modal-title" style="color:#ff5b5b;">CAUGHT IN THE DARK</div>
          <div class="modal-sub" id="gameover-stats">
            The stalker claimed another late delivery. Stay fast and reach Marco's Pizza Shop Safe Zone when the sky turns dark.
          </div>
          <div class="modal-actions">
            <button class="btn-primary" id="btn-gameover-restart">RESTART SHIFT</button>
          </div>
        </div>
      </div>
    `;

    this.el = {
      vignette: document.getElementById('horror-vignette'),
      crosshair: document.getElementById('crosshair'),
      minimap: document.getElementById('minimap-canvas'),
      minimapCtx: document.getElementById('minimap-canvas').getContext('2d'),
      districtTag: document.getElementById('district-tag'),
      objTitle: document.getElementById('obj-title'),
      objSub: document.getElementById('obj-sub'),
      timerBadge: document.getElementById('timer-badge'),
      wpArrow: document.getElementById('waypoint-arrow'),
      wpDist: document.getElementById('waypoint-dist'),
      alertBanner: document.getElementById('alert-banner'),
      statCash: document.getElementById('stat-cash'),
      statStars: document.getElementById('stat-stars'),
      staminaWrap: document.getElementById('stamina-wrap'),
      staminaFill: document.getElementById('stamina-fill'),
      subtitlePill: document.getElementById('subtitle-pill'),
      subSpeaker: document.getElementById('sub-speaker'),
      subText: document.getElementById('sub-text'),
      joyBase: document.getElementById('joystick-base'),
      joyKnob: document.getElementById('joystick-knob'),
      steerHints: document.getElementById('steer-hints'),
      interactLabel: document.getElementById('interact-label'),
      btnInteract: document.getElementById('btn-interact'),
      btnMount: document.getElementById('btn-mount'),
      btnHorn: document.getElementById('btn-horn'),
      btnPistol: document.getElementById('btn-pistol'),
      btnSprint: document.getElementById('btn-sprint'),
      btnFire: document.getElementById('btn-fire'),
      footRow: document.getElementById('foot-row'),
      scooterRow: document.getElementById('scooter-row'),
      btnGas: document.getElementById('btn-gas'),
      btnBrake: document.getElementById('btn-brake'),
      btnSettings: document.getElementById('btn-settings'),
      cutsceneOverlay: document.getElementById('cutscene-overlay'),
      cutsceneTitle: document.getElementById('cutscene-title'),
      cutsceneSub: document.getElementById('cutscene-sub'),
      btnCutsceneSkip: document.getElementById('btn-cutscene-skip'),
      modalStart: document.getElementById('modal-start'),
      modalSettings: document.getElementById('modal-settings'),
      modalGameOver: document.getElementById('modal-gameover'),
      gameoverStats: document.getElementById('gameover-stats'),
      valSens: document.getElementById('val-sens'),
      rngSens: document.getElementById('rng-sens'),
      rngMaster: document.getElementById('rng-master'),
      rngSfx: document.getElementById('rng-sfx'),
      rngHorror: document.getElementById('rng-horror'),
      btnQuality: document.getElementById('btn-quality'),
    };
  }

  _bindControls() {
    // 1. Joystick (2D walk on foot / 1D steering-only on scooter)
    const updateJoy = (clientX, clientY) => {
      const rect = this.el.joyBase.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxX = this.isRidingUI ? rect.width * 0.36 : rect.width * 0.36;
      const maxY = this.isRidingUI ? 0 : rect.height * 0.36;

      let dx = clientX - cx;
      let dy = this.isRidingUI ? 0 : clientY - cy;

      if (this.isRidingUI) {
        dx = Math.max(-maxX, Math.min(maxX, dx));
        this.input.steer = dx / maxX;
        this.input.moveX = 0;
        this.input.moveY = 0;
      } else {
        const len = Math.hypot(dx, dy);
        if (len > maxX) {
          dx = (dx / len) * maxX;
          dy = (dy / len) * maxX;
        }
        this.input.moveX = dx / maxX;
        this.input.moveY = -dy / maxX; // Up is +forward
        this.input.steer = 0;
      }
      this.el.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    };

    const resetJoy = () => {
      this.joyPointerId = null;
      this.input.moveX = 0;
      this.input.moveY = 0;
      this.input.steer = 0;
      this.el.joyKnob.style.transform = 'translate(0px, 0px)';
    };

    this.el.joyBase.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.joyPointerId = e.pointerId;
      this.el.joyBase.setPointerCapture(e.pointerId);
      updateJoy(e.clientX, e.clientY);
    });
    this.el.joyBase.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      updateJoy(e.clientX, e.clientY);
    });
    this.el.joyBase.addEventListener('pointerup', (e) => {
      if (e.pointerId === this.joyPointerId) resetJoy();
    });
    this.el.joyBase.addEventListener('pointercancel', resetJoy);

    // 2. Swipe-to-Look on canvas (works simultaneously with left joystick & right pedals!)
    const canvas = document.getElementById('game-canvas');
    canvas.addEventListener('pointerdown', (e) => {
      if (this.lookPointerId !== null) return;
      this.lookPointerId = e.pointerId;
      this.lastLookX = e.clientX;
      this.lastLookY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookPointerId) return;
      const dx = e.clientX - this.lastLookX;
      const dy = e.clientY - this.lastLookY;
      this.lastLookX = e.clientX;
      this.lastLookY = e.clientY;
      this.cb.onLookDelta(dx, dy);
    });
    const endLook = (e) => {
      if (e.pointerId === this.lookPointerId) this.lookPointerId = null;
    };
    window.addEventListener('pointerup', endLook);
    window.addEventListener('pointercancel', endLook);

    // 3. Hold Buttons (Gas, Brake/Reverse, Sprint)
    const bindHold = (btn, onChange) => {
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        btn.classList.add('pressed');
        onChange(true);
      });
      const up = (e) => {
        e.stopPropagation();
        btn.classList.remove('pressed');
        onChange(false);
      };
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointerleave', up);
      btn.addEventListener('pointercancel', up);
    };

    bindHold(this.el.btnGas, (down) => { this.input.throttle = down ? 1 : 0; });
    bindHold(this.el.btnBrake, (down) => { this.input.brake = down ? 1 : 0; });
    bindHold(this.el.btnSprint, (down) => { this.input.sprint = down; });

    // 4. Tap Action Buttons
    const bindTap = (btn, fn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        fn();
      });
    };

    bindTap(this.el.btnInteract, () => this.cb.onInteract());
    bindTap(this.el.btnMount, () => this.cb.onMountToggle());
    bindTap(this.el.btnHorn, () => this.cb.onHorn());
    bindTap(this.el.btnPistol, () => this.cb.onPistolToggle());
    bindTap(this.el.btnFire, () => this.cb.onFire());
    bindTap(this.el.btnSettings, () => this.cb.onToggleSettings());
    bindTap(this.el.btnCutsceneSkip, () => this.cb.onSkipCutscene());

    // 5. Modals & Settings Sliders
    document.getElementById('btn-start-game').addEventListener('click', () => {
      this.el.modalStart.classList.add('hidden');
      this.cb.onStartGame();
    });
    document.getElementById('btn-resume').addEventListener('click', () => this.cb.onToggleSettings(false));
    document.getElementById('btn-restart').addEventListener('click', () => {
      this.el.modalSettings.classList.add('hidden');
      this.cb.onRestart();
    });
    document.getElementById('btn-gameover-restart').addEventListener('click', () => {
      this.el.modalGameOver.classList.add('hidden');
      this.cb.onRestart();
    });
    document.getElementById('btn-test-horror').addEventListener('click', () => {
      this.el.modalSettings.classList.add('hidden');
      this.cb.onToggleSettings(false);
      this.cb.onTriggerHorrorTest();
    });

    this.el.rngSens.addEventListener('input', () => {
      const v = parseFloat(this.el.rngSens.value);
      this.el.valSens.textContent = `${v.toFixed(1)}x`;
      this.cb.onSensitivityChange(v);
    });
    this.el.rngMaster.addEventListener('input', () => this.cb.onVolumeChange('master', parseFloat(this.el.rngMaster.value)));
    this.el.rngSfx.addEventListener('input', () => this.cb.onVolumeChange('sfx', parseFloat(this.el.rngSfx.value)));
    this.el.rngHorror.addEventListener('input', () => this.cb.onVolumeChange('horror', parseFloat(this.el.rngHorror.value)));

    let qualityHigh = true;
    this.el.btnQuality.addEventListener('click', () => {
      qualityHigh = !qualityHigh;
      this.el.btnQuality.textContent = qualityHigh ? 'HIGH' : 'BALANCED';
      this.cb.onQualityChange(qualityHigh ? 'high' : 'balanced');
    });

    // 6. Keyboard fallback for desktop testing
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'KeyE') this.cb.onInteract();
      if (e.code === 'KeyF') this.cb.onMountToggle();
      if (e.code === 'KeyG') this.cb.onPistolToggle();
      if (e.code === 'Space') this.cb.onFire();
      if (e.code === 'KeyH') this.cb.onHorn();
      if (e.code === 'Escape') this.cb.onToggleSettings();
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });
  }

  getCombinedInput() {
    const k = this.keys;
    let mx = this.input.moveX;
    let my = this.input.moveY;
    let steer = this.input.steer;
    let throttle = this.input.throttle;
    let brake = this.input.brake;
    let sprint = this.input.sprint || !!k['ShiftLeft'] || !!k['ShiftRight'];

    if (k['KeyA'] || k['ArrowLeft']) { mx = -1; steer = -1; }
    if (k['KeyD'] || k['ArrowRight']) { mx = 1; steer = 1; }
    if (k['KeyW'] || k['ArrowUp']) { my = 1; throttle = 1; }
    if (k['KeyS'] || k['ArrowDown']) { my = -1; brake = 1; }

    return { moveX: mx, moveY: my, steer, throttle, brake, sprint };
  }

  setRidingMode(riding, pistolEquipped) {
    if (this.isRidingUI !== riding) {
      this.isRidingUI = riding;
      this.el.joyBase.classList.toggle('steer-only', riding);
      this.el.steerHints.style.display = riding ? 'flex' : 'none';
      this.el.footRow.style.display = riding ? 'none' : 'flex';
      this.el.scooterRow.style.display = riding ? 'flex' : 'none';
      this.el.btnHorn.classList.toggle('hidden', !riding);
      this.el.btnPistol.classList.toggle('hidden', riding);
    }
    this.el.btnFire.classList.toggle('hidden', riding || !pistolEquipped);
  }

  setContextButtons({ interactText, showMount, crosshairState }) {
    if (interactText) {
      this.el.interactLabel.textContent = interactText;
      this.el.interactLabel.classList.remove('hidden');
      this.el.btnInteract.classList.remove('hidden');
    } else {
      this.el.interactLabel.classList.add('hidden');
      this.el.btnInteract.classList.add('hidden');
    }

    this.el.btnMount.classList.toggle('hidden', !showMount);
    this.el.crosshair.classList.toggle('active', crosshairState === 'interact');
    this.el.crosshair.classList.toggle('target', crosshairState === 'target');
  }

  showAlert(text, variant = 'warning', duration = 3.5) {
    this.el.alertBanner.textContent = text;
    this.el.alertBanner.className = `alert-banner visible ${variant}`;
    this.alertTimer = duration;
  }

  showSubtitle(speaker, text, duration = 3.8) {
    this.el.subSpeaker.textContent = `${speaker}:`;
    this.el.subText.textContent = text;
    this.el.subtitlePill.classList.add('visible');
    this.subtitleTimer = duration;
  }

  showCutscene(title, sub) {
    this.el.cutsceneTitle.textContent = title;
    this.el.cutsceneSub.textContent = sub;
    this.el.cutsceneOverlay.classList.add('active');
  }

  hideCutscene() {
    this.el.cutsceneOverlay.classList.remove('active');
  }

  setSettingsVisible(visible) {
    this.el.modalSettings.classList.toggle('hidden', !visible);
  }

  showGameOver(deliveries, cash) {
    this.el.gameoverStats.textContent =
      `Deliveries completed: ${deliveries} | Cash earned: $${cash}. Reach Marco's Pizza Shop Safe Zone when the sky turns dark!`;
    this.el.modalGameOver.classList.remove('hidden');
  }

  update(dt, state) {
    if (this.alertTimer > 0) {
      this.alertTimer -= dt;
      if (this.alertTimer <= 0) this.el.alertBanner.classList.remove('visible');
    }
    if (this.subtitleTimer > 0) {
      this.subtitleTimer -= dt;
      if (this.subtitleTimer <= 0) this.el.subtitlePill.classList.remove('visible');
    }

    // Objective & Timer
    this.el.objTitle.textContent = state.objTitle;
    this.el.objSub.textContent = state.objSub;
    const mins = Math.floor(state.timer / 60);
    const secs = Math.floor(state.timer % 60);
    this.el.timerBadge.textContent = state.horrorActive
      ? 'SAFE ZONE'
      : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    this.el.timerBadge.classList.toggle('urgent', state.horrorActive || state.timer <= 18);

    // Cash & Average Star Rating
    this.el.statCash.textContent = `$${state.cash}`;
    this.el.statStars.innerHTML = `${ICONS.star}<span>${state.avgRating.toFixed(1)}</span>`;

    // District tag
    this.el.districtTag.textContent = state.playerPos.z < 0 ? 'NORTHVIEW CITY' : 'OLD TOWN';

    // Waypoint arrow & distance in meters
    const dx = state.waypoint.x - state.playerPos.x;
    const dz = state.waypoint.z - state.playerPos.z;
    const dist = Math.round(Math.hypot(dx, dz));
    this.el.wpDist.textContent = `${dist} m`;
    const worldAngle = Math.atan2(dx, -dz); // 0 = North (-Z)
    const relAngle = worldAngle + state.cameraYaw;
    this.el.wpArrow.style.transform = `rotate(${(relAngle * 180) / Math.PI}deg)`;

    // Auto-hiding stamina bar (visible only when < 98% and on foot)
    const showStamina = !state.isRiding && state.stamina < 0.98;
    this.el.staminaWrap.classList.toggle('visible', showStamina);
    this.el.staminaFill.style.width = `${Math.round(state.stamina * 100)}%`;

    // Horror proximity red vignette
    if (state.horrorActive) {
      const prox = Math.max(0, Math.min(1, 1 - state.stalkerDist / 45));
      this.el.vignette.style.opacity = String(0.18 + prox * 0.72);
    } else {
      this.el.vignette.style.opacity = '0';
    }

    // Draw Circular Minimap
    this._drawMinimap(state);
  }

  _drawMinimap(state) {
    const ctx = this.el.minimapCtx;
    const w = 160;
    const h = 160;
    const cx = w / 2;
    const cy = h / 2;
    const scale = 0.56; // pixels per meter

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = state.horrorActive ? '#1a0c12' : '#161c24';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(state.cameraYaw); // Rotate map so "up" is player's forward look direction

    // Draw Roads
    ctx.strokeStyle = '#3c4552';
    ctx.lineWidth = 8;
    for (const rx of V_ROADS) {
      const mx = (rx - state.playerPos.x) * scale;
      ctx.beginPath();
      ctx.moveTo(mx, (-230 - state.playerPos.z) * scale);
      ctx.lineTo(mx, (230 - state.playerPos.z) * scale);
      ctx.stroke();
    }
    for (const rz of H_ROADS) {
      const mz = (rz - state.playerPos.z) * scale;
      ctx.beginPath();
      ctx.moveTo((-195 - state.playerPos.x) * scale, mz);
      ctx.lineTo((195 - state.playerPos.x) * scale, mz);
      ctx.stroke();
    }

    // Pizza Shop Safe Zone marker (green square)
    const psX = (state.pizzaShopPos.x - state.playerPos.x) * scale;
    const psZ = (state.pizzaShopPos.z - state.playerPos.z) * scale;
    ctx.fillStyle = '#43c987';
    ctx.fillRect(psX - 4, psZ - 4, 8, 8);

    // Police Station marker (blue dot)
    const polX = (state.policePos.x - state.playerPos.x) * scale;
    const polZ = (state.policePos.z - state.playerPos.z) * scale;
    ctx.fillStyle = '#4895ff';
    ctx.beginPath();
    ctx.arc(polX, polZ, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Active Waypoint marker (amber pulse)
    const wpX = (state.waypoint.x - state.playerPos.x) * scale;
    const wpZ = (state.waypoint.z - state.playerPos.z) * scale;
    ctx.fillStyle = state.horrorActive ? '#45e08a' : '#f5c851';
    ctx.beginPath();
    ctx.arc(wpX, wpZ, 5, 0, Math.PI * 2);
    ctx.fill();

    // Stalker radar blip during Horror Hunt
    if (state.horrorActive && state.stalkerPos) {
      const stX = (state.stalkerPos.x - state.playerPos.x) * scale;
      const stZ = (state.stalkerPos.z - state.playerPos.z) * scale;
      ctx.fillStyle = '#ff3648';
      ctx.beginPath();
      ctx.arc(stX, stZ, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Player forward directional arrow at center
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7);
    ctx.lineTo(cx + 5, cy + 5);
    ctx.lineTo(cx, cy + 2);
    ctx.lineTo(cx - 5, cy + 5);
    ctx.closePath();
    ctx.fill();
  }
}
