// Renderer-local counts/timing only. No text, credentials or persistent metrics.
const hosts=new Map(),listeners=new Map();
const keyFor=(host,thread)=>JSON.stringify([host,thread]);
const validCount=n=>Number.isFinite(n)&&n>=0;
const toolTypes=new Set(['commandExecution','fileChange','mcpToolCall','dynamicToolCall','webSearch','imageGeneration','collabAgentToolCall']);
const events=new Set(['turn/started','turn/completed','thread/status/changed','thread/tokenUsage/updated','thread/deleted','item/started','item/completed']);
function emit(host,thread){for(const callback of listeners.get(keyFor(host,thread))??[])callback();}
export function subscribeSpeed(host,thread,callback){
  const key=keyFor(host,thread),callbacks=listeners.get(key)??new Set();
  callbacks.add(callback);listeners.set(key,callbacks);
  return()=>{callbacks.delete(callback);if(!callbacks.size)listeners.delete(key);};
}
export function readSpeed(host,thread,turn){
  const state=hosts.get(host)?.get(thread);
  return state?.active&&state.hasTurnSample&&(turn==null||state.turn===turn)?state.speed:null;
}
function resetSegment(state,now){state.started=now;state.paused=0;state.blockedAt=state.tools.size?now:null;}
function elapsed(state,now){return state.started==null?null:Math.max(0,now-state.started-state.paused-(state.blockedAt==null?0:now-state.blockedAt))/1000;}
function weightedSpeed(samples){
  const seconds=samples.reduce((sum,sample)=>sum+sample.seconds,0);
  const output=samples.reduce((sum,sample)=>sum+sample.output,0);
  const rate=seconds>0?output/seconds:null;
  return rate!=null&&rate>0&&rate<1e6?Math.round(rate):null;
}
function publish(host,thread,state){
  const next=state.active&&state.hasTurnSample?weightedSpeed(state.samples):null;
  if(next!==state.speed){state.speed=next;emit(host,thread);}
}
export function observeMetric(host,method,params,now=performance.now()){
  if(method==='account/updated'||method==='account/login/completed'){
    const threads=hosts.get(host);hosts.delete(host);
    for(const thread of threads?.keys()??[])emit(host,thread);
    return;
  }
  const thread=params?.threadId;
  if(typeof host!=='string'||typeof thread!=='string'||!events.has(method)||!Number.isFinite(now))return;
  let threads=hosts.get(host);if(!threads){threads=new Map();hosts.set(host,threads);}
  if(method==='thread/deleted'){threads.delete(thread);emit(host,thread);return;}
  let state=threads.get(thread);
  if(!state){state={total:null,turn:null,active:false,hasTurnSample:false,started:null,paused:0,blockedAt:null,tools:new Set(),samples:[],speed:null};threads.set(thread,state);if(threads.size>256)threads.delete(threads.keys().next().value);}
  if(method==='turn/started'){
    const turn=params.turn?.id;if(typeof turn!=='string'||turn===state.turn)return;
    state.turn=turn;state.active=true;state.hasTurnSample=false;state.tools.clear();resetSegment(state,now);publish(host,thread,state);return;
  }
  if(method==='turn/completed'||method==='thread/status/changed'){
    if(method==='turn/completed'&&params.turn?.id!==state.turn)return;
    if(method==='thread/status/changed'&&params.status?.type!=='idle')return;
    state.active=false;state.hasTurnSample=false;state.tools.clear();state.started=null;state.blockedAt=null;publish(host,thread,state);return;
  }
  if(method==='item/started'||method==='item/completed'){
    const item=params.item;
    if(!state.active||params.turnId!==state.turn||!toolTypes.has(item?.type)||typeof item.id!=='string')return;
    if(method==='item/started'){
      if(!state.tools.size)state.blockedAt=now;
      state.tools.add(item.id);
    }else if(state.tools.delete(item.id)&&!state.tools.size){
      state.paused+=Math.max(0,now-state.blockedAt);state.blockedAt=null;
    }
    return;
  }
  const total=params.tokenUsage?.total?.outputTokens,last=params.tokenUsage?.last?.outputTokens;
  if(!validCount(total)||total===state.total)return;
  if(state.total!=null&&total<state.total){
    state.total=total;state.samples=[];state.hasTurnSample=false;resetSegment(state,state.active?now:null);publish(host,thread,state);return;
  }
  state.total=total;
  const seconds=elapsed(state,now);
  // Include prefill/first-token waiting, unlike the former first/last-delta timer.
  // Tool intervals are excluded as a union, so parallel tools aren't subtracted twice.
  // A mid-response attach has no known start and cannot fabricate throughput.
  if(state.active&&!state.tools.size&&validCount(last)&&last>0&&seconds>=.25){
    state.samples.push({output:last,seconds});state.samples=state.samples.slice(-10);state.hasTurnSample=true;
  }
  resetSegment(state,state.active?now:null);publish(host,thread,state);
}

// Some macOS sessions deliver usage through the composer store alone.
// Keep this clock local to one mounted chat. Intervals include any tool waits
// the renderer could not observe. Never count a cached value as new output.
export function createSnapshotSpeed(){
  let turn=null, started=null, total=null, samples=[], wasIdle=false;
  return (active,turnId,count,last,now=performance.now())=>{
    if(!active || !turnId){
      wasIdle=active===false;
      turn=null;started=null;total=null;samples=[];
      return null;
    }
    if(turn!==turnId){
      turn=turnId;
      started=wasIdle?now:null;
      total=validCount(count)?count:null;
      wasIdle=false;samples=[];
      return null;
    }
    if(!validCount(count)||total===count)return weightedSpeed(samples);
    const previous=total, seconds=started==null?0:(now-started)/1000;
    total=count;started=now;
    if(previous!=null && count<previous){samples=[];return null;}
    if(seconds>=.25 && validCount(last) && last>0 && last<=count){
      samples.push({output:last,seconds});samples=samples.slice(-10);
    }
    return weightedSpeed(samples);
  };
}

// macOS can stream visible output well before the first usable count. This
// provisional rate is independent of the history of measured token counts.
const streams=new Map();
const streamKey=(host,thread,turn)=>JSON.stringify([host,thread,turn]);
export function subscribeEarlySpeed(host,thread,turn,callback){
  const key=streamKey(host,thread,turn);
  const callbacks=streams.get(key)??new Set();
  let item, start, previous, published, bytes;
  function sample(id,size,now){
    // Exclude the first batch (unknown start), gaps and other message items.
    if(id!==item||now<previous||now-previous>1200){
      item=id;start=previous=published=now;bytes=0;
      return;
    }
    previous=now;
    bytes+=size;
    if(now-published<250)return;
    const rate=Math.round((bytes/4)*1000/(now-start));
    if(rate>0){published=now;callback(rate);}
  }
  callbacks.add(sample);
  streams.set(key,callbacks);
  return ()=>{callbacks.delete(sample);if(!callbacks.size)streams.delete(key);};
}
export function observeStreamSize(host,thread,turn,item,size,now=performance.now()){
  if(!item||!Number.isSafeInteger(size)||size<=0||!Number.isFinite(now))return;
  const callbacks=streams.get(streamKey(host,thread,turn));
  if(callbacks)for(const sample of callbacks)sample(item,size,now);
}
