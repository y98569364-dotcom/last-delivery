// V3 Studio-Grade Pre-Baked High-Bitrate (192-256kbps Stereo) Audio Engine
// Preserves strict Android WebView background lifecycle suspend/resume protection.

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.horrorGain = null;
    this.buffers = {};
    this.noiseBuffer = null;

    this.volumes = {
      master: 0.85,
      sfx: 0.85,
      horror: 0.90,
    };

    this.isPausedByApp = false;
    this.isMuted = false;
    this.unlocked = false;

    // Continuous pre-baked audio loops + dynamic engine filter
    this.engineNode = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.brakeScreechGain = null;
    this.ambienceNode = null;
    this.horrorDroneNode = null;
    this.horrorDroneGain = null;
    this.staticGain = null;

    this.heartbeatTimer = 0;
    this.growlTimer = 0;
    this.stalkerStepTimer = 0;
    this.stepIdx = 0;
    this.whooshCooldown = 0;
    this.carHornCooldown = 0;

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
    this._setupAuxLoops();
    this._applyVolumes();
    this.unlocked = true;

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    // Decode all 19 studio-grade pre-baked MP3 assets asynchronously
    this._loadAllMp3Buffers();
  }

  async _loadAllMp3Buffers() {
    const files = [
      'scooter_engine',
      'city_ambience',
      'traffic_whoosh',
      'footstep_0',
      'footstep_1',
      'footstep_2',
      'scooter_mount',
      'pizza_handle',
      'door_bell',
      'horn_scooter',
      'horn_car',
      'cash_pickup',
      'crash',
      'gunshot',
      'horror_drone',
      'horror_growl',
      'horror_screech',
      'heartbeat',
    ];

    await Promise.all(
      files.map(async (name) => {
        try {
          const resp = await fetch(`./assets/audio/${name}.mp3`);
          if (!resp.ok) return;
          const ab = await resp.arrayBuffer();
          this.buffers[name] = await this.ctx.decodeAudioData(ab);
        } catch {
          // Graceful fallback if WebView blocks fetch
        }
      })
    );

    this._startPrebakedLoops();
  }

  _startPrebakedLoops() {
    if (!this.ctx) return;

    if (this.buffers.scooter_engine && !this.engineNode) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.scooter_engine;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      filter.Q.value = 1.4;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.0001;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      src.start();
      this.engineNode = src;
      this.engineFilter = filter;
      this.engineGain = gain;
    }

    if (this.buffers.city_ambience && !this.ambienceNode) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.city_ambience;
      src.loop = true;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.14;
      src.connect(gain);
      gain.connect(this.sfxGain);
      src.start();
      this.ambienceNode = src;
    }

    if (this.buffers.horror_drone && !this.horrorDroneNode) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.horror_drone;
      src.loop = true;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.0001;
      src.connect(gain);
      gain.connect(this.horrorGain);
      src.start();
      this.horrorDroneNode = src;
      this.horrorDroneGain = gain;
    }
  }

  _createNoiseBuffer() {
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, sr, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < sr; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
  }

  _setupAuxLoops() {
    const scSrc = this.ctx.createBufferSource();
    scSrc.buffer = this.noiseBuffer;
    scSrc.loop = true;
    const scBP = this.ctx.createBiquadFilter();
    scBP.type = 'bandpass';
    scBP.frequency.value = 1850;
    scBP.Q.value = 7.0;
    this.brakeScreechGain = this.ctx.createGain();
    this.brakeScreechGain.gain.value = 0.0001;
    scSrc.connect(scBP);
    scBP.connect(this.brakeScreechGain);
    this.brakeScreechGain.connect(this.sfxGain);
    scSrc.start();

    const stSrc = this.ctx.createBufferSource();
    stSrc.buffer = this.noiseBuffer;
    stSrc.loop = true;
    const stBP = this.ctx.createBiquadFilter();
    stBP.type = 'bandpass';
    stBP.frequency.value = 3200;
    stBP.Q.value = 1.6;
    this.staticGain = this.ctx.createGain();
    this.staticGain.gain.value = 0.0001;
    stSrc.connect(stBP);
    stBP.connect(this.staticGain);
    this.staticGain.connect(this.horrorGain);
    stSrc.start();
  }

  _playBuffer(name, volume = 0.5, rate = 1.0, bus = 'sfx') {
    if (!this.unlocked || !this.ctx || !this.buffers[name]) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers[name];
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(g);
    g.connect(bus === 'horror' ? this.horrorGain : this.sfxGain);
    src.start();
    return true;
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

  updateScooterAudio(riding, speedAbs, throttle, braking, dt = 0.016) {
    if (this.whooshCooldown > 0) this.whooshCooldown -= dt;
    if (this.carHornCooldown > 0) this.carHornCooldown -= dt;
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.engineNode && this.engineGain && this.engineFilter) {
      if (!riding) {
        this.engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      } else {
        const rpmNorm = Math.min(1, speedAbs / 18.9 + throttle * 0.28);
        // Realistic idle thump -> crisp throttle rev -> deceleration burble
        const targetRate = 0.68 + rpmNorm * 1.55;
        const targetCutoff = 320 + rpmNorm * 1650 + throttle * 520;
        this.engineNode.playbackRate.setTargetAtTime(targetRate, now, 0.055);
        this.engineFilter.frequency.setTargetAtTime(targetCutoff, now, 0.06);
        this.engineGain.gain.setTargetAtTime(0.18 + throttle * 0.16 + rpmNorm * 0.06, now, 0.05);
      }
    }
    if (this.brakeScreechGain) {
      const screech = riding && braking && speedAbs > 6.0 ? Math.min(0.15, (speedAbs - 5.5) * 0.014) : 0.0001;
      this.brakeScreechGain.gain.setTargetAtTime(screech, now, 0.05);
    }
  }

  playFootstep(sprinting = false) {
    if (!this.unlocked) return;
    this.stepIdx = (this.stepIdx + 1) % 3;
    const name = `footstep_${this.stepIdx}`;
    const rate = (sprinting ? 1.12 : 0.96) + (Math.random() - 0.5) * 0.08;
    this._playBuffer(name, sprinting ? 0.36 : 0.22, rate, 'sfx');
  }

  playScooterMount() {
    this._playBuffer('scooter_mount', 0.44, 0.96 + Math.random() * 0.08, 'sfx');
  }

  playHorn() {
    this._playBuffer('horn_scooter', 0.46, 1.0, 'sfx');
  }

  playCarHorn(distance = 12) {
    if (this.carHornCooldown > 0) return;
    this.carHornCooldown = 2.4;
    const att = Math.max(0.08, Math.min(0.48, 1.0 - distance / 46));
    this._playBuffer('horn_car', att, 0.94 + Math.random() * 0.14, 'sfx');
  }

  playTrafficWhoosh(distance = 6, relSpeed = 12) {
    if (this.whooshCooldown > 0) return;
    this.whooshCooldown = 1.35;
    const att = Math.max(0.06, Math.min(0.38, (1.0 - distance / 18) * (relSpeed / 14)));
    this._playBuffer('traffic_whoosh', att, 0.88 + Math.min(0.35, relSpeed * 0.015), 'sfx');
  }

  playGunshot() {
    this._playBuffer('gunshot', 0.72, 0.97 + Math.random() * 0.06, 'sfx');
  }

  playCrash(impactSpeed) {
    const vol = Math.min(0.70, Math.max(0.18, impactSpeed / 15));
    this._playBuffer('crash', vol, 0.92 + Math.random() * 0.15, 'sfx');
  }

  playDoorToggle() {
    if (this._playBuffer('door_bell', 0.42, 0.98 + Math.random() * 0.04, 'sfx')) return;
  }

  playPickup(type = 'pizza') {
    if (type === 'cash') {
      if (this._playBuffer('cash_pickup', 0.50, 1.0, 'sfx')) return;
    } else {
      if (this._playBuffer('pizza_handle', 0.48, 0.96 + Math.random() * 0.08, 'sfx')) return;
    }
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
      g.gain.linearRampToValueAtTime(0.06, t + 0.015);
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

  playHorrorScreech(isJumpscare = false) {
    this._playBuffer('horror_screech', isJumpscare ? 0.80 : 0.44, isJumpscare ? 1.04 : 0.9, 'horror');
  }

  updateHorrorAudio(dt, active, distance) {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (!active) {
      if (this.horrorDroneGain) this.horrorDroneGain.gain.setTargetAtTime(0.0001, now, 0.25);
      if (this.staticGain) this.staticGain.gain.setTargetAtTime(0.0001, now, 0.25);
      return;
    }

    const proximity = Math.max(0, Math.min(1, 1 - distance / 68));
    if (this.horrorDroneGain) {
      this.horrorDroneGain.gain.setTargetAtTime(0.20 + proximity * 0.38, now, 0.12);
    }
    if (this.staticGain) {
      this.staticGain.gain.setTargetAtTime(proximity > 0.35 ? (proximity - 0.35) * 0.15 : 0.0001, now, 0.1);
    }

    const beatInterval = Math.max(0.34, 1.05 - proximity * 0.7);
    this.heartbeatTimer -= dt;
    if (this.heartbeatTimer <= 0 && proximity > 0.12) {
      this.heartbeatTimer = beatInterval;
      this._playBuffer('heartbeat', 0.20 + proximity * 0.50, 1.0 + proximity * 0.15, 'horror');
    }

    this.growlTimer -= dt;
    if (this.growlTimer <= 0) {
      this.growlTimer = 2.8 + Math.random() * 2.8 - proximity * 1.1;
      this._playBuffer('horror_growl', 0.22 + proximity * 0.48, 0.88 + Math.random() * 0.24, 'horror');
    }

    this.stalkerStepTimer -= dt;
    if (this.stalkerStepTimer <= 0 && proximity > 0.25) {
      this.stalkerStepTimer = Math.max(0.28, 0.56 - proximity * 0.22);
      this._playBuffer('footstep_0', proximity * 0.38, 0.46, 'horror');
    }
  }
}
