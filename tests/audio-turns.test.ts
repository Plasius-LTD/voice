import { describe, expect, it } from 'vitest';
import { AudioTurnInputError, createAudioTurnDetector, encodePcmWave } from '../src/audio-turns.js';

const policy = { sampleRate: 16000, pauseMs: 900, minimumSpeechMs: 180, onsetMs: 100, preRollMs: 240, maximumDurationMs: 12000 };
const block = (value = 0, count = 1600) => new Float32Array(count).fill(value);
const voice = .05;
const wavePolicy = { inputSampleRate: 16000, outputSampleRate: 16000, maximumDurationMs: 12000 };

describe('bounded portable energy turn detection', () => {
  it('keeps silence silent and returns the original onset offset', () => {
    const detector = createAudioTurnDetector(policy);
    for (let i = 0; i < 200; i++) expect(detector.push(block())).toEqual({ speaking: false });
    expect(detector.push(block(voice))).toEqual({ speaking: true, startedAgoMs: 100 });
    expect(detector.push(block(voice))).toEqual({ speaking: true });
  });
  it('emits after900ms pause with retained pre-roll, never reused source bytes', () => {
    const detector = createAudioTurnDetector(policy), input = block(voice);
    detector.push(block());detector.push(block());detector.push(input);input.fill(0);detector.push(block(voice));
    for (let i = 0; i < 8; i++) expect(detector.push(block())).toEqual({ speaking: true });
    const result = detector.push(block());expect(result.speaking).toBe(false);expect(result.turn).toHaveLength(13);
    expect(result.turn![2]![0]).toBeCloseTo(voice);expect(Object.isFrozen(result.turn)).toBe(true);
    expect(detector.push(block())).toEqual({ speaking: false });
  });
  it('captures policy primitives and updates pause without resetting speech', () => {
    const configuration = { ...policy }, detector = createAudioTurnDetector(configuration);configuration.pauseMs = 3000;
    detector.push(block(voice));detector.push(block(voice));detector.setPauseMs(250);
    expect(detector.push(block())).toEqual({ speaking: true });expect(detector.push(block())).toEqual({ speaking: true });
    expect(detector.push(block()).turn).toBeDefined();expect(() => detector.setPauseMs(0)).toThrow(AudioTurnInputError);
  });
  it('drops too-short utterances and reset discards in-flight speech', () => {
    const detector = createAudioTurnDetector(policy);detector.push(block(voice));
    let result;for (let i = 0; i < 9; i++) result = detector.push(block());expect(result).toEqual({ speaking: false });
    detector.push(block(voice));detector.reset();expect(detector.push(block())).toEqual({ speaking: false });
  });
  it('bounds continuous speech by duration and trims an oversized final block', () => {
    const detector = createAudioTurnDetector({ ...policy, maximumDurationMs: 1000 });let result;
    for (let i = 0; i < 11; i++) { result = detector.push(block(voice));if (result.turn) break; }
    expect(result!.turn!.reduce((sum, chunk) => sum + chunk.length, 0)).toBe(16000);
    const partial = createAudioTurnDetector({ ...policy, sampleRate: 8000, maximumDurationMs: 1000 });
    const r = partial.push(block(voice, 8192));expect(r.turn!.reduce((sum, chunk) => sum + chunk.length, 0)).toBe(8000);
  });
  function cappedTurn(retained:number,discarded:number) {
    const detector=createAudioTurnDetector({...policy,sampleRate:8000,pauseMs:3000,minimumSpeechMs:200,onsetMs:100,preRollMs:150,maximumDurationMs:1000});
    expect(detector.push(block(voice,800))).toEqual({speaking:true,startedAgoMs:100});
    expect(detector.push(block(0,6400))).toEqual({speaking:true});
    const final=block(discarded,8192);final.fill(retained,0,800);
    return detector.push(final);
  }
  it('does not let a loud discarded suffix qualify too-short retained speech at the cap',()=>{
    const result=cappedTurn(0,voice);expect(result.speaking).toBe(false);expect(result.turn).toBeUndefined();
  });
  it('does not let a quiet discarded suffix conceal enough retained speech at the cap',()=>{
    const result=cappedTurn(.02,0);expect(result.speaking).toBe(false);
    const samples=result.turn!.flatMap(chunk=>Array.from(chunk));
    expect(samples).toHaveLength(8000);expect(samples.slice(0,800).every(value=>value===Math.fround(voice))).toBe(true);
    expect(samples.slice(800,7200).every(value=>value===0)).toBe(true);
    expect(samples.slice(7200).every(value=>value===Math.fround(.02))).toBe(true);
  });
  it('preserves exact retained bytes for an ordinary positive capped turn independent of louder tail',()=>{
    const a=cappedTurn(voice,voice), b=cappedTurn(voice,.1);
    expect(a.turn).toEqual(b.turn);expect(a.turn!.reduce((n,c)=>n+c.length,0)).toBe(8000);
    expect(new Uint8Array(encodePcmWave(a.turn!,{...wavePolicy,inputSampleRate:8000,outputSampleRate:8000,maximumDurationMs:1000}))).toEqual(new Uint8Array(encodePcmWave(b.turn!,{...wavePolicy,inputSampleRate:8000,outputSampleRate:8000,maximumDurationMs:1000})));
  });
  it('finishes on the exact final sample and resets before another nonempty block',()=>{
    const detector=createAudioTurnDetector({...policy,sampleRate:8000,pauseMs:3000,maximumDurationMs:1000});
    expect(detector.push(block(voice,800))).toEqual({speaking:true,startedAgoMs:100});
    expect(detector.push(block(voice,7199))).toEqual({speaking:true});
    expect(()=>detector.push(block(voice,0))).toThrow(AudioTurnInputError);
    const capped=detector.push(block(voice,1));
    expect(capped.speaking).toBe(false);expect(capped.turn!.map(c=>c.length)).toEqual([800,7199,1]);
    expect(new Uint8Array(encodePcmWave(capped.turn!,{...wavePolicy,inputSampleRate:8000,outputSampleRate:8000,maximumDurationMs:1000}))).toEqual(new Uint8Array(encodePcmWave([block(voice,8000)],{...wavePolicy,inputSampleRate:8000,outputSampleRate:8000,maximumDurationMs:1000})));
    expect(detector.push(block(voice,1))).toEqual({speaking:false});
    expect(detector.push(block(voice,799))).toEqual({speaking:true,startedAgoMs:100});
  });
  it('bounds one-sample block bookkeeping independently of elapsed audio', () => {
    const detector = createAudioTurnDetector({ ...policy, sampleRate: 192000 });
    for (let i = 0; i < 24000; i++) expect(detector.push(block(0, 1))).toEqual({ speaking: false });
    let result;for (let i = 0; i < 19200; i++) result = detector.push(block(voice, 1));
    expect(result!.speaking).toBe(true);
    detector.reset();
    const bounded = createAudioTurnDetector({ ...policy, sampleRate: 8000, maximumDurationMs: 1000 });
    let turn;for(let i=0;i<16000;i++){const next=bounded.push(block(voice,1));if(next.turn){turn=next.turn;break;}}
    expect(turn).toBeDefined();expect(turn!.length).toBeLessThan(2048);expect(turn!.reduce((sum,chunk)=>sum+chunk.length,0)).toBe(8000);
  });
  it('rejects invalid pushes atomically without mutating the current utterance', () => {
    const detector = createAudioTurnDetector(policy);detector.push(block(voice));
    for (const input of [block(0, 0), block(0, 8193), new Float64Array(8), block(NaN), block(Infinity), {}, null]) expect(() => detector.push(input as Float32Array)).toThrow(AudioTurnInputError);
    expect(detector.push(block(voice))).toEqual({ speaking: true });
    let result;for(let i=0;i<9;i++) result=detector.push(block());expect(result!.turn).toBeDefined();
  });
  it('rejects detached, shared and forged native storage without trusting metadata', () => {
    const detector = createAudioTurnDetector(policy), detached = block();structuredClone(detached.buffer, { transfer: [detached.buffer] });
    const shared = new Float32Array(new SharedArrayBuffer(16));Object.defineProperty(shared, 'buffer', { get: () => new ArrayBuffer(16) });
    for (const input of [detached, shared, Object.create(Float32Array.prototype)]) expect(() => detector.push(input)).toThrow(AudioTurnInputError);
    const bytes=block(voice);Object.defineProperty(bytes,'length',{ get(){throw Error('sample canary');} });expect(detector.push(bytes).speaking).toBe(true);
  });
  it('rejects closed-policy violations without invoking getters or exposing data', () => {
    const base = { ...policy };
    for (const patch of [{sampleRate:7999},{sampleRate:192001},{pauseMs:249},{pauseMs:3001},{minimumSpeechMs:99},{minimumSpeechMs:3001},{onsetMs:99},{onsetMs:501},{preRollMs:-1},{preRollMs:501},{maximumDurationMs:999},{maximumDurationMs:12001},{minimumSpeechMs:2000,maximumDurationMs:1000},{onsetMs:400,minimumSpeechMs:180},{extra:true}]) expect(() => createAudioTurnDetector({...base,...patch})).toThrow('Invalid audio turn input.');
    let reads=0;const getter = Object.defineProperty({...base},'sampleRate',{get(){reads++;throw Error('sample canary');}});expect(() => createAudioTurnDetector(getter)).toThrow('Invalid audio turn input.');expect(reads).toBe(0);
    expect(createAudioTurnDetector(Object.assign(Object.create(null),base)).push(block())).toEqual({speaking:false});
    expect(() => createAudioTurnDetector(null as never)).toThrow(AudioTurnInputError);
    expect(() => createAudioTurnDetector(Object.create(base))).toThrow(AudioTurnInputError);
  });
});

describe('bounded portable PCM16 WAV encoding', () => {
  it('writes exact mono RIFF metadata and clips both polarities', () => {
    const output = encodePcmWave([new Float32Array([-2,-1,0,.5,1,2])], wavePolicy), view = new DataView(output);
    expect(new TextDecoder().decode(new Uint8Array(output,0,4))).toBe('RIFF');expect(new TextDecoder().decode(new Uint8Array(output,8,8))).toBe('WAVEfmt ');
    expect(view.getUint32(4,true)).toBe(output.byteLength-8);expect(view.getUint16(22,true)).toBe(1);expect(view.getUint32(24,true)).toBe(16000);expect(view.getUint32(28,true)).toBe(32000);expect(view.getUint16(34,true)).toBe(16);expect(view.getUint32(40,true)).toBe(12);
    expect(Array.from({length:6},(_,i)=>view.getInt16(44+i*2,true))).toEqual([-32768,-32768,0,16384,32767,32767]);
  });
  it('averages across chunk boundaries and bounds encoded duration', () => {
    const output = encodePcmWave([new Float32Array([0,1,1]),new Float32Array([-1])],{...wavePolicy,inputSampleRate:32000});
    expect(Array.from({length:2},(_,i)=>new DataView(output).getInt16(44+i*2,true))).toEqual([16384,0]);
    expect(encodePcmWave([block(.1,8192),block(.1,8192)],{...wavePolicy,maximumDurationMs:1000}).byteLength).toBe(44+16000*2);
    expect(encodePcmWave([],wavePolicy).byteLength).toBe(44);
  });
  it('rejects malformed data/policies without executing producer accessors', () => {
    for (const patch of [{inputSampleRate:0},{inputSampleRate:192001},{outputSampleRate:7999},{outputSampleRate:48001},{maximumDurationMs:0},{maximumDurationMs:12001},{extra:true}]) expect(() => encodePcmWave([],{...wavePolicy,...patch})).toThrow(AudioTurnInputError);
    for(const chunks of [[block(NaN)],[new Float64Array(1)],new Array(2),new Array(4097).fill(block(0,1)),[new Float32Array(new SharedArrayBuffer(4))]]) expect(() => encodePcmWave(chunks as Float32Array[],wavePolicy)).toThrow(AudioTurnInputError);
    expect(() => encodePcmWave([new Float32Array(192001)],{...wavePolicy,inputSampleRate:16000})).toThrow(AudioTurnInputError);
    let reads=0;const values = Object.defineProperty([],0,{get(){reads++;throw Error('sample canary');}});expect(() => encodePcmWave(values,wavePolicy)).toThrow('Invalid audio turn input.');expect(reads).toBe(0);
  });
});

  it('uses held samples for upsampling and isolates encoder output from input mutation', () => {
    const source = new Float32Array([.5,-.5]);const encoded=encodePcmWave([source],{...wavePolicy,inputSampleRate:8000});source.fill(0);
    expect(Array.from({length:4},(_,i)=>new DataView(encoded).getInt16(44+i*2,true))).toEqual([0,16384,16384,-16384]);
    const detached=block();structuredClone(detached.buffer,{transfer:[detached.buffer]});expect(()=>encodePcmWave([detached],wavePolicy)).toThrow(AudioTurnInputError);
    const native=block(.1,3);Object.defineProperty(native,'length',{get(){throw Error('sample canary');}});expect(encodePcmWave([native],wavePolicy).byteLength).toBe(50);
    for(const raw of [null,{},Object.create(wavePolicy),Object.defineProperty({...wavePolicy},'inputSampleRate',{get(){throw Error('sample canary');}})])expect(()=>encodePcmWave([],raw as never)).toThrow(AudioTurnInputError);
  });

it('captures the encoder chunk count once before allocating or reading elements', () => {
  let reads=0;const chunks=new Proxy([new Float32Array([.5])],{get(target,key,receiver){if(key==='length'){reads++;return 1;}return Reflect.get(target,key,receiver);}});
  expect(encodePcmWave(chunks,wavePolicy).byteLength).toBe(46);expect(reads).toBe(1);
});

it('keeps newly detected speech when the pre-roll exceeds a short duration cap', () => {
  const detector=createAudioTurnDetector({...policy,sampleRate:8000,preRollMs:500,maximumDurationMs:1000});
  expect(detector.push(new Float32Array(8000))).toEqual({speaking:false});
  const result=detector.push(new Float32Array(1600).fill(.05));expect(result.turn).toBeDefined();
  const samples=result.turn!.flatMap(chunk=>Array.from(chunk));expect(samples).toHaveLength(8000);
  expect(samples.slice(0,6400).every(value=>value===0)).toBe(true);expect(samples.slice(-1600).every(value=>value===Math.fround(.05))).toBe(true);
});
