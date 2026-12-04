// Ambient bed (Requirements 4.2, 13.4, 22.5). Ungated and app-owned: not a Synth voice.
// Low-passed noise, a 55 Hz sine (Act I) and band-passed noise with a slow LFO (Act II), through a
// compressor and a master gain <= 0.5. Layers move on 1.5 s linear ramps, so there are no transients.
// Nothing is pitched above 80 Hz: the only tone is 55 Hz; the noise layers are unpitched.

export const BED_RAMP_S = 1.5;
export const BED_MASTER_MAX = 0.5;
const NOISE_GAIN = 0.008; // about -42 dBFS
const HUM_GAIN = 0.05;
const BAND_GAIN = 0.012;
const STOP_FADE_S = 0.04;

export interface Bed {
  start(): void;
  /** Act III uses the Act II layer. */
  setAct(act: 1 | 2 | 3): void;
  /** Clamped to 0..0.5. */
  setMaster(value: number): void;
  /** Fast fade (well inside the 100 ms Leave limit), then final. */
  stop(): Promise<void>;
}

export function createBed(ctx: BaseAudioContext): Bed {
  let started = false;
  let stopped = false;
  let act: 1 | 2 | 3 = 1;
  let master = 0.4;
  let nodes: { sources: AudioScheduledSourceNode[]; all: AudioNode[] } | null = null;
  let hum: GainNode;
  let band: GainNode;
  let out: GainNode;

  const ramp = (p: AudioParam, to: number, secs: number): void => {
    const t = ctx.currentTime;
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.value, t);
    p.linearRampToValueAtTime(to, t + secs);
  };
  const applyAct = (): void => {
    ramp(hum.gain, act === 1 ? HUM_GAIN : 0, BED_RAMP_S);
    ramp(band.gain, act === 1 ? 0 : BAND_GAIN, BED_RAMP_S);
  };

  return {
    start() {
      if (started || stopped) return;
      started = true;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 8;
      out = ctx.createGain();
      out.gain.value = 0;
      comp.connect(out).connect(ctx.destination);

      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const noise = (): AudioBufferSourceNode => {
        const n = ctx.createBufferSource();
        n.buffer = buf;
        n.loop = true;
        return n;
      };

      // Base layer: low-passed noise, always on.
      const n1 = noise();
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 400;
      const g1 = ctx.createGain();
      g1.gain.value = NOISE_GAIN;
      n1.connect(lp).connect(g1).connect(comp);

      // Act I: 55 Hz sine.
      const osc = ctx.createOscillator();
      osc.frequency.value = 55;
      hum = ctx.createGain();
      hum.gain.value = 0;
      osc.connect(hum).connect(comp);

      // Act II: band-passed noise, level moved by a 0.1 Hz LFO.
      const n2 = noise();
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 300;
      bp.Q.value = 0.7;
      band = ctx.createGain();
      band.gain.value = 0;
      const swell = ctx.createGain();
      swell.gain.value = 0.5;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.1;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.5; // swell 0.5 +/- 0.5
      lfo.connect(lfoDepth).connect(swell.gain);
      n2.connect(bp).connect(swell).connect(band).connect(comp);

      const sources: AudioScheduledSourceNode[] = [n1, osc, n2, lfo];
      nodes = { sources, all: [comp, out, lp, g1, hum, bp, band, swell, lfoDepth] };
      sources.forEach((s) => s.start());
      ramp(out.gain, master, BED_RAMP_S);
      applyAct();
    },
    setAct(next) {
      act = next;
      if (started && !stopped) applyAct();
    },
    setMaster(value) {
      master = Math.min(BED_MASTER_MAX, Math.max(0, value));
      if (started && !stopped) ramp(out.gain, master, BED_RAMP_S);
    },
    async stop() {
      if (stopped) return;
      stopped = true;
      if (!nodes) return;
      const { sources, all } = nodes;
      const t = ctx.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.setValueAtTime(out.gain.value, t);
      out.gain.linearRampToValueAtTime(0, t + STOP_FADE_S);
      sources.forEach((s) => {
        try {
          s.stop(t + STOP_FADE_S + 0.01);
        } catch {
          /* already stopped */
        }
      });
      sources[0]!.onended = () => all.forEach((n) => n.disconnect());
    },
  };
}
