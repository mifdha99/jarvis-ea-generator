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
