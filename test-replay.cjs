const assert=require("node:assert/strict");
const {Simulator,parseCSV,demo,config}=require("./sim-engine.js");
const tr=(p,s=.1)=>p.map((bid,j)=>({t:Date.UTC(2026,0,1)+j*60000,bid,ask:bid+s}));
const opts=(type,extra={})=>({type,lot:1,sl:0,tp:0,trail:0,start:0,...extra});
const closeNear=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+" vs "+b);
function setup(prices,extra={}){
 const s=new Simulator(tr(prices),{tf:1,fast:2,slow:4,point:.1,contract:10,...extra});s.step();return s;
}
let s=setup([100,102,101],{fee:2});s.submit(opts("buy",{tp:10}));s.step();
assert.equal(s.closed[0].reason,"TP");closeNear(s.closed[0].entry,100.1);closeNear(s.closed[0].profit,17);
s=setup([100,98,100],{slip:2});s.submit(opts("sell",{tp:10}));s.step();closeNear(s.closed[0].entry,99.8);closeNear(s.closed[0].exit,98.1);
s=setup([100,102,101.5,101.9,100.5]);s.submit(opts("buy",{sl:10,trail:10,start:10}));
s.step();closeNear(s.pos[0].stop,101);s.step();closeNear(s.pos[0].stop,101);s.step();closeNear(s.pos[0].stop,101);s.step();assert.equal(s.closed[0].reason,"SL");closeNear(s.closed[0].exit,100.5);
s=setup([100,98,98.4,98.1,99.5]);s.submit(opts("sell",{sl:10,trail:10,start:10}));
s.step();closeNear(s.pos[0].stop,99.1);s.step();closeNear(s.pos[0].stop,99.1);s.step();closeNear(s.pos[0].stop,99.1);s.step();assert.equal(s.closed[0].reason,"SL");closeNear(s.closed[0].exit,99.6);
for(const [type,price,next] of [["buyStop",101,102],["sellStop",99,98],["buyLimit",99,98],["sellLimit",101,102]]){
 s=setup([100,next]);s.submit(opts(type,{price}));assert.equal(s.pending.length,1);s.step();assert.equal(s.pos.length,1);assert.equal(s.pending.length,0);
 closeNear(s.pos[0].entry,next+(/^buy/.test(type)?.1:0));}
s=setup([100,101]);assert.throws(()=>s.submit(opts("buyStop",{price:99})),/Harga pending/);
assert.throws(()=>s.submit(opts("buy",{sl:1})),/SL/);assert.equal(s.pos.length,0);
const pending=s.submit(opts("buyStop",{price:105}));s.cancel(pending);assert.equal(s.pending.length,0);
const man=s.submit(opts("buy"));s.edit(man,99,103,5,4);assert.equal(s.pos[0].stop,99);s.close(man);assert.equal(s.closed.length,1);
s=setup([100,101,102,103,104,105,106]);s.auto=true;
s.rules=[{...opts("buy",{trail:5,start:1}),id:17,enabled:true,when:"up",offset:10}];
for(let i=0;i<3;i++){s.step();assert.equal(s.pos.length,0);}
s.step();assert.equal(s.pos[0].rule,17);closeNear(s.pos[0].entry,104.1);s.step();s.step();assert.equal(s.pos.length,1);assert.equal(s.step(),false);
assert.equal(parseCSV("time,bid,ask\n2026-12-01 12:00:00,1.23,1.25\n2026-12-01 12:00:01,1.24,1.27").rows.length,2);
const z=parseCSV("<DATE>\t<TIME>\t<BID>\t<ASK>\t<FLAGS>\n2026.12.01\t12:00:00.110\t1.23\t1.25\t6\n2026.12.01\t12:00:00.120\t1.24\t\t2");
assert.equal(z.rows[1].ask,1.25);assert.equal(z.rows[1].t-z.rows[0].t,10);
assert.throws(()=>parseCSV("time,bid,ask\n2026-01-01,1,2\n2025-01-01,1,2"));
assert.equal(demo().length,3500);assert.throws(()=>config({fast:25,slow:21}));
console.log("Lulus: market BUY/SELL, gap/slippage, TP/SL, trailing dua arah, 4 tipe pending, edit/batal, aturan candle tertutup, dan CSV/TSV.");
