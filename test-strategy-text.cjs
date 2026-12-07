const assert=require("node:assert/strict");
const R=require("./sim-engine.js"),C=require("./sim-cycle.js"),P=require("./sim-plan.js"),T=require("./sim-text.js");
const parsed=text=>{const r=T.parse(text);assert.deepEqual(r.errors,[],text+" "+r.errors.join(" | "));return r.plan;};
const p=parsed(T.example);
assert.equal(p.when,"up");assert.equal(p.tp,300);assert.equal(p.sl,350);assert.equal(p.follow,"pause");assert.equal(p.trigger,200);
const sell=parsed("Kalau trend turun, jual 0.02 lot; Jika Sell aktif, TP 200 points dan SL 350 poin; jika harga naik 100 poin dari entry, tutup siklus");
assert.equal(sell.type,"sell");assert.equal(sell.when,"down");assert.equal(sell.follow,"finish");
const two=parsed("Jika tren naik maka Buy 0,01 lot. Jika Buy aktif, TP 300 poin dan SL 350 poin. Jika harga mundur 100 poin dari puncak profit maka trailing SL 50 poin. Jika harga turun 200 poin dari entry dan trailing belum aktif, maka Buy Stop 400 poin 0,02 lot.");
const twoRules=P.rules(two);
assert(twoRules.some(r=>r.when==="peak"&&r.action==="trail"&&r.distance===50));
assert(twoRules.some(r=>r.when==="adverse"&&r.action==="buyStop"&&r.gate==="off"&&r.distance===400&&r.lot===.02));
const start=parsed("Buy 0,01 lot. TP 100 poin. SL tetap 350 poin. Trailing SL 50 poin mulai saat profit 75 poin.");
assert.equal(start.activation,75);assert.equal(start.sl,350);
for(const line of ["Buy 0.01 lot; TP 100/200 poin","Buy 0.01 lot; gunakan martingale","Buy -0.01 lot","Buy Stop","Sell Stop 400 poin di atas Bid","Buy 0.01 lot; TP 200; TP 300","Jika tren naik Buy. Jika tren turun Sell."]){
 const bad=T.parse(line);assert(bad.errors.length>0&&!bad.plan,line);
}
const sim=new R.Simulator([100,104,108,112,116].map((bid,i)=>({t:i*60000,bid,ask:bid+1})),{point:1,tf:1,fast:2,slow:3});
sim.cycle=new C.Cycle(P.rules(parsed("Jika tren naik buy 0,01 lot. TP 2 poin dan SL 3 poin.")));
for(let i=0;i<3;i++)sim.step();
assert.equal(sim.pos.length,0);
sim.step();assert.equal(sim.pos[0].entry,113);assert.equal(sim.pos[0].target,115);
sim.step();assert.equal(sim.closed[0].reason,"TP");assert.equal(sim.cycle.phase,"done");
console.log("Lulus: bahasa Indonesia, desimal koma/titik, tren EMA, TP/SL, trailing, 2 cabang, pending, batas strategi, dan siklus sampai TP.");
