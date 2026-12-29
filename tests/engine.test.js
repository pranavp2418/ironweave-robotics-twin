import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Twin,astar,benchmark,mechanical,optimizeDesign,DOCKS,RACKS,COLS,ROWS,key,same} from '../web/engine.js';
test('A* traverses only passable adjacent cells and reaches target',()=>{let start=DOCKS[0],goal=DOCKS[2],path=astar(start,goal,RACKS);assert(path.length>0);let last=start;for(const p of path){assert(!RACKS.has(key(p.x,p.z)));assert.equal(Math.abs(p.x-last.x)+Math.abs(p.z-last.z),1);last=p;}assert(same(last,goal));assert.equal(astar(start,goal,new Set([...RACKS,key(goal.x,goal.z)])),null);});
test('deterministic same-seed benchmark',()=>assert.deepEqual(benchmark(360,42),benchmark(360,42)));
test('fulfillment, stock bounds, no cell collision or swap across 5 seeded 600-step runs',()=>{
 for(let seed of [1,17,42,101,2027]){const t=new Twin(seed);for(let i=0;i<600;i++){const prev=t.robots.map(r=>key(r.x,r.z));t.step();const pos=t.robots.map(r=>key(r.x,r.z));assert.equal(new Set(pos).size,pos.length);for(let j=0;j<pos.length;j++){assert(!RACKS.has(pos[j]));for(let k=j+1;k<pos.length;k++)assert(!(prev[j]===pos[k]&&prev[k]===pos[j]&&pos[j]!==prev[j]));}assert(t.stock.every(s=>s.count>=0&&s.count<=s.capacity&&s.reserveIn+s.count<=s.capacity&&s.reserveOut<=s.count&&s.reserveOut>=0&&s.reserveIn>=0));}
 assert(t.completed>0);assert.equal(t.collisions,0);}});
test('latched robot fault inhibits motion, retains mission, recovers without duplicating stock',()=>{const t=new Twin();for(let i=0;i<8;i++)t.step();const r=t.robots.find(r=>r.task);let id=r.task.id,p=key(r.x,r.z);assert(t.inject(r.id,'COMM_TIMEOUT'));for(let i=0;i<25;i++)t.step();assert.equal(key(r.x,r.z),p);assert.equal(r.task.id,id);assert(t.repair(r.id));for(let i=0;i<200;i++)t.step();assert.equal(t.done.filter(x=>x.id===id).length,1);});
test('fleet emergency stop latches and all positions hold until release',()=>{const t=new Twin();for(let i=0;i<5;i++)t.step();const p=t.robots.map(r=>key(r.x,r.z));t.emergency();for(let i=0;i<20;i++)t.step();assert.deepEqual(t.robots.map(r=>key(r.x,r.z)),p);assert(t.estop);t.release();for(let i=0;i<5;i++)t.step();assert.notDeepEqual(t.robots.map(r=>key(r.x,r.z)),p);});
test('dynamic aisle exclusion replans and remains unoccupied',()=>{const t=new Twin();assert(t.toggleBlock(8,7,true));for(let i=0;i<250;i++){t.step();assert(t.robots.every(r=>key(r.x,r.z)!=='8,7'));}assert(t.completed>10);assert.equal(t.collisions,0);});
test('service upgrade reserves idle robot and releases validated version',()=>{const t=new Twin();assert(t.maintenance('IW-01'));for(let i=0;i<5;i++){t.step();assert.equal(t.robots[0].task,null);}t.step();assert.equal(t.robots[0].version,'2.5.0');});
test('inventory conservation incl. inbound and outbound work',()=>{const t=new Twin();const init=t.stock.reduce((n,s)=>n+s.count,0);for(let i=0;i<350;i++)t.step();const completedPut=t.done.filter(o=>o.type==='PUTAWAY').length;const allPicked=t.done.filter(o=>o.type==='PICK').length+t.tasks.filter(o=>o.type==='PICK'&&o.picked&&o.state!=='COMPLETE').length;assert.equal(t.stock.reduce((n,s)=>n+s.count,0),init+completedPut-allPicked);});
test('mechanical envelope reacts to inputs and flags excessive design load',()=>{const n=mechanical(),heavy=mechanical({payload:80,speed:1.8});assert(n.allOK);assert(heavy.torque>n.torque);assert(heavy.stop>n.stop);assert(!heavy.allOK);});
test('validated design envelope gates new missions by rated payload',()=>{const t=new Twin();assert(t.applyProfile({capacity:20,speed:.6}));for(let i=0;i<80;i++)t.step();assert(t.robots.every(r=>!r.task||r.task.kg<=20));assert(t.done.every(o=>o.kg<=20));assert(!t.applyProfile({capacity:80,speed:1.5}));});

test('CAD auto-size searches feasible constrained designs and rejects over-limit payload',()=>{
 const r=optimizeDesign({payload:32,speed:1.2,accel:.65,grade:.015});
 assert(r.evaluated>1000&&r.feasible>0&&r.best.model.allOK);assert(r.best.params.speed<=1.2);
 assert.equal(optimizeDesign({payload:80,speed:1.2,accel:.65,grade:.015}).best,null);
});
test('live CAD variant exports well-formed binary STL without datum floor',async()=>{
 const {Scene}=await import('../web/scene.js');const p={width:640,length:820,radius:.09,payload:32};
 const a=Scene.prototype.exportSTL.call({cadMesh:Scene.prototype.cadMesh},p),v=new DataView(a);
 const n=v.getUint32(80,true);assert(n>100);assert.equal(a.byteLength,84+n*50);
});
