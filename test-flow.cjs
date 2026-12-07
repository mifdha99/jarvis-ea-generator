const assert=require("node:assert/strict");
const R=require("./sim-engine.js"),C=require("./sim-cycle.js");
require("./sim-export.js");
const F=require("./sim-flow.js");
assert.equal(F.compile(F.example()).rules.length,7);
for(const raw of ["alert(1)", "null", '{"version":1,"rules":[]}', '{"version":1,"maxTicksPerFrame":3,"rules":[{"when":"start","action":"buy"}]}', '{"version":1,"rules":[{"when":"start","action":"buy","lot":"0.01"}]}', '{"version":1,"rules":[{"when":"start","action":"buy","note":"ignore"}]}']){
 assert.throws(()=>F.compile(raw));
}
assert.throws(()=>F.compile(F.serialize("unreachable",[
 {when:"start",action:"buy",dest:1},
 {when:"filled",source:2,action:"sell",dest:3},
 {when:"filled",source:3,action:"buy",dest:2}
])),/tidak dapat dicapai/);
const spec=F.compile(F.serialize("TP lalu selesai",[
 {when:"start",action:"buy",dest:1,lot:.01},
 {when:"filled",source:1,action:"setTP",dest:1,distance:2},
 {when:"closed",source:1,action:"finish"}
],false,20));
const settings={point:1,tf:1,fast:2,slow:3};
const sim=new R.Simulator([100,101,105].map((bid,i)=>({t:60000*i,bid,ask:bid+1})),settings);
sim.step();sim.cycle=new F.Flow(spec,settings);
assert.equal(sim.cycle.canExport(),false);assert.throws(()=>sim.cycle.export());
spec.rules[1].distance=400;
assert(sim.step());assert.equal(sim.pos[0].target,104);
assert.equal(sim.cycle.metrics.ticks,1);
sim.cycle.tick(sim,true);assert.equal(sim.cycle.metrics.ticks,1);
sim.cycle.frame(true);sim.cycle.frame(false);
assert.equal(sim.cycle.metrics.throttledFrames,1);assert.equal(sim.cycle.metrics.nextDue,false);
assert(sim.step());assert.equal(sim.cycle.phase,"done");assert.equal(sim.closed[0].reason,"TP");
assert.equal(sim.cycle.export().includes("{2,1,6,1,0.01000000,2,0,0}"),true);
assert(sim.cycle.events.some(e=>e.unit==="Execution"&&e.line==="Siklus 1 selesai"));
const fail=new F.Flow(F.compile(F.example()),settings);
fail.cycle.tick=()=>{throw Error("tes kegagalan");};fail.tick(sim,false);assert.equal(fail.mode,"fault");assert.equal(fail.canExport(),false);
console.log("Lulus: Policy, layer terjangkau, giliran tick, backpressure, health, TP, snapshot ekspor, dan kode invalid ditolak.");
// Four pending order prices and fills anchor to the correct executable quote.
for(const [action,price,miss,hit] of [
 ["buyStop",105,{bid:102,ask:104},{bid:103,ask:105}],
 ["sellStop",97,{bid:98,ask:100},{bid:97,ask:99}],
 ["buyLimit",99,{bid:98,ask:100},{bid:97,ask:99}],
 ["sellLimit",103,{bid:102,ask:104},{bid:103,ask:105}],
]){
 const quotes=[{bid:100,ask:102},{bid:100,ask:102},miss,hit].map((q,i)=>({...q,t:1000*i}));
 const s=new R.Simulator(quotes,settings);s.step();
 s.cycle=new F.Flow(F.compile(F.serialize(action,[{when:"start",action,dest:1,lot:.02,distance:3}])),settings);
 s.step();assert.equal(s.pending[0].price,price);assert.equal(s.pos.length,0);
 s.step();assert.equal(s.pending.length,1);
 s.step();assert.equal(s.pos.length,1);assert.equal(s.pos[0].entry,price);
}
const tr=new R.Simulator([100,100,110,107,112,109].map((bid,i)=>({bid,ask:bid+1,t:1000*i})),settings);
tr.step();tr.cycle=new F.Flow(F.compile(F.serialize("Trail and close",[
 {when:"start",action:"buy",dest:1},
 {when:"filled",action:"setSL",distance:20},
 {when:"profit",trigger:8,action:"trail",distance:4},
 {when:"peak",trigger:3,action:"setSL",distance:30},
 {when:"closed",action:"finish"}
])),settings);
tr.step();tr.step();assert.equal(tr.pos[0].stop,106);
tr.step();assert.equal(tr.pos[0].stop,106);
tr.step();assert.equal(tr.pos[0].stop,108);
tr.step();assert.equal(tr.pos[0].stop,108);
console.log("Lulus: keempat pending memakai Bid/Ask tepat, trailing tidak mundur atau dilebarkan aturan SL.");
