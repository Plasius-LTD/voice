const test = require('node:test');
const assert = require('node:assert/strict');
module.exports = (api, name) => {
  test(name+' bounded prefix truncates oversized recordings without weakening complete-input validation',()=>{const p={inputSampleRate:16000,outputSampleRate:16000,maximumDurationMs:12000},source=new Float32Array(220000).fill(.25);assert.throws(()=>api.encodePcmWave([source],p),api.AudioTurnInputError);const output=api.encodePcmWavePrefix([source],p);source.fill(0);assert.equal(output.byteLength,384044);assert.equal(new DataView(output).getInt16(44,true),8192);});
  test(name+' prefix validates audible data but ignores samples outside its bounded result',()=>{const p={inputSampleRate:16000,outputSampleRate:16000,maximumDurationMs:1000},source=new Float32Array(220000).fill(.1);source[16000]=NaN;assert.equal(api.encodePcmWavePrefix([source],p).byteLength,32044);source[15999]=NaN;assert.throws(()=>api.encodePcmWavePrefix([source],p),api.AudioTurnInputError);});
  const policy = { sampleRate:16000,pauseMs:900,minimumSpeechMs:180,onsetMs:100,preRollMs:240,maximumDurationMs:12000 };
  const block = (value=0) => new Float32Array(1600).fill(value);
  test(name+' onset, copied audio, pause and bounded owned turn',()=>{
    const detector=api.createAudioTurnDetector(policy), source=block(.1);
    assert.deepEqual(detector.push(source),{speaking:true,startedAgoMs:100});source.fill(0);detector.push(block(.1));
    for(let i=0;i<8;i++)assert.equal(detector.push(block()).speaking,true);
    const result=detector.push(block());assert.equal(result.speaking,false);assert.equal(result.turn[0][0],Math.fround(.1));assert(Object.isFrozen(result.turn));
    const encoded=api.encodePcmWave(result.turn,{inputSampleRate:16000,outputSampleRate:16000,maximumDurationMs:12000});assert.equal(new DataView(encoded).getUint32(24,true),16000);
  });
  test(name+' explicit policy and atomic native data validation',()=>{
    const detector=api.createAudioTurnDetector(policy);assert.throws(()=>detector.push(new Float32Array([NaN])),api.AudioTurnInputError);
    assert.throws(()=>detector.push(new Float32Array(new SharedArrayBuffer(8))),api.AudioTurnInputError);
    detector.push(block(.1));detector.push(block(.1));detector.setPauseMs(250);detector.push(block());detector.push(block());assert(detector.push(block()).turn);
    detector.reset();assert.deepEqual(detector.push(block()),{speaking:false});
  });
  test(name+' PCM16 clipping, input isolation and empty RIFF',()=>{
    const source=new Float32Array([-2,0,.5,2]), out=api.encodePcmWave([source],{inputSampleRate:16000,outputSampleRate:16000,maximumDurationMs:12000});source.fill(0);
    const view=new DataView(out);assert.deepEqual(Array.from({length:4},(_,i)=>view.getInt16(44+i*2,true)),[-32768,0,16384,32767]);assert.equal(out.byteLength,52);
    assert.equal(api.encodePcmWave([],{inputSampleRate:16000,outputSampleRate:16000,maximumDurationMs:12000}).byteLength,44);
    assert.throws(()=>api.encodePcmWave([new Float32Array([Infinity])],{inputSampleRate:16000,outputSampleRate:16000,maximumDurationMs:12000}),api.AudioTurnInputError);
  });
  test(name+' keeps new speech inside a short recording cap and captures chunk cardinality',()=>{
    const detector=api.createAudioTurnDetector({...policy,sampleRate:8000,preRollMs:500,maximumDurationMs:1000});detector.push(new Float32Array(8000));
    const result=detector.push(new Float32Array(1600).fill(.05));const samples=result.turn.flatMap(chunk=>Array.from(chunk));assert.equal(samples.length,8000);assert(samples.slice(-1600).every(value=>value===Math.fround(.05)));
    let reads=0;const input=new Proxy([new Float32Array([.5])],{get(target,key,receiver){if(key==='length'){reads++;return 1;}return Reflect.get(target,key,receiver);}});
    assert.equal(api.encodePcmWave(input,{inputSampleRate:16000,outputSampleRate:16000,maximumDurationMs:12000}).byteLength,46);assert.equal(reads,1);
  });

};
