/** Explicit local advisory checking, never part of ordinary voice routing. */
export type ExactFinalReceipt=Readonly<{source:'local'|'remote';sessionId:string;captureRevision:number}>;
export type ExactFinalScope=Readonly<ExactFinalReceipt&{consentRevision:string}>;
export type ExactFinalLife=Readonly<{signal:AbortSignal;isCurrent:()=>boolean}>;
export type ExactFinalPorts=Readonly<{
 /** Trusted host independently authorizes the exact source, receipt and consent. */
 authorize(scope:ExactFinalScope):boolean;
 /** Trusted local checker; independently inspect exact supplied bytes, use no
  * persistence/network/logging, and promptly relinquish text on abort. */
 check(stage:'original'|'normalized',text:string,scope:ExactFinalScope,signal:AbortSignal):Promise<boolean>;
 /** Metadata-only advisory outcome; no intent or delivery authority. */
 onChecked?(scope:ExactFinalScope):void;
}>;
export interface EphemeralExactFinalBoundary {
 checkFinal(result:unknown,normalized:string,receipt:ExactFinalReceipt,life:ExactFinalLife):Promise<'checked'|'blocked'>;
 close():void;
}
interface ExactFinalPolicy {readonly source:'local'|'remote';readonly consentRevision:string;readonly consentSignal:AbortSignal;readonly maxUnits:number;readonly operationMs:number}
const knownBoundaries=new WeakSet<EphemeralExactFinalBoundary>();
/** Only package-created controller handles can receive raw recorder output. */
export function isEphemeralExactFinalBoundary(value:unknown):value is EphemeralExactFinalBoundary{return typeof value==='object'&&value!==null&&knownBoundaries.has(value as EphemeralExactFinalBoundary);}
const blocked=()=>Promise.resolve('blocked' as const);
const bounded=(v:unknown,max:number):v is string=>typeof v==='string'&&v.length>0&&v.length<=max;
function capture(result:unknown,normalized:unknown,maxUnits:number):{original:string;normalized:string}|undefined{
 try{
  if(!result||typeof result!=='object'||Array.isArray(result)||!bounded(normalized,maxUnits))return;
  // Capture own data fields only; no getters while admitting raw bytes.
  const fields=Object.getOwnPropertyDescriptors(result);
  const read=(key:string):unknown=>{const field=fields[key];if(field&&!('value' in field))throw TypeError();return field?.value;};
  const transcript=read('transcript'),text=read('text'),partial=read('partial'),isFinal=read('isFinal');
  if(isFinal!==true||(transcript!==undefined&&typeof transcript!=='string')||(text!==undefined&&typeof text!=='string')||
     (transcript!==undefined&&text!==undefined&&transcript!==text)||(partial!==undefined&&(typeof partial!=='string'||partial.length!==0)))return;
  const original=transcript??text;
  if(!bounded(original,maxUnits)||original.replace(/\s+/g,' ').trim()!==normalized)return;
  return {original,normalized};
 }catch{return;}
}
/** One explicitly consent-scoped local checker, with no raw text in the store,
 * result, log or callback outcome. Text is retained only until each independent
 * checker is invoked; cancellation clears owned references and drops results.
 * Immutable JS strings cannot be physically scrubbed after trusted checker
 * delivery; trusted local ports must relinquish their own copies on abort. */
export function createEphemeralExactFinalBoundary(policy:ExactFinalPolicy,ports:ExactFinalPorts):EphemeralExactFinalBoundary{
 const {source,consentRevision,consentSignal,maxUnits,operationMs}=policy;
 if((source!=='local'&&source!=='remote')||!bounded(consentRevision,128)||!(consentSignal instanceof AbortSignal)||
    !Number.isSafeInteger(maxUnits)||maxUnits<1||maxUnits>4096||!Number.isSafeInteger(operationMs)||operationMs<1||operationMs>5000||
    typeof ports.authorize!=='function'||typeof ports.check!=='function'||(ports.onChecked!==undefined&&typeof ports.onChecked!=='function'))throw TypeError('Invalid ephemeral final-check configuration');
 const {authorize,check,onChecked}=ports;
 let closed=false,lastRevision=-1,active:{cancel:()=>void}|undefined;
 const close=()=>{if(closed)return;closed=true;lastRevision=-1;active?.cancel();consentSignal.removeEventListener('abort',close);};
 consentSignal.addEventListener('abort',close,{once:true});if(consentSignal.aborted)close();
 const current=(scope:ExactFinalScope,life:ExactFinalLife)=>{
  const live=()=>!closed&&!consentSignal.aborted&&!life.signal.aborted&&life.isCurrent()===true;
  try{return live()&&authorize(scope)===true&&live();}catch{return false;}
 };
 function checkFinal(result:unknown,normalized:string,receipt:ExactFinalReceipt,life:ExactFinalLife):Promise<'checked'|'blocked'>{
  if(closed||active||!receipt||receipt.source!==source||!bounded(receipt.sessionId,128)||!Number.isSafeInteger(receipt.captureRevision)||receipt.captureRevision<=lastRevision||
    !life||!(life.signal instanceof AbortSignal)||typeof life.isCurrent!=='function')return blocked();
  const scope=Object.freeze({source,sessionId:receipt.sessionId,captureRevision:receipt.captureRevision,consentRevision});
  if(!current(scope,life))return blocked();
  const strings=capture(result,normalized,maxUnits);if(!strings)return blocked();
  if(!current(scope,life)){strings.original='';strings.normalized='';return blocked();}
  lastRevision=scope.captureRevision;
  return execute(strings,scope,life);
 }
 function execute(strings:{original:string;normalized:string},scope:ExactFinalScope,life:ExactFinalLife):Promise<'checked'|'blocked'>{
  const controller=new AbortController();let original:string|undefined=strings.original,normalized:string|undefined=strings.normalized;
  // No raw parameter is retained by subsequent asynchronous continuations.
  strings.original='';strings.normalized='';
  let done=false,timer:ReturnType<typeof setTimeout>|undefined,resolve!: (value:'checked'|'blocked')=>void;
  const outcome=new Promise<'checked'|'blocked'>(r=>{resolve=r;});
  const finish=(value:'checked'|'blocked')=>{
   if(done)return;done=true;original=undefined;normalized=undefined;clearTimeout(timer);life.signal.removeEventListener('abort',cancel);
   if(value==='blocked')controller.abort();active=undefined;resolve(value);
  };
  const cancel=()=>finish('blocked');const job={cancel};active=job;
  try{life.signal.addEventListener('abort',cancel,{once:true});timer=setTimeout(cancel,operationMs);}catch{cancel();return outcome;}
  const admitted=()=>!done&&current(scope,life);
  // The text argument leaves this synchronous frame immediately. The checker
  // is the only external recipient; the async continuation contains no text.
  const invoke=(stage:'original'|'normalized')=>{
   const text=stage==='original'?original:normalized;
   if(stage==='original')original=undefined;else normalized=undefined;
   if(text===undefined||!admitted())return Promise.resolve(false);
   try{return Promise.resolve(check(stage,text,scope,controller.signal));}catch{return Promise.resolve(false);}
  };
  void (async()=>{
   try{
    if(!admitted()||await invoke('original')!==true||!admitted()||await invoke('normalized')!==true||!admitted()){cancel();return;}
    onChecked?.(scope);if(!admitted()){cancel();return;}finish('checked');
   }catch{cancel();}
  })();
  return outcome;
 }
 const boundary=Object.freeze({checkFinal,close});knownBoundaries.add(boundary);return boundary;
}
