const test = require('node:test');
const assert = require('node:assert/strict');
module.exports = (api, name) => {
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
};
