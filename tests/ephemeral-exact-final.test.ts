import {describe,expect,it,vi} from 'vitest';
import {createEphemeralExactFinalBoundary,type ExactFinalScope,type ExactFinalPorts} from '../src/engine/ephemeralExactFinal.js';
const raw={transcript:'  Help.  ',isFinal:true};
const receipt={source:'remote' as const,sessionId:'fixture-session',captureRevision:2};
function fixture(){const consent=new AbortController(),capture=new AbortController();let current=true;const check=vi.fn<ExactFinalPorts['check']>(async()=>true),authorize=vi.fn<ExactFinalPorts['authorize']>(()=>true),onChecked=vi.fn<NonNullable<ExactFinalPorts['onChecked']>>();const boundary=createEphemeralExactFinalBoundary({source:'remote',consentRevision:'consent-1',consentSignal:consent.signal,maxUnits:100,operationMs:1000},{check,authorize,onChecked});return {boundary,consent,capture,check,authorize,onChecked,life:{signal:capture.signal,isCurrent:()=>current},stale:()=>{current=false;}};}
describe('ephemeral original final-check boundary',()=>{
 it('rejects invalid configuration and closed or counterfeit lifecycle before any checker access',async()=>{
  const consent=new AbortController(),check=vi.fn<ExactFinalPorts['check']>(async()=>true),authorize=vi.fn<ExactFinalPorts['authorize']>(()=>true);const policy={source:'remote' as const,consentRevision:'fixture',consentSignal:consent.signal,maxUnits:100,operationMs:1000};
  for(const bad of [{...policy,source:'foreign'},{...policy,consentRevision:''},{...policy,consentSignal:{}},{...policy,maxUnits:0},{...policy,maxUnits:4097},{...policy,operationMs:0},{...policy,operationMs:5001}])expect(()=>createEphemeralExactFinalBoundary(bad as typeof policy,{check,authorize})).toThrow('Invalid');
  consent.abort();const closed=createEphemeralExactFinalBoundary(policy,{check,authorize});expect(await closed.checkFinal(raw,'Help.',receipt,{signal:new AbortController().signal,isCurrent:()=>true})).toBe('blocked');closed.close();expect(check).not.toHaveBeenCalled();
  const f=fixture();expect(await f.boundary.checkFinal(raw,'Help.',receipt,{signal:{} as AbortSignal,isCurrent:()=>true})).toBe('blocked');expect(f.check).not.toHaveBeenCalled();
 });
 it('checks original bytes then normalized independently and yields only a current metadata outcome',async()=>{
  const f=fixture();expect(await f.boundary.checkFinal(raw,'Help.',receipt,f.life)).toBe('checked');const scope:ExactFinalScope={...receipt,consentRevision:'consent-1'};
  expect(f.check.mock.calls.map(([stage,text,s])=>[stage,text,s])).toEqual([['original','  Help.  ',scope],['normalized','Help.',scope]]);expect(f.check.mock.calls.every(c=>c[3] instanceof AbortSignal)).toBe(true);expect(f.onChecked).toHaveBeenCalledExactlyOnceWith(scope);expect(f.authorize.mock.calls.length).toBeGreaterThanOrEqual(3);
  expect(await f.boundary.checkFinal(raw,'Help.',receipt,f.life)).toBe('blocked');expect(f.check).toHaveBeenCalledTimes(2);expect(await f.boundary.checkFinal({text:'Help.',isFinal:true},'Help.',{...receipt,captureRevision:3},f.life)).toBe('checked');f.boundary.close();expect(await f.boundary.checkFinal(raw,'Help.',{...receipt,captureRevision:3},f.life)).toBe('blocked');
 });
 it('refuses foreign source, stale scope, uncertain DTO, changed normalization, consent, and malformed receipts before any text is sent',async()=>{
  const f=fixture();for(const value of ['Help.',{transcript:'Help.',isFinal:false},{transcript:'Help.'},{transcript:'Help.',isFinal:true,text:'Held.'},{transcript:'Help.',isFinal:true,partial:'Help'},{transcript:' '.repeat(101)+'Help.',isFinal:true},{transcript:'',isFinal:true},{transcript:1,isFinal:true},{text:1,isFinal:true},{transcript:'Help.',partial:1,isFinal:true},Object.defineProperty({},'transcript',{get(){throw Error('getter');}}),new Proxy({}, {ownKeys(){throw Error('proxy');}})])expect(await f.boundary.checkFinal(value,'Help.',receipt,f.life)).toBe('blocked');
  for(const other of [{...receipt,source:'local' as const},{...receipt,sessionId:''},{...receipt,captureRevision:-1},{...receipt,captureRevision:NaN}])expect(await f.boundary.checkFinal(raw,'Help.',other,f.life)).toBe('blocked');
  expect(await f.boundary.checkFinal(raw,'Held.',receipt,f.life)).toBe('blocked');f.authorize.mockReturnValue(false);expect(await f.boundary.checkFinal(raw,'Help.',receipt,f.life)).toBe('blocked');f.authorize.mockReturnValue(true);f.stale();expect(await f.boundary.checkFinal(raw,'Help.',receipt,f.life)).toBe('blocked');expect(f.check).not.toHaveBeenCalled();expect(f.onChecked).not.toHaveBeenCalled();
 });
 it('does not normalize an original denial or approve an independently denied normalized string',async()=>{
  const a=fixture();a.check.mockResolvedValueOnce(false);expect(await a.boundary.checkFinal(raw,'Help.',receipt,a.life)).toBe('blocked');expect(a.check).toHaveBeenCalledOnce();expect(a.onChecked).not.toHaveBeenCalled();
  const b=fixture();b.check.mockResolvedValueOnce(true).mockResolvedValueOnce(false);expect(await b.boundary.checkFinal(raw,'Help.',receipt,b.life)).toBe('blocked');expect(b.check).toHaveBeenCalledTimes(2);expect(b.onChecked).not.toHaveBeenCalled();
 });
 it.each(['consent','capture','close'] as const)('aborts a pending original local checker immediately on %s and suppresses final evidence',async cause=>{
  const f=fixture();let done!:(value:boolean)=>void;f.check.mockImplementationOnce(()=>new Promise(resolve=>{done=resolve;}));const pending=f.boundary.checkFinal(raw,'Help.',receipt,f.life);await vi.waitFor(()=>expect(f.check).toHaveBeenCalledOnce());
  if(cause==='consent')f.consent.abort();else if(cause==='capture')f.capture.abort();else f.boundary.close();
  expect(await pending).toBe('blocked');expect(f.check.mock.calls[0]![3].aborted).toBe(true);done(true);await Promise.resolve();expect(f.check).toHaveBeenCalledOnce();expect(f.onChecked).not.toHaveBeenCalled();
 });
 it('rechecks authority before normalized and after both, handles timeout/failure without retention, and refuses parallel receipts',async()=>{
  const f=fixture();f.check.mockImplementationOnce(async()=>{f.stale();return true;});expect(await f.boundary.checkFinal(raw,'Help.',receipt,f.life)).toBe('blocked');expect(f.check).toHaveBeenCalledOnce();
  const g=fixture();g.check.mockResolvedValueOnce(true).mockImplementationOnce(async()=>{g.authorize.mockReturnValue(false);return true;});expect(await g.boundary.checkFinal(raw,'Help.',receipt,g.life)).toBe('blocked');expect(g.onChecked).not.toHaveBeenCalled();
  const fail=fixture();fail.check.mockRejectedValueOnce(new Error('checker'));expect(await fail.boundary.checkFinal(raw,'Help.',receipt,fail.life)).toBe('blocked');expect(fail.onChecked).not.toHaveBeenCalled();
  const captureRevoked=fixture();const proxy=new Proxy(raw,{ownKeys(target){captureRevoked.consent.abort();return Reflect.ownKeys(target);}});expect(await captureRevoked.boundary.checkFinal(proxy,'Help.',receipt,captureRevoked.life)).toBe('blocked');expect(captureRevoked.check).not.toHaveBeenCalled();
  const eventFailure=fixture();vi.spyOn(eventFailure.capture.signal,'addEventListener').mockImplementationOnce(()=>{throw Error('listener');});expect(await eventFailure.boundary.checkFinal(raw,'Help.',receipt,eventFailure.life)).toBe('blocked');expect(eventFailure.check).not.toHaveBeenCalled();
  const thrown=fixture();thrown.authorize.mockImplementation(()=>{throw Error('authority');});expect(await thrown.boundary.checkFinal(raw,'Help.',receipt,thrown.life)).toBe('blocked');expect(thrown.check).not.toHaveBeenCalled();
  const synchronous=fixture();synchronous.check.mockImplementation(()=>{throw Error('synchronous checker');});expect(await synchronous.boundary.checkFinal(raw,'Help.',receipt,synchronous.life)).toBe('blocked');
  const reentrant=fixture();reentrant.authorize.mockImplementationOnce(()=>true).mockImplementationOnce(()=>true).mockImplementationOnce(()=>{reentrant.consent.abort();return true;});expect(await reentrant.boundary.checkFinal(raw,'Help.',receipt,reentrant.life)).toBe('blocked');expect(reentrant.check).not.toHaveBeenCalled();
  const revokedOnOutcome=fixture();revokedOnOutcome.onChecked.mockImplementationOnce(()=>revokedOnOutcome.consent.abort());expect(await revokedOnOutcome.boundary.checkFinal(raw,'Help.',receipt,revokedOnOutcome.life)).toBe('blocked');
  const notified=fixture();notified.onChecked.mockImplementationOnce(()=>{throw Error('notification');});expect(await notified.boundary.checkFinal(raw,'Help.',receipt,notified.life)).toBe('blocked');
  const other=fixture();let finish!: (value:boolean)=>void;other.check.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));const p=other.boundary.checkFinal(raw,'Help.',receipt,other.life);expect(await other.boundary.checkFinal(raw,'Help.',{...receipt,captureRevision:3},other.life)).toBe('blocked');finish(true);expect(await p).toBe('checked');
  vi.useFakeTimers();try{const timed=fixture();timed.check.mockImplementationOnce(()=>new Promise(()=>{}));const p=timed.boundary.checkFinal(raw,'Help.',receipt,timed.life);await vi.advanceTimersByTimeAsync(1000);expect(await p).toBe('blocked');expect(timed.check.mock.calls[0]![3].aborted).toBe(true);expect(timed.onChecked).not.toHaveBeenCalled();}finally{vi.useRealTimers();}
 });
});
