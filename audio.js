/* Suika Game Cozy Tropical BGM + Danger Alert Music + Cute Fruit Pop SFX */

const SUIKA_MUSIC_KEY = 'suika_music_on_v1';
const SUIKA_SFX_KEY = 'suika_sfx_on_v1';

function midiHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

class SuikaAudio {
  constructor() {
    this.ctx = null;
    this.musicGain = null;
    this.musicFilter = null;
    this.sfxGain = null;
    this.noiseBuf = null;

    this.musicEnabled = localStorage.getItem(SUIKA_MUSIC_KEY) !== '0';
    this.sfxEnabled = localStorage.getItem(SUIKA_SFX_KEY) !== '0';
    this.unlocked = false;

    this.mood = 'none'; // 'none' | 'chill' | 'urgent'
    this.timerId = null;
    this.nextTime = 0;
    this.step = 0;
    this.isHidden = false;

    const unlock = () => this.unlock();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });

    document.addEventListener('visibilitychange', () => {
      this.isHidden = document.hidden;
      if (this.isHidden) {
        this.stopScheduler();
        if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
      } else {
        if (this.ctx && (this.musicEnabled || this.sfxEnabled)) this.ctx.resume().catch(() => {});
        if (this.musicEnabled && this.mood !== 'none') this.startScheduler();
      }
    });
  }

  ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();

      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 3000;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.34 : 0;
      this.musicFilter.connect(this.musicGain);
      this.musicGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? 1 : 0;
      this.sfxGain.connect(this.ctx.destination);

      const len = Math.floor(this.ctx.sampleRate * 0.1);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return this.ctx;
  }

  unlock() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended' && !this.isHidden) ctx.resume().catch(() => {});
    if (!this.unlocked) {
      try {
        const b = ctx.createBuffer(1, 1, 22050);
        const s = ctx.createBufferSource();
        s.buffer = b;
        s.connect(ctx.destination);
        s.start(0);
        this.unlocked = true;
      } catch (_) {}
    }
    if (this.musicEnabled && this.mood !== 'none' && !this.timerId && !this.isHidden) {
      this.startScheduler();
    }
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    try { localStorage.setItem(SUIKA_MUSIC_KEY, this.musicEnabled ? '1' : '0'); } catch (_) {}
    const ctx = this.ensureCtx();
    if (ctx && this.musicGain) {
      const now = ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(this.musicEnabled ? 0.34 : 0, now, 0.04);
    }
    if (this.musicEnabled) {
      this.unlock();
      if (this.mood !== 'none') this.startScheduler();
    } else {
      this.stopScheduler();
    }
    return this.musicEnabled;
  }

  toggleSfx() {
    this.sfxEnabled = !this.sfxEnabled;
    try { localStorage.setItem(SUIKA_SFX_KEY, this.sfxEnabled ? '1' : '0'); } catch (_) {}
    const ctx = this.ensureCtx();
    if (ctx && this.sfxGain) {
      this.sfxGain.gain.setValueAtTime(this.sfxEnabled ? 1 : 0, ctx.currentTime);
    }
    if (this.sfxEnabled) {
      this.unlock();
      this.drop();
    }
    return this.sfxEnabled;
  }

  setMood(newMood) {
    if (this.mood === newMood) return;
    this.mood = newMood;
    if (newMood === 'none') {
      this.stopScheduler();
      return;
    }
    this.step = 0;
    if (this.musicEnabled && !this.isHidden) {
      this.ensureCtx();
      this.stopScheduler();
      this.startScheduler();
    }
  }

  startScheduler() {
    if (this.timerId || !this.ctx || !this.musicEnabled || this.mood === 'none') return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this.nextTime = this.ctx.currentTime + 0.05;
    this.timerId = setInterval(() => this.tick(), 35);
  }

  stopScheduler() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  tick() {
    if (!this.ctx || !this.musicEnabled || this.mood === 'none' || this.isHidden) return;
    while (this.nextTime < this.ctx.currentTime + 0.14) {
      if (this.mood === 'chill') {
        this.scheduleChill(this.step, this.nextTime);
        this.nextTime += 60 / 104 / 2; // cheerful light 104 BPM eighth notes
        this.step = (this.step + 1) % 32;
      } else {
        this.scheduleUrgent(this.step, this.nextTime);
        this.nextTime += 60 / 150 / 4; // tense danger pulse
        this.step = (this.step + 1) % 32;
      }
    }
  }

  musicNote(freq, t, dur, { type = 'sine', vol = 0.1, attack = 0.012, slideTo = null } = {}) {
    if (!this.ctx || !this.musicFilter) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.musicFilter);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  shaker(t, dur = 0.03, vol = 0.04, hp = 6000) {
    if (!this.ctx || !this.noiseBuf || !this.musicFilter) return;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = hp;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(this.musicFilter);
    s.start(t);
    s.stop(t + dur + 0.01);
  }

  // Cheerful cozy marimba & ukulele lounge loop (Fmaj7 -> Dm7 -> Gm7 -> C9)
  scheduleChill(step, t) {
    const bar = Math.floor(step / 8);
    const beat = step % 8;
    const bars = [
      { bass: 53, chord: [65, 69, 72, 76], mel: [77, 0, 81, 79, 77, 0, 72, 76] },
      { bass: 50, chord: [62, 65, 69, 72], mel: [74, 0, 77, 76, 74, 0, 72, 69] },
      { bass: 43, chord: [58, 62, 65, 69], mel: [70, 0, 74, 72, 70, 0, 69, 67] },
      { bass: 48, chord: [60, 64, 67, 70], mel: [72, 0, 76, 79, 77, 0, 76, 74] }
    ];
    const b = bars[bar];

    if (beat === 0 || beat === 4) {
      this.musicNote(midiHz(b.bass), t, 0.52, { type: 'triangle', vol: 0.13, attack: 0.02 });
    }
    if (beat === 0) {
      for (const n of b.chord) {
        this.musicNote(midiHz(n), t, 1.85, { type: 'sine', vol: 0.045, attack: 0.14 });
      }
    }
    const mel = b.mel[beat];
    if (mel > 0) {
      // Marimba wooden plink
      this.musicNote(midiHz(mel), t, 0.24, { type: 'sine', vol: 0.11, attack: 0.006 });
      this.musicNote(midiHz(mel + 12), t, 0.09, { type: 'triangle', vol: 0.03, attack: 0.004 });
    }
    if (beat === 2 || beat === 6) {
      this.shaker(t, 0.035, 0.03, 6500);
    }
  }

  scheduleUrgent(step, t) {
    const sub = step % 16;
    if (sub % 4 === 0) {
      this.musicNote(140, t, 0.11, { type: 'sine', vol: 0.22, attack: 0.004, slideTo: 48 });
    }
    if (sub % 2 === 0) {
      const bassNote = step < 16 ? 41 : 43;
      this.musicNote(midiHz(bassNote + (sub % 4 === 2 ? 12 : 0)), t, 0.12, { type: 'sawtooth', vol: 0.11, attack: 0.005 });
      this.shaker(t, 0.028, sub % 4 === 2 ? 0.08 : 0.04, 6800);
    }
    const arp = [65, 68, 72, 77];
    this.musicNote(midiHz(arp[sub % 4] + (sub >= 8 ? 12 : 0)), t, 0.1, { type: 'triangle', vol: 0.095, attack: 0.005 });
  }

  /* SFX */
  sfx({ freq = 440, freqEnd = null, type = 'sine', dur = 0.12, vol = 0.1, delay = 0 }) {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) o.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g);
    g.connect(this.sfxGain);
    o.start(now);
    o.stop(now + dur + 0.02);
  }

  drop() {
    this.sfx({ freq: 420, freqEnd: 260, type: 'sine', dur: 0.08, vol: 0.09 });
  }

  bounce(intensity = 0.4) {
    const v = Math.min(0.06, 0.02 + intensity * 0.035);
    this.sfx({ freq: 180 + intensity * 80, freqEnd: 110, type: 'triangle', dur: 0.045, vol: v });
  }

  merge(tier) {
    const base = 310 + tier * 58;
    this.sfx({ freq: base, freqEnd: base * 1.45, type: 'sine', dur: 0.14, vol: 0.12 });
    this.sfx({ freq: base * 1.5, type: 'triangle', dur: 0.16, vol: 0.08, delay: 0.04 });
  }

  watermelonFanfare() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this.sfx({ freq: f, type: 'triangle', dur: 0.24, vol: 0.11, delay: i * 0.06 });
    });
  }

  gameOver() {
    [440, 392, 349.23, 293.66].forEach((f, i) => {
      this.sfx({ freq: f, type: 'triangle', dur: 0.22, vol: 0.09, delay: i * 0.11 });
    });
  }
}

window.SuikaAudio = SuikaAudio;
