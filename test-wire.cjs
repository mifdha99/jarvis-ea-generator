const assert=require("node:assert/strict");
const R=require("./sim-engine.js");require("./sim-cycle.js");require("./sim-export.js");
const F=require("./sim-flow.js"),W=require("./sim-wire.js");
const rule=(action,when,dest=1,distance=0,trigger=0)=>({action,when,source:1,dest,distance,trigger,lot:.01,gate:"any"});
let g={...W.empty(),nodes:[
 {id:"n1",r:rule("buy","start"),from:null},
 {id:"n2",r:rule("setTP","filled",1,20),from:null},
 {id:"n3",r:rule("setSL","filled",1,10),from:null},
 {id:"n4",r:rule("sellStop","adverse",2,3,5),from:null},
 {id:"n5",r:rule("finish","tp"),from:null}
]};
assert.throws(()=>W.compile(g),/belum terhubung/);
assert.throws(()=>W.connect(g,"start","n2"),/sambungkan ke BUY/);
g=W.connect(g,"start","n1");
g=W.connect(g,"n1","n2");g=W.connect(g,"n1","n3");g=W.connect(g,"n1","n4");g=W.connect(g,"n1","n5");
assert.throws(()=>W.connect(g,"n4","n1"),/melingkar/);
const cfg={point:1,tf:1,fast:2,slow:3};
const run=(graph,prices)=>{
 const s=new R.Simulator(prices.map((bid,i)=>({bid,ask:bid+1,t:i*1000})),cfg);s.step();
 s.cycle=new F.Flow(W.compile(graph),cfg);return s;
};
const s=run(g,[100,100,96,95,93,122]);
s.step();assert.equal(s.pos[0].entry,101);assert.equal(s.pos[0].target,121);assert.equal(s.pos[0].stop,91);
s.step();assert.equal(s.pending[0].price,93);assert.equal(s.pos.length,1);
s.step();assert.equal(s.pending.length,1);
s.step();assert.equal(s.pos[1].entry,93);assert.equal(s.pos[1].type,"sellStop");
s.step();assert.equal(s.pos.length,0);assert.equal(s.cycle.phase,"done");assert.deepEqual(s.closed.map(x=>x.reason),["TP","Akhir siklus"]);
assert(s.cycle.export().includes("int wireParent[]={0,1,1,1,1};"));
assert(s.cycle.export().includes("layers[n].owner!=wireParent[i]"));

const alt={...W.empty(),nodes:[
 {id:"n1",from:"start",r:rule("buy","start")},
 {id:"n2",from:"start",r:rule("sell","up")},
 {id:"n3",from:"n2",r:rule("setTP","filled",1,10)}]};
const a=run(alt,[90,100,101]);a.step();
assert.equal(a.pos[0].type,"buy");assert.equal(a.pos[0].target,null,"TP wired to competing SELL block must not affect BUY in same layer");
assert.equal(W.compile(W.connect(alt,"n1","n3")).rules[2].parent,1);
assert.equal(W.compile(W.importRules(F.compile(F.example()))).rules.length,7);
console.log("Lulus: kabel wajib dan bebas loop, BUY → TP/SL, BUY melawan → SELL STOP, kabel salah cabang tidak menjalankan aturan, selesai dan .mq5 menyimpan kabel.");
