import {describe,expect,it} from 'vitest';
import {createGlobalVoiceStore,type ReportedRecognitionEvidence} from '../src/stores/global.store.js';
const score=(revision:number):ReportedRecognitionEvidence=>({kind:'engine-reported',source:'remote',sessionId:'fixture-session',captureRevision:revision,confidence:.7});
describe('advisory exact final recognition evidence',()=>{
 it('captures only a fresh same-text same-revision immutable score and does not attach it to empty or next final',()=>{
  const store=createGlobalVoiceStore();store.dispatch({type:'EVT/START'});const revision=store.getState().captureRevision!;
  const evidence={...score(revision)};store.dispatch({type:'EVT/FINAL',payload:{text:'Help.',reportedRecognition:evidence}});const final=store.getState().finalUtterance!;expect(final).toEqual({text:'Help.',reportedRecognition:evidence});expect(Object.isFrozen(final.reportedRecognition)).toBe(true);evidence.confidence=.9;expect(final.reportedRecognition?.confidence).toBe(.7);
  store.dispatch({type:'EVT/FINAL',payload:{text:'',reportedRecognition:evidence}});expect(store.getState().finalUtterance).toBe(final);
  store.dispatch({type:'EVT/FINAL',payload:{text:'Help.'}});expect(store.getState().finalUtterance).toEqual({text:'Help.'});
 });
 it('omits malformed or stale advisory evidence without changing final text handling',()=>{
  const store=createGlobalVoiceStore();store.dispatch({type:'EVT/START'});const revision=store.getState().captureRevision!,valid=score(revision);
  const invalid:unknown[]=[{...valid,kind:'trusted'},{...valid,source:'web'},{...valid,sessionId:''},{...valid,sessionId:'x'.repeat(129)},{...valid,sessionId:42},{...valid,captureRevision:revision+1},{...valid,captureRevision:-1},{...valid,captureRevision:NaN},{...valid,confidence:'0.7'},{...valid,confidence:Infinity},{...valid,confidence:-1},{...valid,confidence:1.01}];
  for(const value of invalid){store.dispatch({type:'EVT/FINAL',payload:{text:'Help.',reportedRecognition:value as ReportedRecognitionEvidence}});expect(store.getState().finalUtterance).toEqual({text:'Help.'});}
  store.dispatch({type:'EVT/FINAL',payload:{text:' Help. ',reportedRecognition:valid}});expect(store.getState().finalUtterance).toEqual({text:'Help.'});
 });
});
