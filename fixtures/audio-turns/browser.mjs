import { chromium, webkit } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname,join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const directory=dirname(fileURLToPath(import.meta.url)),engine=process.env.BROWSER_ENGINE??'chromium';assert(['chromium','webkit'].includes(engine));
const entry=readFileSync(join(directory,'node_modules/@plasius/voice/dist/audio-turns.js'));assert(!/\b(?:import|require)\s*[("'{*]/u.test(entry.toString()));
const script=`import * as api from '/audio-turns.js';globalThis.audioTurnProbe=(async()=>{
const checks=[];const check=(name,value)=>{if(!value)throw Error('Audio-turn probe failed: '+name);checks.push(name);};
const offline=new OfflineAudioContext(1,3200,16000),osc=offline.createOscillator(),gain=offline.createGain();osc.frequency.value=400;gain.gain.value=.1;osc.connect(gain).connect(offline.destination);osc.start();
const samples=(await offline.startRendering()).getChannelData(0);const policy={sampleRate:16000,pauseMs:900,onsetMs:100,preRollMs:240,minimumSpeechMs:180,maximumDurationMs:12000};
const detector=api.createAudioTurnDetector(policy);const first=detector.push(samples.slice(0,1600));check('native synthetic onset',first.speaking&&first.startedAgoMs===100);detector.push(samples.slice(1600));
for(let i=0;i<8;i++)check('pause remains active '+i,detector.push(new Float32Array(1600)).speaking);
const result=detector.push(new Float32Array(1600));check('900ms turn owns frozen chunks',!result.speaking&&Object.isFrozen(result.turn));
const wav=api.encodePcmWave(result.turn,{inputSampleRate:16000,outputSampleRate:16000,maximumDurationMs:12000});const view=new DataView(wav);check('native encoded RIFF',view.getUint32(24,true)===16000&&view.getUint32(40,true)===wav.byteLength-44);check('synthetic PCM retains nonzero amplitude',Array.from(new Int16Array(wav,44)).some(n=>Math.abs(n)>1000));
detector.reset();check('reset discards current turn',!detector.push(new Float32Array(1600)).speaking);
let rejected=false;try{detector.push(new Float32Array([NaN]));}catch(error){rejected=error.message==='Invalid audio turn input.';}check('fixed invalid-audio failure',rejected);
const short=api.createAudioTurnDetector({...policy,sampleRate:8000,preRollMs:500,maximumDurationMs:1000});short.push(new Float32Array(8000));const kept=short.push(new Float32Array(1600).fill(.05)).turn.flatMap(chunk=>Array.from(chunk));check('short cap retains newly detected speech',kept.length===8000&&kept.slice(-1600).every(value=>value===Math.fround(.05)));
return {checks,passed:checks.length,nativeOfflineAudio:true,microphoneOpened:false,fixtureOnly:true,phoneQualified:false};})();globalThis.audioTurnProbe.catch(()=>{});`;
const external=[];const server=createServer((request,response)=>{response.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; connect-src 'none'; base-uri 'none'; frame-ancestors 'none'");if(request.method!=='GET'){response.writeHead(405).end();return;}if(request.url==='/'){response.setHeader('Content-Type','text/html');response.end('<!doctype html><title>Audio-turn qualification</title><script type="module" src="/probe.js"></script>');}else if(request.url==='/audio-turns.js'){response.setHeader('Content-Type','text/javascript');response.end(entry);}else if(request.url==='/probe.js'){response.setHeader('Content-Type','text/javascript');response.end(script);}else response.writeHead(404).end();});server.maxConnections=4;server.requestTimeout=5000;server.headersTimeout=5000;
let browser;
try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});browser=await(engine==='webkit'?webkit:chromium).launch(engine==='webkit'?{headless:true}:{executablePath:process.env.CHROMIUM??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});const page=await browser.newPage();const origin='http://127.0.0.1:'+server.address().port;page.on('request',r=>{if(!r.url().startsWith(origin+'/'))external.push(r.url());});await page.goto(origin);await page.waitForFunction(()=>Boolean(globalThis.audioTurnProbe),{},{timeout:10000});const result=await page.evaluate(()=>globalThis.audioTurnProbe);assert.equal(external.length,0);console.log(JSON.stringify({browser:engine,...result,entryBytes:entry.length,externalRequests:0}));}
finally{await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
