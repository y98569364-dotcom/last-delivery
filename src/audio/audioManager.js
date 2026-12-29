// V2 Pre-Baked Offline Audio Engine (.mp3 buffers + lightweight synth cues)
// Includes strict Android background lifecycle suspend/resume protection.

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

    // Continuous pre-baked audio loops
    this.engineNode = null;
    this.engineGain = null;
    this.brakeScreechGain = null;
    this.ambienceNode = null;
    this.horrorDroneNode = null;
    this.horrorDroneGain = null;
    this.staticGain = null;

    this.heartbeatTimer = 0;
    this.growlTimer = 0;
    this.stalkerStepTimer = 0;
    this.stepToggle = 0;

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

    // Decode all pre-baked MP3 assets asynchronously in background
    this._loadAllMp3Buffers();
  }

  async _loadAllMp3Buffers() {
    const files = [
      'scooter_engine',
      'footstep_0',
      'footstep_1',
      'gunshot',
      'crash',
      'horn',
      'horror_drone',
      'horror_growl',
      'horror_screech',
      'heartbeat',
      'city_ambience',
    ];

    await Promise.all(
      files.map(async (name) => {
        try {
          const resp = await fetch(`./assets/audio/${name}.mp3`);
          if (!resp.ok) return;
          const ab = await resp.arrayBuffer();
          this.buffers[name] = await this.ctx.decodeAudioData(ab);
        } catch {
          // Graceful fallback to procedural synth if WebView blocks fetch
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
      const gain = this.ctx.createGain();
      gain.gain.value = 0.0001;
      src.connect(gain);
      gain.connect(this.sfxGain);
      src.start();
      this.engineNode = src;
      this.engineGain = gain;
    }

    if (this.buffers.city_ambience && !this.ambienceNode) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.city_ambience;
      src.loop = true;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.09;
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
    // Brake screech bandpass noise loop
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

    // Horror proximity static hum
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

  updateScooterAudio(riding, speedAbs, throttle, braking) {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.engineNode && this.engineGain) {
      if (!riding) {
        this.engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      } else {
        const rpmNorm = Math.min(1, speedAbs / 19 + throttle * 0.25);
        this.engineNode.playbackRate.setTargetAtTime(0.75 + rpmNorm * 1.45, now, 0.06);
        this.engineGain.gain.setTargetAtTime(0.16 + throttle * 0.14, now, 0.06);
      }
    }
    if (this.brakeScreechGain) {
      const screech = riding && braking && speedAbs > 6.0 ? Math.min(0.16, (speedAbs - 5.5) * 0.015) : 0.0001;
      this.brakeScreechGain.gain.setTargetAtTime(screech, now, 0.05);
    }
  }

  playFootstep(sprinting = false) {
    if (!this.unlocked) return;
    this.stepToggle = 1 - this.stepToggle;
    const name = this.stepToggle === 0 ? 'footstep_0' : 'footstep_1';
    const rate = (sprinting ? 1.12 : 0.96) + (Math.random() - 0.5) * 0.1;
    this._playBuffer(name, sprinting ? 0.34 : 0.20, rate, 'sfx');
  }

  playHorn() {
    this._playBuffer('horn', 0.42, 1.0, 'sfx');
  }

  playGunshot() {
    this._playBuffer('gunshot', 0.65, 0.96 + Math.random() * 0.08, 'sfx');
  }

  playCrash(impactSpeed) {
    const vol = Math.min(0.65, Math.max(0.16, impactSpeed / 16));
    this._playBuffer('crash', vol, 0.92 + Math.random() * 0.16, 'sfx');
  }

  playDoorToggle(opening) {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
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

  playHorrorScreech(isJumpscare = false) {
    this._playBuffer('horror_screech', isJumpscare ? 0.78 : 0.42, isJumpscare ? 1.05 : 0.9, 'horror');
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
      this.horrorDroneGain.gain.setTargetAtTime(0.18 + proximity * 0.36, now, 0.12);
    }
    if (this.staticGain) {
      this.staticGain.gain.setTargetAtTime(proximity > 0.35 ? (proximity - 0.35) * 0.16 : 0.0001, now, 0.1);
    }

    // Rising visceral heartbeat
    const beatInterval = Math.max(0.34, 1.05 - proximity * 0.7);
    this.heartbeatTimer -= dt;
    if (this.heartbeatTimer <= 0 && proximity > 0.12) {
      this.heartbeatTimer = beatInterval;
      this._playBuffer('heartbeat', 0.18 + proximity * 0.48, 1.0 + proximity * 0.15, 'horror');
    }

    // Guttural growl + whisper bursts
    this.growlTimer -= dt;
    if (this.growlTimer <= 0) {
      this.growlTimer = 2.8 + Math.random() * 2.8 - proximity * 1.1;
      this._playBuffer('horror_growl', 0.20 + proximity * 0.48, 0.88 + Math.random() * 0.24, 'horror');
    }

    // Heavy stalking footsteps
    this.stalkerStepTimer -= dt;
    if (this.stalkerStepTimer <= 0 && proximity > 0.25) {
      this.stalkerStepTimer = Math.max(0.28, 0.56 - proximity * 0.22);
      this._playBuffer('footstep_0', proximity * 0.36, 0.48, 'horror');
    }
  }
}
