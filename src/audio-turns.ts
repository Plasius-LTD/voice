/** Resource/energy policy for one local turn detector; host owns capture and permission. */
export interface AudioTurnPolicy {
  readonly sampleRate: number;
  readonly pauseMs: number;
  readonly minimumSpeechMs: number;
  readonly onsetMs: number;
  readonly preRollMs: number;
  readonly maximumDurationMs: number;
}
export interface PcmWavePolicy { readonly inputSampleRate: number; readonly outputSampleRate: number; readonly maximumDurationMs: number; }
export interface AudioTurnResult { readonly speaking: boolean; readonly startedAgoMs?: number; readonly turn?: readonly Float32Array[]; }
export interface AudioTurnDetector { reset(): void; setPauseMs(value: number): void; push(input: Float32Array): AudioTurnResult; }
export class AudioTurnInputError extends Error { constructor() { super('Invalid audio turn input.');this.name = 'AudioTurnInputError'; } }
const invalid = (): never => { throw new AudioTurnInputError(); };
const prototype = Object.getPrototypeOf(Float32Array.prototype) as object;
const lengthGetter = Object.getOwnPropertyDescriptor(prototype, 'length')!.get!;
const bufferGetter = Object.getOwnPropertyDescriptor(prototype, 'buffer')!.get!;
const byteOffsetGetter = Object.getOwnPropertyDescriptor(prototype, 'byteOffset')!.get!;
const integer = (value: unknown, minimum: number, maximum: number): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && value <= maximum;
function policy<T>(value: T, bounds: Record<string, readonly [number, number]>): T {
  try {
    if (!value || typeof value !== 'object' || ![null, Object.prototype].includes(Object.getPrototypeOf(value))) return invalid();
    const keys = Reflect.ownKeys(value), fields = Object.keys(bounds);if (keys.length !== fields.length || keys.some(key => typeof key !== 'string' || !fields.includes(key))) return invalid();
    const result: Record<string, number> = Object.create(null);
    for (const key of fields) { const descriptor = Object.getOwnPropertyDescriptor(value, key), [min, max] = bounds[key]!;if (!descriptor || !('value' in descriptor) || !integer(descriptor.value, min, max)) return invalid();result[key] = descriptor.value; }
    return result as T;
  } catch { return invalid(); }
}
function copyBlock(value: Float32Array, maximum: number): Float32Array {
  try {
    if (!(value instanceof Float32Array) || !ArrayBuffer.isView(value) || !(bufferGetter.call(value) instanceof ArrayBuffer)) return invalid();
    const length: number = lengthGetter.call(value);if (!integer(length, 1, maximum)) return invalid();
    const copy = new Float32Array(value);if (copy.length !== length) return invalid();
    for (const sample of copy) if (!Number.isFinite(sample)) return invalid();
    return copy;
  } catch { return invalid(); }
}
function copyPrefix(value: Float32Array, maximum: number): Float32Array {
  try {
    if (!(value instanceof Float32Array) || !ArrayBuffer.isView(value) || !(bufferGetter.call(value) instanceof ArrayBuffer)) return invalid();
    const length: number = lengthGetter.call(value);if (!integer(length, 1, Number.MAX_SAFE_INTEGER)) return invalid();
    const view = new Float32Array(bufferGetter.call(value), byteOffsetGetter.call(value), Math.min(length, maximum)), copy = new Float32Array(view);
    for (const sample of copy) if (!Number.isFinite(sample)) return invalid();return copy;
  } catch { return invalid(); }
}
function compact(chunks: Float32Array[], samples: number): Float32Array[] {
  if (chunks.length < 2048) return chunks;
  const joined = new Float32Array(samples);let offset = 0;for (const chunk of chunks) { joined.set(chunk, offset);offset += chunk.length; }return [joined];
}
/** Energy heuristic only: no microphone, timer, model, echo rejection or network side effect. */
export function createAudioTurnDetector(raw: AudioTurnPolicy): AudioTurnDetector {
  const p = policy(raw, { sampleRate: [8000, 192000], pauseMs: [250, 3000], minimumSpeechMs: [100, 3000], onsetMs: [100, 500], preRollMs: [0, 500], maximumDurationMs: [1000, 12000] });
  if (p.minimumSpeechMs < p.onsetMs || p.maximumDurationMs < p.minimumSpeechMs) return invalid();
  const maximum = Math.floor(p.sampleRate * p.maximumDurationMs / 1000), preWindow = p.sampleRate * Math.max(p.preRollMs, p.onsetMs) / 1000, preLimit = Math.ceil(preWindow) + 8192;
  let pauseMs = p.pauseMs, pre: Float32Array[] = [], preSamples = 0, chunks: Float32Array[] = [], total = 0, run = 0, voiced = 0, silence = 0, active = false, noise = .002;
  const reset = () => { pre = [];preSamples = 0;chunks = [];total = 0;run = 0;voiced = 0;silence = 0;active = false; };
  return Object.freeze({
    reset,
    setPauseMs(value: number) { if (!integer(value, 250, 3000)) return invalid();pauseMs = value; },
    push(input: Float32Array): AudioTurnResult {
      const block = copyBlock(input, 8192);
      // Only the prefix retained at an active turn's cap can count towards
      // that turn's speech or silence. The discarded suffix cannot vote.
      const retainedLength = active ? Math.min(block.length, maximum - total) : block.length;
      let sum = 0;for (let i = 0; i < retainedLength; i++) { const sample = block[i]!;sum += sample * sample; }
      const rms = Math.sqrt(sum / retainedLength), speech = rms > Math.max(.009, noise * 3);let startedAgoMs: number | undefined;
      if (!active) {
        pre.push(block);preSamples += block.length;
        while (pre.length > 1 && preSamples - pre[0]!.length > preWindow) preSamples -= pre.shift()!.length;
        if (preSamples > preLimit) { const remove = preSamples - preLimit;pre[0] = pre[0]!.slice(remove);preSamples -= remove; }
        pre = compact(pre, preSamples);
        if (speech) run += block.length;else { run = 0;noise = noise * .98 + Math.min(rms, .008) * .02; }
        if (run < p.sampleRate * p.onsetMs / 1000) return { speaking: false };
        active = true;startedAgoMs = run / p.sampleRate * 1000;chunks = pre;total = preSamples;voiced = run;pre = [];preSamples = 0;
        if (total > maximum) { let discard = total - maximum;chunks = chunks.flatMap(chunk => { if (discard >= chunk.length) { discard -= chunk.length;return []; }const kept = discard ? chunk.slice(discard) : chunk;discard = 0;return [kept]; });total = maximum; }
        voiced = Math.min(run, total);
      } else {
        // An active turn always has remaining capacity; a completed turn resets below.
        const length = retainedLength;chunks.push(length === block.length ? block : block.slice(0, length));total += length;chunks = compact(chunks, total);
        if (speech) { voiced += length;silence = 0; } else silence += length;
      }
      if (silence >= p.sampleRate * pauseMs / 1000 || total >= maximum) {
        const turn = voiced >= p.sampleRate * p.minimumSpeechMs / 1000 ? Object.freeze(chunks) : undefined;reset();return { speaking: false, ...(turn ? { turn } : {}) };
      }
      return { speaking: true, ...(startedAgoMs === undefined ? {} : { startedAgoMs }) };
    },
  });
}
/** Bounded mono PCM16 RIFF; box-average downsampling and held-sample upsampling. */
export function encodePcmWave(input: readonly Float32Array[], raw: PcmWavePolicy): ArrayBuffer { return encode(input, raw, false); }
/** Convert only a bounded audible prefix; samples beyond it are not read or retained. */
export function encodePcmWavePrefix(input: readonly Float32Array[], raw: PcmWavePolicy): ArrayBuffer { return encode(input, raw, true); }
function encode(input: readonly Float32Array[], raw: PcmWavePolicy, prefix: boolean): ArrayBuffer {
  const p = policy(raw, { inputSampleRate: [8000, 192000], outputSampleRate: [8000, 48000], maximumDurationMs: [1, 12000] });
  let chunks: Float32Array[], count = 0;
  try {
    const length = Array.isArray(input) ? input.length : NaN;
    if (!integer(length, 0, 4096) || Reflect.ownKeys(input).length !== length + 1) return invalid();
    chunks = Array.from({ length }, (_, index) => {
      const descriptor = Object.getOwnPropertyDescriptor(input, String(index));if (!descriptor || !('value' in descriptor)) return invalid();
      const chunk = prefix ? copyPrefix(descriptor.value, Math.floor(p.inputSampleRate * p.maximumDurationMs / 1000) - count) : copyBlock(descriptor.value, Math.floor(p.inputSampleRate * 12));count += chunk.length;if (count > p.inputSampleRate * 12) return invalid();return chunk;
    });
  } catch { return invalid(); }
  count = Math.min(count, Math.floor(p.inputSampleRate * p.maximumDurationMs / 1000));
  const frames = Math.floor(count * p.outputSampleRate / p.inputSampleRate), output = new ArrayBuffer(44 + frames * 2), view = new DataView(output);
  const text = (offset: number, value: string) => { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)); };
  text(0, 'RIFF');view.setUint32(4, output.byteLength - 8, true);text(8, 'WAVE');text(12, 'fmt ');view.setUint32(16, 16, true);view.setUint16(20, 1, true);view.setUint16(22, 1, true);view.setUint32(24, p.outputSampleRate, true);view.setUint32(28, p.outputSampleRate * 2, true);view.setUint16(32, 2, true);view.setUint16(34, 16, true);text(36, 'data');view.setUint32(40, frames * 2, true);
  let chunk = 0, position = 0, consumed = 0, last = 0;const ratio = p.inputSampleRate / p.outputSampleRate;
  for (let i = 0; i < frames; i++) {
    const stop = Math.floor((i + 1) * ratio);let sum = 0, n = 0;
    while (consumed < stop && chunk < chunks.length) { const current = chunks[chunk]!;if (position >= current.length) { chunk++;position = 0;continue; }sum += current[position++]!;n++;consumed++; }
    if (n) last = sum / n;const value = Math.max(-1, Math.min(1, last));view.setInt16(44 + i * 2, Math.round(value * (value < 0 ? 32768 : 32767)), true);
  }
  return output;
}
