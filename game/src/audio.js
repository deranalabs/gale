// Small WebAudio blips: break, place, a caught seed, a lost heart, and the bell that marks a
// new wind. The context is only created after the player presses PLAY, so no browser blocks it.
export function createAudio() {
  let ctx = null;
  let master = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
      master = null;
    }
    return ctx;
  }

  function tone(freq, dur, { type = 'sine', gain = 0.5, slide = 0, delay = 0 } = {}) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp);
    amp.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  return {
    unlock() {
      ensure();
    },
    breakBlock() {
      tone(180, 0.14, { type: 'square', gain: 0.18, slide: -90 });
    },
    placeBlock() {
      tone(300, 0.1, { type: 'triangle', gain: 0.22 });
      tone(450, 0.08, { type: 'triangle', gain: 0.12, delay: 0.04 });
    },
    catchSeed(golden = false) {
      tone(golden ? 660 : 520, 0.12, { type: 'sine', gain: 0.25 });
      tone(golden ? 990 : 780, 0.16, { type: 'sine', gain: 0.16, delay: 0.06 });
    },
    loseHeart() {
      tone(220, 0.3, { type: 'sawtooth', gain: 0.2, slide: -120 });
    },
    eventBell() {
      tone(392, 0.5, { type: 'sine', gain: 0.3 });
      tone(587, 0.7, { type: 'sine', gain: 0.18, delay: 0.12 });
      tone(784, 0.9, { type: 'sine', gain: 0.08, delay: 0.24 });
    },
    glide() {
      tone(500, 0.4, { type: 'sine', gain: 0.14, slide: 260 });
    },
    denied() {
      tone(120, 0.12, { type: 'square', gain: 0.14 });
    },
  };
}
