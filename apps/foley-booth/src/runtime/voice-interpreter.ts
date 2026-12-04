import type { BuiltVoice, Synth, VoiceBuilder } from "@earworm/browser";
import {
  VOICE_RECIPES,
  type FilterSpec,
  type VoiceRecipe,
} from "../story/index.js";

/** Registers every Foley voice. Used by live playback and the offline export render. */
export function registerFoleyVoices(synth: Pick<Synth, "registerVoice">): void {
  for (const r of VOICE_RECIPES) synth.registerVoice(r.name, buildVoice(r));
}

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

/** One second of white noise from a fixed-seed generator, cached per context. */
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const cached = noiseCache.get(ctx);
  if (cached !== undefined) return cached;
  const length = Math.max(1, Math.floor(ctx.sampleRate));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 0x2545f491;
  for (let i = 0; i < length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed / 0x80000000 - 1;
  }
  noiseCache.set(ctx, buffer);
  return buffer;
}

/** Builds a Voice from data. Every layer ends by `durationMs`, so `start()` stops all sources there. */
export function buildVoice(recipe: VoiceRecipe): VoiceBuilder {
  return (ctx, p, output): BuiltVoice => {
    const sources: AudioScheduledSourceNode[] = [];
    for (const layer of recipe.layers) {
      let src: AudioScheduledSourceNode;
      if (layer.kind === "osc") {
        const osc = ctx.createOscillator();
        osc.type = layer.wave;
        const [first, ...rest] = layer.hz;
        if (first !== undefined) {
          osc.frequency.setValueAtTime(first[1], p.startSec + first[0] / 1000);
        }
        for (const [ms, hz] of rest) {
          osc.frequency.linearRampToValueAtTime(hz, p.startSec + ms / 1000);
        }
        src = osc;
      } else {
        const n = ctx.createBufferSource();
        n.buffer = noiseBuffer(ctx);
        n.loop = true;
        src = n;
      }
      const env = ctx.createGain();
      const { peak, attackMs, decayMs } = layer.env;
      env.gain.setValueAtTime(0, p.startSec);
      env.gain.linearRampToValueAtTime(
        p.gain * peak,
        p.startSec + attackMs / 1000,
      );
      env.gain.linearRampToValueAtTime(
        0,
        p.startSec + (attackMs + decayMs) / 1000,
      );
      let node: AudioNode = src;
      if (layer.filter !== undefined) {
        const f: FilterSpec = layer.filter;
        const bq = ctx.createBiquadFilter();
        bq.type = f.type;
        bq.frequency.value = f.hz;
        bq.Q.value = f.q ?? 1;
        node = node.connect(bq);
      }
      node.connect(env).connect(output);
      sources.push(src);
    }
    return {
      durationMs: recipe.durationMs,
      sources,
      start() {
        const stopSec = p.startSec + recipe.durationMs / 1000;
        for (const s of sources) {
          s.start(p.startSec);
          s.stop(stopSec);
        }
      },
    };
  };
}
