import {benchmark,Twin} from '../web/engine.js';
import {writeFileSync} from 'node:fs';
const compare=benchmark(360,42);const t=new Twin(42);for(let i=0;i<360;i++)t.step();
const data={model:'deterministic discrete grid simulation',seed:42,steps:360,notProductionBenchmark:true,comparison:compare,acceptance:{collisions:t.collisions,uniqueFinalCells:new Set(t.robots.map(r=>r.x+','+r.z)).size,units:t.robots.length,stockBounds:t.stock.every(s=>s.count>=0&&s.count<=s.capacity&&s.reserveOut<=s.count&&s.reserveIn+s.count<=s.capacity),completed:t.completed}};
console.log(JSON.stringify(data,null,2));writeFileSync('web/assets/validation.json',JSON.stringify(data,null,2));
