/* IRONWEAVE — deterministic warehouse fleet digital twin.
   All motion is simulation-only. State updates are transactional at grid boundaries. */
export const COLS=23, ROWS=15, CELL=1.25, DT=1;
export const key=(x,z)=>x+','+z;
export const same=(a,b)=>a.x===b.x&&a.z===b.z;
export const dist=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.z-b.z);
export const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
export const racks=[];
for(const x of [4,5,10,11,16,17])for(const z of [3,4,5,6,9,10,11,12])racks.push({x,z});
export const RACKS=new Set(racks.map(p=>key(p.x,p.z)));
export const DOCKS=[{x:1,z:4,label:'IN-01',kind:'in'},{x:1,z:10,label:'IN-02',kind:'in'},{x:21,z:4,label:'OUT-01',kind:'out'},{x:21,z:10,label:'OUT-02',kind:'out'}];
export const CHARGERS=Array.from({length:8},(_,i)=>({x:3+i*2,z:14,label:'CH-'+String(i+1).padStart(2,'0')}));
export const SLOTS=[];
for(const x of [3,6,9,12,15,18])for(const z of [3,5,9,11])SLOTS.push({x,z,id:'B'+String(SLOTS.length+1).padStart(2,'0'),sku:['CASE-A','CASE-B','CASE-C','CASE-D'][SLOTS.length%4]});
const neighbors=[{x:1,z:0},{x:-1,z:0},{x:0,z:1},{x:0,z:-1}];
export function astar(start,goal,blocked,traffic=new Map(),adaptive=true){
  if(same(start,goal))return [];
  if(blocked.has(key(goal.x,goal.z)))return null;
  const sk=key(start.x,start.z),gk=key(goal.x,goal.z);
  const open=[{...start,g:0,f:dist(start,goal)}],best=new Map([[sk,0]]),parent=new Map();
  while(open.length){
    open.sort((a,b)=>b.f-a.f||b.g-a.g);const p=open.pop(),pk=key(p.x,p.z);
    if(p.g!==best.get(pk))continue;
    if(pk===gk){const path=[];let k=gk;while(k!==sk){const [x,z]=k.split(',').map(Number);path.push({x,z});k=parent.get(k);}return path.reverse();}
    for(const d of neighbors){const n={x:p.x+d.x,z:p.z+d.z},nk=key(n.x,n.z);
      if(n.x<0||n.x>=COLS||n.z<0||n.z>=ROWS||blocked.has(nk))continue;
      const cost=p.g+1+(adaptive?Math.min(traffic.get(nk)||0,6)*.28:0);
      if(cost>=(best.get(nk)??Infinity))continue;
      best.set(nk,cost);parent.set(nk,pk);open.push({...n,g:cost,f:cost+dist(n,goal)});
    }
  }return null;
}
export function mechanical({payload=32,mass=58,radius=.12,accel=.65,speed=1.2,rolling=.025,grade=.015,width=.72,gear=12,eff=.82,batteryWh=960}={}){
  const total=mass+payload,g=9.81,force=total*(accel+g*(rolling+grade));
  const torque=force*radius/(2*gear*eff),wheelTorque=force*radius/2;
  const cruiseForce=total*g*(rolling+grade),power=(cruiseForce*speed/eff)+32;
  const stop=speed*.15+speed*speed/(2*.85),runtime=batteryWh*.8/power;
  const cog=(mass*.13+payload*.46)/total;
  const tipMargin=(width/2-.04)*g/(Math.max(.01,cog)*(accel+g*grade)),wheelRPM=speed/(2*Math.PI*radius)*60;
  return {total,force,torque,wheelTorque,power,stop,runtime,cog,tipMargin,wheelRPM,motorRPM:wheelRPM*gear,
    payloadOK:payload<=60,torqueOK:torque<=1.8,stopOK:stop<=1.2,allOK:payload<=60&&torque<=1.8&&stop<=1.2&&tipMargin>=1.5};
}
// Discrete design-space search, constrained by the first-order mechanical envelope.
export function optimizeDesign(request){
  let evaluated=0,feasible=0,best=null;
  for(const width of [600,640,680,720,760,800,840,880])for(const length of [740,820,920,1000,1080])
    for(const radius of [.09,.10,.11,.12,.13,.14,.15])for(const accel of [.35,.5,.65,.8])
      for(const speed of [.6,.8,1.0,1.2,1.4,1.6,1.8]){
        if(speed>request.speed+.001)continue;
        evaluated++;
        // packaging bound: wheel radius, battery and lift require chassis envelope.
        if(width<620+Math.max(0,request.payload-30)*2||length<780+Math.max(0,request.payload-30)*3)continue;
        const p={...request,width,length,radius,accel,speed},m=mechanical({...p,width:width/1000});
        if(!m.allOK)continue;feasible++;
        const score=width*length/1e6*3+m.torque*.55+m.power*.003+(request.speed-speed)*2+(request.accel-accel)**2;
        if(!best||score<best.score)best={params:p,model:m,score};
      }
  return {evaluated,feasible,best};
}
export class Twin{
  constructor(seed=42){this.seed=seed;this.reset(seed);}
  rand(){this.rng=(1664525*this.rng+1013904223)>>>0;return this.rng/4294967296;}
  reset(seed=this.seed){
    this.seed=seed;this.rng=seed>>>0;this.tick=0;this.nextId=1;this.events=[];this.tasks=[];this.done=[];
    this.robots=CHARGERS.map((p,i)=>({id:'IW-'+String(i+1).padStart(2,'0'),i,x:p.x,z:p.z,px:p.x,pz:p.z,heading:0,
      soc:78+Math.floor(this.rand()*20),temp:29+this.rand()*4,risk:0,state:'IDLE',task:null,path:[],target:null,hold:0,
      load:0,credit:0,wait:0,dist:0,energy:0,moved:0,working:0,idle:0,fault:null,version:'2.4.0',faultAt:0,history:[]}));
    this.stock=SLOTS.map(s=>({...s,count:6+Math.floor(this.rand()*9),capacity:24,reserveIn:0,reserveOut:0}));
    this.profile={capacity:60,speed:1.25};this.blocked=new Set();this.heat=new Map();this.estop=false;this.adaptive=true;this.arrival=7;this.scenario='normal';
    this.completed=0;this.totalGenerated=0;this.collisions=0;this.safetyStops=0;this.replans=0;this.totalWait=0;this.faults=0;
    this.history=[];this.logs=[];this.lastDecision=null;this.log('SYSTEM','Fleet initialized • 8 autonomous mobile robots');
    for(let i=0;i<12;i++)this.addTask();
  }
  log(type,message,robot=null){this.events.unshift({time:this.tick,type,message,robot});if(this.events.length>250)this.events.length=250;}
  addTask(forceType){
    const type=forceType||((this.rand()<.28)?'PUTAWAY':'PICK');
    const valid=this.stock.filter(s=>type==='PICK'?s.count-s.reserveOut>0:s.count+s.reserveIn<s.capacity);
    if(!valid.length)return null;
    const slot=valid[Math.floor(this.rand()*valid.length)], docks=DOCKS.filter(d=>d.kind===(type==='PICK'?'out':'in'));
    const dock=docks[Math.floor(this.rand()*docks.length)], id='WO-'+String(this.nextId++).padStart(4,'0');
    if(type==='PICK')slot.reserveOut++;else slot.reserveIn++;
    const task={id,type,slot:slot.id,sku:slot.sku,pick:type==='PICK'?{x:slot.x,z:slot.z}:dock,drop:type==='PICK'?dock:{x:slot.x,z:slot.z},
      state:'QUEUED',created:this.tick,assigned:null,finished:null,robot:null,priority:this.rand()<.21?2:1,kg:12+Math.floor(this.rand()*36)};
    this.tasks.push(task);this.totalGenerated++;return task;
  }
  setScenario(s){
    this.scenario=s;
    this.arrival=s==='surge'?3:s==='quiet'?14:7;
    if(s==='surge')for(let i=0;i<18;i++)this.addTask();
    if(s==='blocked')this.toggleBlock(8,7,true);
    if(s==='normal'){this.blocked.clear();}
    this.log('SCENARIO','Scenario: '+s.toUpperCase());
  }
  toggleBlock(x,z,active=!this.blocked.has(key(x,z))){
    const k=key(x,z);
    if(RACKS.has(k)||DOCKS.some(p=>same(p,{x,z}))||CHARGERS.some(p=>same(p,{x,z}))||SLOTS.some(p=>same(p,{x,z})))return false;
    if(active&&this.robots.some(r=>r.x===x&&r.z===z)){this.log('SAFETY','Cannot close an occupied cell');return false;}
    active?this.blocked.add(k):this.blocked.delete(k);
    for(const r of this.robots)r.path=[];
    this.log('SAFETY',active?'Safety exclusion enabled at '+k:'Safety exclusion cleared at '+k);return true;
  }
  emergency(){
    if(this.estop)return;
    this.estop=true;this.safetyStops++;for(const r of this.robots){r.px=r.x;r.pz=r.z;}
    this.log('CRITICAL','Emergency stop latched. Motion inhibited across entire fleet.');
  }
  release(){if(!this.estop)return;this.estop=false;this.log('SYSTEM','Operator reset acknowledged. Motion may resume.');}
  inject(id,kind='LIDAR_TIMEOUT'){
    const r=this.robots.find(r=>r.id===id);if(!r||r.fault)return false;
    r.fault={code:kind,previous:r.state,at:this.tick};r.faultAt=this.tick;r.state='FAULT';r.path=[];this.faults++;this.safetyStops++;
    r.px=r.x;r.pz=r.z;this.log('CRITICAL',id+' '+kind+' • drive inhibited; task held',id);return true;
  }
  repair(id){
    const r=this.robots.find(r=>r.id===id);
    if(!r?.fault)return false;
    if(this.estop){this.log('SAFETY','Release E-stop before local recovery');return false;}
    r.fault=null;r.state=r.task?(r.load?'TO_DROP':'TO_PICK'):'IDLE';r.path=[];r.target=r.task?(r.load?r.task.drop:r.task.pick):null;
    r.wait=0;r.temp=Math.min(r.temp,38);this.log('RECOVERY',id+' interlock reset; mission resumed',id);return true;
  }
  maintenance(id){
    const r=this.robots.find(r=>r.id===id);if(!r||r.task||r.state==='FAULT'||this.estop)return false;
    r.state='SERVICE';r.hold=5;r.target=null;r.path=[];this.log('SERVICE',id+' staged for firmware 2.5.0; 5s simulated dwell',id);return true;
  }
  currentBlock(r,includeRobots=true){
    const set=new Set([...RACKS,...this.blocked]);
    if(includeRobots)for(const o of this.robots)if(o!==r)set.add(key(o.x,o.z));
    return set;
  }
  cost(r,t){
    const travel=dist(r,t.pick)+dist(t.pick,t.drop);
    return travel+(this.adaptive?((100-r.soc)*.12 + r.risk*16 - t.priority*5 - Math.min(20,(this.tick-t.created)*.04)):0);
  }
  applyProfile(profile){
    if(!Number.isFinite(profile.capacity)||!Number.isFinite(profile.speed)||profile.capacity<0||profile.capacity>60||profile.speed<.4||profile.speed>1.8)return false;
    this.profile={capacity:profile.capacity,speed:Math.min(CELL,profile.speed)};
    this.log('DESIGN','Validated envelope applied to dispatch: '+profile.capacity+' kg, '+this.profile.speed.toFixed(2)+' m/s grid cap');
    return true;
  }
  dispatch(){
    let idle=this.robots.filter(r=>r.state==='IDLE'&&!r.fault);
    let queue=this.tasks.filter(t=>t.state==='QUEUED');
    while(idle.length&&queue.length){
      let best=null;
      for(const r of idle)for(const t of queue){
        if(t.kg>this.profile.capacity)continue;
        const score=this.adaptive?this.cost(r,t):queue.indexOf(t)*100+idle.indexOf(r);
        if(!best||score<best.score)best={r,t,score};
      }
      if(!best)break;
      const {r,t,score}=best;
      idle=idle.filter(x=>x!==r);queue=queue.filter(x=>x!==t);
      r.task=t;r.target=t.pick;r.state='TO_PICK';r.path=[];r.wait=0;
      t.state='ASSIGNED';t.assigned=this.tick;t.robot=r.id;
      this.lastDecision={robot:r.id,task:t.id,score:score.toFixed(1),reason:this.adaptive?'Distance + battery + risk + priority + aging':'FIFO order assignment',time:this.tick};
      this.log('DISPATCH',r.id+' ← '+t.id+' '+t.type,r.id);
    }
  }
  onArrival(r){
    if(r.state==='TO_PICK'){r.state='PICKING';r.hold=2; r.path=[]; this.log('MOTION',r.id+' at pickup '+r.task.id,r.id);}
    else if(r.state==='TO_DROP'){r.state='DROPPING';r.hold=2;r.path=[];}
    else if(r.state==='TO_CHARGE'){r.state='CHARGING';r.path=[];r.target=null;this.log('POWER',r.id+' docked for charge',r.id);}
  }
  updateHandling(r){
    if(r.hold>0){r.hold--;return;}
    if(r.state==='PICKING'){
      const t=r.task,slot=this.stock.find(s=>s.id===t.slot);
      if(t.type==='PICK') {slot.count--;slot.reserveOut--;t.picked=true;}
      r.load=t.kg;r.state='TO_DROP';r.target=t.drop;r.path=[];t.state='IN_TRANSIT';
    }else if(r.state==='DROPPING'){
      const t=r.task,slot=this.stock.find(s=>s.id===t.slot);
      if(t.type==='PUTAWAY'){slot.count++;slot.reserveIn--;}
      t.state='COMPLETE';t.finished=this.tick;this.done.push(t);this.completed++;
      this.log('COMPLETE',r.id+' fulfilled '+t.id+' in '+(this.tick-t.created)+'s',r.id);
      r.load=0;r.task=null;r.state='IDLE';r.target=null;r.path=[];
    }else if(r.state==='SERVICE'){
      r.version='2.5.0';r.state='IDLE';this.log('SERVICE',r.id+' firmware 2.5.0 validated; returned to pool',r.id);
    }
  }
  step(){
    this.tick++;for(const r of this.robots){r.px=r.x;r.pz=r.z;r.moved=0;}
    if(this.estop){if(this.tick%5===0)this.sample();return;}
    if(this.tick%this.arrival===0&&this.tasks.filter(t=>t.state==='QUEUED').length<70)this.addTask();
    for(const r of this.robots){
      if(r.fault){r.temp=Math.max(27,r.temp-.18);continue;}
      if(r.state==='PICKING'||r.state==='DROPPING'||r.state==='SERVICE')this.updateHandling(r);
      if(r.state==='CHARGING'){r.soc=Math.min(100,r.soc+1.9);if(r.soc>=91){r.state='IDLE';this.log('POWER',r.id+' charge complete',r.id);}}
      if(r.state==='IDLE'&&r.soc<(this.adaptive?28:18)){r.target=CHARGERS[r.i];r.state='TO_CHARGE';r.path=[];}
    }
    this.dispatch();
    // Two-phase collision interlock: all start-of-tick cells remain reserved;
    // proposed end cells are reserved immediately, prohibiting same-cell and edge swaps.
    const occupied=new Set(this.robots.map(r=>key(r.x,r.z))),reserved=new Set();
    const ordered=[...this.robots].sort((a,b)=>b.wait-a.wait||((a.i+this.tick)%8)-((b.i+this.tick)%8));
    for(const r of ordered){
      if(r.fault||!['TO_PICK','TO_DROP','TO_CHARGE'].includes(r.state))continue;
      if(same(r,r.target)){this.onArrival(r);continue;}
      r.credit=Math.min(1.99,r.credit+this.profile.speed/CELL);if(r.credit<1)continue;
      const blocked=new Set([...RACKS,...this.blocked,...occupied,...reserved]);blocked.delete(key(r.x,r.z));
      if(!r.path.length||r.wait>0||blocked.has(key(r.path[0].x,r.path[0].z))){
        r.path=astar(r,r.target,blocked,this.heat,this.adaptive)||[];this.replans++;
      }
      if(!r.path.length){r.wait++;this.totalWait++;continue;}
      const next=r.path[0],nk=key(next.x,next.z);
      if(blocked.has(nk)){r.path=[];r.wait++;this.totalWait++;continue;}
      r.path.shift();r.credit=Math.max(0,r.credit-1);reserved.add(nk);r.heading=Math.atan2(next.x-r.x,next.z-r.z);
      r.x=next.x;r.z=next.z;r.dist+=CELL;r.moved=1;r.wait=0;this.heat.set(nk,(this.heat.get(nk)||0)+1);
      if(same(r,r.target))this.onArrival(r);
    }
    const unique=new Set(this.robots.map(r=>key(r.x,r.z)));
    if(unique.size!==this.robots.length){this.collisions++;this.emergency();throw new Error('Safety invariant violated');}
    for(const r of this.robots){
      if(r.fault)continue;
      const power=r.moved?85+r.load*1.25:18;
      if(r.state!=='CHARGING'){r.energy+=power/3600;r.soc=Math.max(0,r.soc-(r.moved?.09:.012)-(r.load*.00018));}
      r.temp=clamp(r.temp+(r.moved?.12:-.22)+(r.load*.0007),27,75);
      r.risk=clamp((1-r.soc/100)*.46+Math.max(0,r.temp-30)*.024+Math.min(r.wait/40,.3),0,1);
      if(r.state!=='IDLE'&&r.state!=='CHARGING')r.working++;else r.idle++;
      if(r.soc<=2)this.inject(r.id,'LOW_VOLTAGE');
      if(r.temp>=65)this.inject(r.id,'DRIVE_OVERTEMP');
      if(this.tick%5===0){r.history.push({t:this.tick,soc:r.soc,temp:r.temp,risk:r.risk});if(r.history.length>100)r.history.shift();}
    }
    if(this.tick%10===0)for(const [k,n] of this.heat){if(n<.15)this.heat.delete(k);else this.heat.set(k,n*.86);}
    if(this.tick%5===0)this.sample();
    if(this.tick%120===0&&this.tasks.length>250)this.tasks=this.tasks.filter(t=>t.state!=='COMPLETE'||t.finished>this.tick-120);
  }
  sample(){const m=this.metrics();this.history.push({t:this.tick,completed:m.completed,cph:m.cph,util:m.util,queued:m.queued});if(this.history.length>120)this.history.shift();}
  metrics(){
    const active=this.robots.filter(r=>r.task&&!r.fault).length, faults=this.robots.filter(r=>r.fault).length;
    const last=this.done.filter(t=>t.finished>this.tick-120);
    return {completed:this.completed,queued:this.tasks.filter(t=>t.state==='QUEUED').length,active,faults,
      cph:Math.round(last.length*3600/Math.max(1,Math.min(this.tick,120))),util:Math.round(active/this.robots.length*100),
      soc:Math.round(this.robots.reduce((n,r)=>n+r.soc,0)/this.robots.length),
      energy:this.robots.reduce((n,r)=>n+r.energy,0),latency:this.done.length?Math.round(this.done.reduce((n,t)=>n+t.finished-t.created,0)/this.done.length):0,
      wait:this.totalWait,replans:this.replans,collision:this.collisions,safety:this.safetyStops};
  }
  exportLog(){return {schema:'ironweave/1.0',simulated:true,seed:this.seed,tick:this.tick,adaptive:this.adaptive,profile:this.profile,scenario:this.scenario,metrics:this.metrics(),
    robots:this.robots.map(({history,path,task,...r})=>({...r,task:task?.id||null})),events:this.events,completed:this.done,inventory:this.stock};}
}
export function benchmark(steps=360,seed=42){
  return [false,true].map(adaptive=>{const t=new Twin(seed);t.adaptive=adaptive;for(let i=0;i<steps;i++)t.step();return {mode:adaptive?'Adaptive':'FIFO',...t.metrics(),generated:t.totalGenerated};});
}
