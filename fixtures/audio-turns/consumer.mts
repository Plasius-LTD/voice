import {createAudioTurnDetector,encodePcmWave,encodePcmWavePrefix,type AudioTurnPolicy,type PcmWavePolicy,type AudioTurnResult} from '@plasius/voice/audio-turns';
const policy:AudioTurnPolicy={sampleRate:16000,pauseMs:900,onsetMs:100,preRollMs:240,minimumSpeechMs:180,maximumDurationMs:12000};
const wave:PcmWavePolicy={inputSampleRate:16000,outputSampleRate:16000,maximumDurationMs:12000};
const detector=createAudioTurnDetector(policy);const result:AudioTurnResult=detector.push(new Float32Array(1600));detector.setPauseMs(1000);detector.reset();
const output:ArrayBuffer=encodePcmWave(result.turn??[],wave);void output;
// @ts-expect-error every policy bound is explicit
createAudioTurnDetector({sampleRate:16000});
// @ts-expect-error mono PCM input uses Float32 blocks
encodePcmWave([new Uint8Array(8)],wave);
// @ts-expect-error string pause is invalid
 detector.setPauseMs('900');

const prefix:ArrayBuffer=encodePcmWavePrefix([new Float32Array(220000)],wave);void prefix;
// @ts-expect-error prefix retains explicit numeric rate policy
encodePcmWavePrefix([],{...wave,outputSampleRate:"16000"});
