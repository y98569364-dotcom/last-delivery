// 100% Procedural Offline Web Audio Engine with Android Background Lifecycle Fix

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.horrorGain = null;
    this.noiseBuffer = null;

    this.volumes = {
      master: 0.85,
      sfx: 0.85,
      horror: 0.90,
    };

    this.isPausedByApp = false;
    this.isMuted = false;
    this.unlocked = false;

    // Persistent loops
    this.engine = null;
    this.brakeScreech = null;
    this.ambience = null;
    this.horrorDrone = null;
    this.heartbeatTimer = 0;
    this.growlTimer = 0;
    this.stalkerStepTimer = 0;

    this._bindLifecycleEvents();
  }

  _bindLifecycleEvents() {
    const suspendAudio = () => {
      this.isPausedByApp = true;
      if (this.ctx && this.ctx.state === 'running') {
        if (this.masterGain) {
          this.masterGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
        }
        this.ctx.suspend().catch(() => {});
      }
    };

    const resumeAudio = () => {
      if (document.visibilityState === 'hidden') return;
      this.isPausedByApp = false;
      if (this.ctx && this.unlocked && !this.isMuted) {
        this.ctx.resume().then(() => {
          this._applyVolumes();
        }).catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') suspendAudio();
      else resumeAudio();
    });
    window.addEventListener('pagehide', suspendAudio);
    window.addEventListener('blur', suspendAudio);
    window.addEventListener('pageshow', resumeAudio);
    window.addEventListener('focus', resumeAudio);
  }

  unlock() {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended' && !this.isPausedByApp) {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.horrorGain = this.ctx.createGain();

    this.sfxGain.connect(this.masterGain);
    this.horrorGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this._createNoiseBuffer();
    this._setupContinuousLoops();
    this._applyVolumes();
    this.unlocked = true;

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setVolume(channel, value) {
    this.volumes[channel] = Math.max(0, Math.min(1, value));
    this._applyVolumes();
  }

  _applyVolumes() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const masterVal = this.isMuted || this.isPausedByApp ? 0.0001 : Math.max(0.0001, this.volumes.master);
    this.masterGain.gain.setTargetAtTime(masterVal, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(Math.max(0.0001, this.volumes.sfx), now, 0.03);
    this.horrorGain.gain.setTargetAtTime(Math.max(0.0001, this.volumes.horror), now, 0.03);
  }

  _createNoiseBuffer() {
    const sampleRate = this.ctx.sampleRate;
    const len = sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  _setupContinuousLoops() {
    // 1. Scooter engine loop (dual oscillator + lowpass filter)
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.value = 44;
    osc2.frequency.value = 88;

    const engFilter = this.ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 210;

    const engGain = this.ctx.createGain();
    engGain.gain.value = 0.0001;

    osc1.connect(engFilter);
    osc2.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(this.sfxGain);
    osc1.start();
    osc2.start();
    this.engine = { osc1, osc2, filter: engFilter, gain: engGain };

    // 2. Brake tire screech loop
    const screechSrc = this.ctx.createBufferSource();
    screechSrc.buffer = this.noiseBuffer;
    screechSrc.loop = true;
    const screechBP = this.ctx.createBiquadFilter();
    screechBP.type = 'bandpass';
    screechBP.frequency.value = 1850;
    screechBP.Q.value = 7.0;
    const screechGain = this.ctx.createGain();
    screechGain.gain.value = 0.0001;
    screechSrc.connect(screechBP);
    screechBP.connect(screechGain);
    screechGain.connect(this.sfxGain);
    screechSrc.start();
    this.brakeScreech = { gain: screechGain, filter: screechBP };

    // 3. Subtle city traffic ambience
    const ambSrc = this.ctx.createBufferSource();
    ambSrc.buffer = this.noiseBuffer;
    ambSrc.loop = true;
    const ambLP = this.ctx.createBiquadFilter();
    ambLP.type = 'lowpass';
    ambLP.frequency.value = 260;
    const ambGain = this.ctx.createGain();
    ambGain.gain.value = 0.045;
    ambSrc.connect(ambLP);
    ambLP.connect(ambGain);
    ambGain.connect(this.sfxGain);
    ambSrc.start();
    this.ambience = { gain: ambGain };

    // 4. Horror dread sub-bass drone + static hum
    const droneOsc = this.ctx.createOscillator();
    droneOsc.type = 'sawtooth';
    droneOsc.frequency.value = 38;
    const droneLP = this.ctx.createBiquadFilter();
    droneLP.type = 'lowpass';
    droneLP.frequency.value = 115;
    const droneGain = this.ctx.createGain();
    droneGain.gain.value = 0.0001;
    droneOsc.connect(droneLP);
    droneLP.connect(droneGain);
    droneGain.connect(this.horrorGain);
    droneOsc.start();

    const staticSrc = this.ctx.createBufferSource();
    staticSrc.buffer = this.noiseBuffer;
    staticSrc.loop = true;
    const staticBP = this.ctx.createBiquadFilter();
    staticBP.type = 'bandpass';
    staticBP.frequency.value = 3200;
    staticBP.Q.value = 1.6;
    const staticGain = this.ctx.createGain();
    staticGain.gain.value = 0.0001;
    staticSrc.connect(staticBP);
    staticBP.connect(staticGain);
    staticGain.connect(this.horrorGain);
    staticSrc.start();

    this.horrorDrone = { droneGain, droneOsc, staticGain };
  }

  updateScooterAudio(riding, speedAbs, throttle, braking) {
    if (!this.unlocked || !this.engine) return;
    const now = this.ctx.currentTime;
    if (!riding) {
      this.engine.gain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.brakeScreech.gain.gain.setTargetAtTime(0.0001, now, 0.05);
      return;
    }
    const rpmNorm = Math.min(1, speedAbs / 19 + throttle * 0.24);
    const f1 = 42 + rpmNorm * 92;
    this.engine.osc1.frequency.setTargetAtTime(f1, now, 0.06);
    this.engine.osc2.frequency.setTargetAtTime(f1 * 2.02, now, 0.06);
    this.engine.filter.frequency.setTargetAtTime(180 + rpmNorm * 580, now, 0.06);
    this.engine.gain.gain.setTargetAtTime(0.085 + throttle * 0.075, now, 0.06);

    const screech = braking && speedAbs > 6.0 ? Math.min(0.16, (speedAbs - 5.5) * 0.015) : 0.0001;
    this.brakeScreech.gain.gain.setTargetAtTime(screech, now, 0.05);
  }

  // Realistic asphalt/concrete shoe footstep (filtered noise burst + subtle heel thump)
  playFootstep(sprinting = false) {
    if (!this.unlocked || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = (sprinting ? 920 : 740) + (Math.random() - 0.5) * 180;
    bp.Q.value = 1.4;

    const g = this.ctx.createGain();
    const peak = sprinting ? 0.16 : 0.095;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.085);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now, Math.random() * 0.8, 0.10);

    // Subtle soft sole heel thump
    const heel = this.ctx.createOscillator();
    heel.type = 'sine';
    heel.frequency.setValueAtTime(sprinting ? 105 : 88, now);
    heel.frequency.exponentialRampToValueAtTime(42, now + 0.06);
    const hg = this.ctx.createGain();
    hg.gain.setValueAtTime(sprinting ? 0.07 : 0.04, now);
    hg.gain.exponentialRampToValueAtTime(0.0008, now + 0.065);
    heel.connect(hg);
    hg.connect(this.sfxGain);
    heel.start(now);
    heel.stop(now + 0.07);
  }

  playHorn() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (const freq of [382, 478]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.02);
      g.gain.setValueAtTime(0.11, now + 0.24);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.31);
    }
  }

  playDoorToggle(opening) {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Latch click + subtle glass door hinge creak
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(opening ? 260 : 340, now);
    osc.frequency.exponentialRampToValueAtTime(opening ? 410 : 180, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playPickup(type = 'pizza') {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = type === 'cash' ? [523, 659, 784] : [330, 440];
    notes.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const g = this.ctx.createGain();
      const t = now + idx * 0.065;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  playCrash(impactSpeed) {
    if (!this.unlocked || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const intensity = Math.min(1, Math.max(0.2, impactSpeed / 14));

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 650 + intensity * 900;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    src.start(now, 0, 0.28);

    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(125, now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.18);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.28 * intensity, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    thud.connect(tg);
    tg.connect(this.sfxGain);
    thud.start(now);
    thud.stop(now + 0.21);
  }

  playGunshot() {
    if (!this.unlocked || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    // Sharp crack
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 520;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.sfxGain);
    src.start(now, 0, 0.25);

    // Low punch
    const punch = this.ctx.createOscillator();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(190, now);
    punch.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(0.38, now);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    punch.connect(pg);
    pg.connect(this.sfxGain);
    punch.start(now);
    punch.stop(now + 0.17);

    // Urban slapback echo
    const echo = this.ctx.createBufferSource();
    echo.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    const eg = this.ctx.createGain();
    eg.gain.setValueAtTime(0.11, now + 0.16);
    eg.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    echo.connect(lp);
    lp.connect(eg);
    eg.connect(this.sfxGain);
    echo.start(now + 0.16, 0.2, 0.38);
  }

  playDialogueCue(mood = 'neutral') {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const base = mood === 'angry' ? 165 : mood === 'happy' ? 280 : mood === 'panic' ? 350 : 220;
    for (let i = 0; i < 2; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      const t = now + i * 0.085;
      osc.frequency.setValueAtTime(base + i * (mood === 'angry' ? -22 : 34), t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.065, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.08);
    }
  }

  playCutsceneSting() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (const freq of [110, 164.8, 220]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(650, now);
      lp.frequency.exponentialRampToValueAtTime(180, now + 1.4);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.06, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 1.55);
    }
  }

  // Proximity 3D Horror Audio Suite
  updateHorrorAudio(dt, active, distance) {
    if (!this.unlocked || !this.horrorDrone) return;
    const now = this.ctx.currentTime;
    if (!active) {
      this.horrorDrone.droneGain.gain.setTargetAtTime(0.0001, now, 0.25);
      this.horrorDrone.staticGain.gain.setTargetAtTime(0.0001, now, 0.25);
      return;
    }

    const proximity = Math.max(0, Math.min(1, 1 - distance / 68));
    this.horrorDrone.droneGain.gain.setTargetAtTime(0.09 + proximity * 0.22, now, 0.12);
    this.horrorDrone.droneOsc.frequency.setTargetAtTime(36 + proximity * 14, now, 0.2);
    this.horrorDrone.staticGain.gain.setTargetAtTime(proximity > 0.35 ? (proximity - 0.35) * 0.16 : 0.0001, now, 0.1);

    // Rising low-frequency heartbeat
    const beatInterval = Math.max(0.32, 1.05 - proximity * 0.72);
    this.heartbeatTimer -= dt;
    if (this.heartbeatTimer <= 0 && proximity > 0.12) {
      this.heartbeatTimer = beatInterval;
      this._playHeartbeat(0.08 + proximity * 0.28);
    }

    // Periodic guttural growls & whisper layers
    this.growlTimer -= dt;
    if (this.growlTimer <= 0) {
      this.growlTimer = 2.6 + Math.random() * 2.8 - proximity * 1.1;
      this._playStalkerGrowl(0.08 + proximity * 0.32);
    }

    // Heavy stalking footsteps when close
    this.stalkerStepTimer -= dt;
    if (this.stalkerStepTimer <= 0 && proximity > 0.25) {
      this.stalkerStepTimer = Math.max(0.28, 0.58 - proximity * 0.22);
      this._playStalkerStep(proximity * 0.26);
    }
  }

  _playHeartbeat(vol) {
    const now = this.ctx.currentTime;
    for (const offset of [0, 0.14]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(62, now + offset);
      osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.11);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol * (offset === 0 ? 1 : 0.65), now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.13);
      osc.connect(g);
      g.connect(this.horrorGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.14);
    }
  }

  _playStalkerGrowl(vol) {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(76 + Math.random() * 26, now);
    osc.frequency.linearRampToValueAtTime(48, now + 0.75);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 340;
    bp.Q.value = 3.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    osc.connect(bp);
    bp.connect(g);
    g.connect(this.horrorGain);
    osc.start(now);
    osc.stop(now + 0.88);
  }

  _playStalkerStep(vol) {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(84, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.horrorGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playHorrorScreech(isJumpscare = false) {
    if (!this.unlocked || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const dur = isJumpscare ? 1.15 : 0.55;

    for (const freq of isJumpscare ? [620, 890, 1310] : [540, 770]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.55, now + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(isJumpscare ? 0.24 : 0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      g.connect(this.horrorGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 1800;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(isJumpscare ? 0.35 : 0.16, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(hp);
    hp.connect(ng);
    ng.connect(this.horrorGain);
    src.start(now, 0, dur + 0.02);
  }
}
