// Custom Synth voices (design "Custom voices"). Builders never call start() on a source.
import type { BuiltVoice, Synth, VoiceBuilder, VoiceParams } from "@earworm/browser";

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

/** One second of seeded white noise, cached per context. */
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const hit = noiseCache.get(ctx);
  if (hit) return hit;
  const buf = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate)), ctx.sampleRate);
  const d = buf.getChannelData(0);
  let seed = 0x2545f491;
  for (let i = 0; i < d.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    d[i] = seed / 0x80000000 - 1;
  }
  noiseCache.set(ctx, buf);
  return buf;
}

const noise = (ctx: BaseAudioContext): AudioBufferSourceNode => {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuffer(ctx);
  s.loop = true;
  return s;
};

const biquad = (ctx: BaseAudioContext, type: BiquadFilterType, f: number, q = 1): BiquadFilterNode => {
  const n = ctx.createBiquadFilter();
  n.type = type;
  n.frequency.value = f;
  n.Q.value = q;
  return n;
};

const osc = (ctx: BaseAudioContext, type: OscillatorType, f: number): OscillatorNode => {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = f;
  return o;
};

/** Gain with an instant-ish attack to `peak`, linear decay to 0 after `attackSec + decaySec`. */
function env(ctx: BaseAudioContext, at: number, peak: number, attackSec: number, decaySec: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + attackSec);
  g.gain.linearRampToValueAtTime(0, at + attackSec + decaySec);
  return g;
}

function assemble(p: VoiceParams, durationMs: number, sources: AudioScheduledSourceNode[]): BuiltVoice {
  return {
    durationMs,
    sources,
    start() {
      const stop = p.startSec + durationMs / 1000;
      for (const s of sources) {
        s.start(p.startSec);
        s.stop(stop);
      }
    },
  };
}

const panner = (ctx: BaseAudioContext, pan: number, output: AudioNode): StereoPannerNode => {
  const n = ctx.createStereoPanner();
  n.pan.value = pan;
  n.connect(output);
  return n;
};

/** The built-in `click` recipe, panned. */
const tick =
  (pan: number): VoiceBuilder =>
  (ctx, p, output) => {
    const ms = 20;
    const n = noise(ctx);
    const e = env(ctx, p.startSec, p.gain, 0.0005, ms / 1000 - 0.0005);
    n.connect(biquad(ctx, "highpass", 2500)).connect(e).connect(panner(ctx, pan, output));
    return assemble(p, ms, [n]);
  };

/** Two sawtooths detuned +-7 cents, 18 Hz amplitude modulation, band-passed. */
const hive: VoiceBuilder = (ctx, p, output) => {
  const sec = p.durationMs / 1000;
  const f = p.frequency;
  const a = osc(ctx, "sawtooth", f);
  a.detune.value = 7;
  const b = osc(ctx, "sawtooth", f);
  b.detune.value = -7;
  const bp = biquad(ctx, "bandpass", f * 2, 0.8);
  const edge = Math.min(0.02, sec / 4);
  const body = ctx.createGain();
  body.gain.setValueAtTime(0, p.startSec);
  body.gain.linearRampToValueAtTime(p.gain * 0.5, p.startSec + edge);
  body.gain.setValueAtTime(p.gain * 0.5, p.startSec + sec - edge);
  body.gain.linearRampToValueAtTime(0, p.startSec + sec);
  // AM: lfo (+-0.5) added to a 0.5 base on the amplitude gain.
  const am = ctx.createGain();
  am.gain.value = 0.5;
  const lfo = osc(ctx, "sine", 18);
  const depth = ctx.createGain();
  depth.gain.value = 0.5;
  lfo.connect(depth).connect(am.gain);
  a.connect(bp);
  b.connect(bp);
  bp.connect(am).connect(body).connect(output);
  return assemble(p, p.durationMs, [a, b, lfo]);
};

/** The `knock` recipe plus a 2.4 kHz ping. */
const keyknock: VoiceBuilder = (ctx, p, output) => {
  const ms = 120;
  const sec = ms / 1000;
  const body = osc(ctx, "sine", 180);
  body.frequency.setValueAtTime(180, p.startSec);
  body.frequency.exponentialRampToValueAtTime(70, p.startSec + sec);
  body.connect(env(ctx, p.startSec, p.gain * 0.7, 0.002, sec - 0.002)).connect(output);
  const n = noise(ctx);
  n.connect(biquad(ctx, "lowpass", 900)).connect(env(ctx, p.startSec, p.gain * 0.4, 0.001, 0.03)).connect(output);
  const ping = osc(ctx, "sine", 2400);
  ping.connect(env(ctx, p.startSec, p.gain * 0.2, 0.001, 0.06)).connect(output);
  return assemble(p, ms, [body, n, ping]);
};

/** Band-passed noise, 300 ms, panned. */
const creak =
  (pan: number): VoiceBuilder =>
  (ctx, p, output) => {
    const ms = 300;
    const n = noise(ctx);
    const e = env(ctx, p.startSec, p.gain, 0.08, ms / 1000 - 0.08);
    n.connect(biquad(ctx, "bandpass", 420, 6)).connect(e).connect(panner(ctx, pan, output));
    return assemble(p, ms, [n]);
  };

export function registerGameVoices(synth: Synth): void {
  synth.registerVoice("tick-L", tick(-1));
  synth.registerVoice("tick-C", tick(0));
  synth.registerVoice("tick-R", tick(1));
  synth.registerVoice("hive", hive);
  synth.registerVoice("keyknock", keyknock);
  synth.registerVoice("creak-L", creak(-1));
  synth.registerVoice("creak-C", creak(0));
  synth.registerVoice("creak-R", creak(1));
}
