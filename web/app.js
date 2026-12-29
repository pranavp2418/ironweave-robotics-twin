import {Twin,benchmark,mechanical,optimizeDesign,racks,DOCKS,CHARGERS,SLOTS,COLS,ROWS,CELL,astar,RACKS,key} from './engine.js';
import {Scene} from './scene.js';
const $=id=>document.getElementById(id),html=(id,s)=>$(id).innerHTML=s,txt=(id,s)=>$(id).textContent=s;
const twin=new Twin(42);
const options={selected:'IW-01',paths:true,heat:false,labels:true};
let playing=true,speed=4,current='mission',stepAt=performance.now(),lastUI=0,toastTimer,scene,cadScene;
let currentBench=null;
const titles={mission:['WAREHOUSE CONTROL SYSTEM','Live operations','Autonomous material flow from receipt to storage and fulfillment.'],fleet:['FLEET MANAGEMENT SYSTEM','Fleet & dispatch','Inspect missions, intelligent assignment, inventory reservations and robot telemetry.'],engineering:['MECHANICAL DESIGN LAB','CAD & mechanics','Explore the AMR assembly and calculate an analytical design envelope.'],service:['RELIABILITY & PROJECT EXECUTION','Service & safety','Inject faults, release interlocks, stage service upgrades and validate commissioning gates.'],analytics:['OPERATIONAL INTELLIGENCE','Performance','Measure throughput, congestion, energy and dispatch strategy tradeoffs.'],architecture:['SYSTEM DESIGN','Architecture','Inspect an integrated warehouse robotics and mechatronics prototype.']};
function toast(message,error=false){const el=$('toast');el.textContent=message;el.className='toast show'+(error?' error':'');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.className='toast',3400);}
function go(view){if(!titles[view])return;current=view;document.querySelectorAll('.view').forEach(el=>el.classList.toggle('hidden',el.id!==view));document.querySelectorAll('.nav-btn').forEach(el=>el.classList.toggle('active',el.dataset.view===view));const [a,b,c]=titles[view];txt('pageEyebrow',a);txt('pageTitle',b);txt('pageDesc',c);if(view==='engineering')updateDesign();if(view==='analytics')drawChart();if(view==='service')updateService();window.scrollTo({top:0,behavior:'instant'});}
document.querySelectorAll('[data-view]').forEach(el=>el.addEventListener('click',()=>go(el.dataset.view)));
document.querySelectorAll('[data-go]').forEach(el=>el.addEventListener('click',()=>go(el.dataset.go)));
document.querySelector('.brand').addEventListener('click',e=>{e.preventDefault();go('mission');});
function choose(id){options.selected=id;$('robotSelect').value=id;$('serviceRobot').value=id;updateInspector();updateService();}
for(const s of ['robotSelect','serviceRobot']){$(s).innerHTML=twin.robots.map(r=>'<option value="'+r.id+'">'+r.id+' · autonomous mobile robot</option>').join('');$(s).addEventListener('change',e=>choose(e.target.value));}
try{scene=new Scene($('warehouse'),$('robotLabels'),choose);scene.warehouseStatic(racks,DOCKS,CHARGERS,SLOTS,COLS,ROWS);}catch(e){console.error(e);$('warehouse').hidden=true;const p=document.createElement('p');p.className='panel-body';p.textContent='WebGL is unavailable. Fleet, orders, telemetry and engineering calculations remain accessible.';$('warehouse').parentNode.append(p);}
try{cadScene=new Scene($('cad'),null);}catch(e){console.error(e);}
function fmtTime(s){return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(x=>String(x).padStart(2,'0')).join(':');}
const status=(s)=>'<span class="status-pill '+(s==='FAULT'?'fault':['QUEUED','SERVICE'].includes(s)?'queued':['IDLE','CHARGING'].includes(s)?'idle':'')+'">'+s.replaceAll('_',' ')+'</span>';
function exportFile(name,content,type='application/json'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);}
function toggleRun(){playing=!playing;stepAt=performance.now();$('play').innerHTML=playing?'Ⅱ <span>Pause</span>':'▶ <span>Run</span>';$('play').setAttribute('aria-label',playing?'Pause simulation':'Run simulation');updateBadge();}
function updateBadge(){const b=$('simBadge');b.innerHTML='<i></i> '+(twin.estop?'E-STOP LATCHED':playing?'SIMULATION LIVE':'SIMULATION PAUSED');b.style.color=twin.estop?'#ffab9d':playing?'':'#ddb77e';$('estop').textContent=twin.estop?'↻ Release E-stop':'■ E-STOP';$('estopService').textContent=twin.estop?'Release emergency stop':'Emergency stop fleet';}
$('play').addEventListener('click',toggleRun);$('speed').addEventListener('change',e=>{speed=+e.target.value;stepAt=performance.now();});
$('reset').addEventListener('click',()=>{twin.reset();stepAt=performance.now();$('scenario').value='normal';$('dispatchMode').value='adaptive';currentBench=null;$('benchmarkResults').innerHTML='<p class="body-copy">Run a reproducible A/B experiment in a separate simulation instance. Compare completion, cycle time, congestion waits and safety invariants.</p>';choose('IW-01');updateBadge();updateUI();renderChecks();toast('Twin reset to deterministic seed 42.');});
$('scenario').addEventListener('change',e=>{twin.setScenario(e.target.value);toast('Scenario updated: '+e.target.selectedOptions[0].textContent);updateUI();});
function generate(){for(let i=0;i<10;i++)twin.addTask();toast('Ten work orders queued.');updateUI();}
$('newOrders').addEventListener('click',generate);$('fleetOrders').addEventListener('click',generate);
$('blockCell').addEventListener('click',()=>{const k='8,7';const active=!twin.blocked.has(k);if(twin.toggleBlock(8,7,active)){toast(active?'Cross-aisle exclusion applied; routes will replan.':'Cross-aisle reopened.');}else toast('Cell occupied. Retry when clear.',true);updateUI();});
function eStop(){if(twin.estop){twin.release();toast('Emergency stop released; normal dispatch can resume.');}else{twin.emergency();toast('Emergency stop latched. All simulated drives inhibited.',true);}stepAt=performance.now();updateBadge();updateUI();}
$('estop').addEventListener('click',eStop);$('estopService').addEventListener('click',eStop);
for(const [id,k] of [['paths','paths'],['heat','heat'],['labelsToggle','labels']])$(id).addEventListener('click',()=>{options[k]=!options[k];$(id).classList.toggle('active',options[k]);});
$('iso').addEventListener('click',()=>{scene?.view('iso');$('iso').classList.add('active');$('top').classList.remove('active');});
$('top').addEventListener('click',()=>{scene?.view('top');$('top').classList.add('active');$('iso').classList.remove('active');});
function inject(kind){if(twin.inject(options.selected,kind)){toast(options.selected+' stopped: '+kind,true);updateUI();}else toast('Selected robot already has a latched fault.',true);}
function repair(){if(twin.repair(options.selected)){toast(options.selected+' recovered; mission resumed.');}else toast(twin.estop?'Release fleet emergency stop first.':'No active fault on selected unit.',true);updateUI();}
$('inject').addEventListener('click',()=>inject('LIDAR_TIMEOUT'));$('repair').addEventListener('click',repair);$('injectService').addEventListener('click',()=>inject($('faultType').value));$('repairService').addEventListener('click',repair);
$('dispatchMode').addEventListener('change',e=>{twin.adaptive=e.target.value==='adaptive';for(const r of twin.robots)r.path=[];twin.log('DISPATCH','Policy switched to '+e.target.selectedOptions[0].textContent);toast(e.target.selectedOptions[0].textContent+' enabled');updateUI();});
$('upgrade').addEventListener('click',()=>{if(twin.maintenance(options.selected)){toast('Upgrade staged for '+options.selected);txt('upgradeStatus','Service dwell in progress. Unit removed from dispatch pool.');}else toast('Unit must be idle or charging, fault-free, and fleet E-stop released.',true);updateUI();});
$('exportLog').addEventListener('click',()=>exportFile('ironweave-run-'+twin.tick+'.json',JSON.stringify(twin.exportLog(),null,2)));
$('exportOrders').addEventListener('click',()=>exportFile('ironweave-orders.csv',['id,type,sku,bin,robot,status,created,finished',...twin.tasks.map(t=>[t.id,t.type,t.sku,t.slot,t.robot||'',t.state,t.created,t.finished??''].join(','))].join('\n'),'text/csv'));
const selected=()=>twin.robots.find(r=>r.id===options.selected)||twin.robots[0];
function updateInspector(){const r=selected();txt('robotId',r.id);txt('robotState',r.fault?'FAULT':twin.estop?'E-STOP':r.state.replaceAll('_',' '));$('robotState').style.color=r.fault||twin.estop?'#ff9d8e':'#92e1c6';txt('rSOC',Math.round(r.soc)+'%');txt('rTemp',r.temp.toFixed(1)+'°C');txt('rVelocity',r.moved&&!twin.estop&&!r.fault?(CELL.toFixed(2)+' m/s'):'0.00 m/s');txt('rLoad',r.load+' kg');txt('rRisk',Math.round(r.risk*100)+'%');$('socbar').style.width=r.soc+'%';$('tempbar').style.width=Math.min(100,r.temp/65*100)+'%';$('riskbar').style.width=r.risk*100+'%';$('riskbar').style.background=r.risk>.65?'#ee917d':'#62d3b0';txt('riskExplain',r.fault?'Fault latched: '+r.fault.code:r.risk>.55?'Elevated estimated risk: inspect battery, temperature or wait time.':'Battery, motor temperature and congestion.');txt('rTask',r.task?.id||'Unassigned');txt('rPos',r.x+', '+r.z);txt('rRoute',r.path.length+' cells');txt('rFw',r.version);$('inject').disabled=!!r.fault;$('repair').disabled=!r.fault||twin.estop;}
function eventRows(events,n){return events.slice(0,n).map(e=>'<div class="event-row"><time>'+fmtTime(e.time).slice(3)+'</time><span class="event-tag '+e.type.toLowerCase()+'">'+e.type+'</span><span>'+e.message+'</span></div>').join('');}
function updateService(){const r=selected();txt('svcUnit',r.id);txt('svcFw',r.version);const gate=!r.fault&&!r.task&&!twin.estop&&['IDLE','CHARGING'].includes(r.state);txt('svcGate',gate?'READY':'HOLD');$('upgrade').disabled=!gate;$('repairService').disabled=!r.fault||twin.estop;$('injectService').disabled=!!r.fault;txt('serviceSafety',twin.estop?'E-STOP LATCHED':'INTERLOCK READY');if(r.state==='SERVICE')txt('upgradeStatus','Simulated upgrade in progress: '+r.hold+'s remaining.');else if(r.version==='2.5.0')txt('upgradeStatus','Upgrade validated; firmware 2.5.0 installed.');else txt('upgradeStatus',gate?'Service gate open. Ready to stage.':'Waiting for idle or charging unit.');
  $('incident').classList.toggle('active',!!r.fault);
  if(r.fault){const advice={LIDAR_TIMEOUT:'Verify sensor heartbeat and field visibility in the simulated diagnostic trace.',DRIVE_OVERTEMP:'Review temperature trend and inspect simulated drive load.',LOW_VOLTAGE:'Review battery SOC and charge availability.',COMM_TIMEOUT:'Review controller heartbeat and network availability.'}[r.fault.code];html('incident','<h3>'+r.id+' · '+r.fault.code+'</h3><p>Latched at '+fmtTime(r.fault.at)+'</p><ul><li>Motion interlock active; task identity retained.</li><li>'+advice+'</li><li>Clear simulated condition, then acknowledge recovery.</li></ul>');}else html('incident','<h3>No active incident on '+r.id+'</h3><p>Inject a fault to observe the simulated stop and diagnostic sequence.</p>');
}
const checks=[['Unique robot occupancy','Every AMR occupies a distinct cell.'],['No rack / exclusion penetration','Robot grid positions exclude fixed racks and safety cells.'],['Stock accounting','Inventory and reservations remain within physical capacity.'],['Work order identity','No order is assigned to multiple units; active tasks retain owner.'],['Drive inhibit','A faulted unit or emergency-stopped fleet does not move.'],['Path planner connectivity','Representative IN-to-OUT route remains reachable.']];
function renderChecks(results){html('checks',checks.map(([name,desc],i)=>'<div class="check-row"><span><b style="font:600 12px inherit;color:#d5e4e8">'+name+'</b><small>'+desc+'</small></span><b class="'+(results?(results[i]?'pass':'fail'):'')+'">'+(results?(results[i]?'PASS':'FAIL'):'NOT RUN')+'</b></div>').join(''));}
renderChecks();
$('runChecks').addEventListener('click',()=>{
  const t=new Twin(42);for(let i=0;i<140;i++)t.step();const positions=t.robots.map(r=>key(r.x,r.z));
  const unique=new Set(positions).size===t.robots.length&&!t.collisions;
  const excludes=positions.every(k=>!RACKS.has(k)&&!t.blocked.has(k));
  const stock=t.stock.every(s=>s.count>=0&&s.count<=s.capacity&&s.reserveOut<=s.count&&s.reserveIn+s.count<=s.capacity&&s.reserveOut>=0&&s.reserveIn>=0);
  const owns=t.robots.filter(r=>r.task).map(r=>r.task.id);const identity=new Set(owns).size===owns.length&&t.robots.every(r=>!r.task||r.task.robot===r.id);
  t.inject(t.robots[0].id);let p=key(t.robots[0].x,t.robots[0].z);for(let i=0;i<10;i++)t.step();let stopped=key(t.robots[0].x,t.robots[0].z)===p;t.emergency();let before=t.robots.map(r=>key(r.x,r.z)).join('|');t.step();stopped=stopped&&before===t.robots.map(r=>key(r.x,r.z)).join('|');
  const path=astar(DOCKS[0],DOCKS[2],RACKS);const results=[unique,excludes,stock,identity,stopped,!!path?.length];renderChecks(results);toast(results.every(Boolean)?'All six simulated acceptance checks passed.':'Acceptance failures detected.',!results.every(Boolean));
});
function updateUI(){
  const m=twin.metrics();txt('clock',fmtTime(twin.tick));txt('kCompleted',m.completed);txt('kRate',m.cph);txt('kFleet',m.util+'%');txt('kActive',m.active+' / 8 assigned');$('utilbar').style.width=m.util+'%';txt('kQueue',m.queued);html('kSafety',m.collision+'<span> collisions</span>');txt('kFaults',m.faults+' faults · '+m.safety+' stops');txt('mapMode',twin.adaptive?'ADAPTIVE DISPATCH':'FIFO DISPATCH');txt('blockCell',twin.blocked.has('8,7')?'Reopen aisle':'Close aisle');updateInspector();
  if(current==='mission'){
    let ts=twin.tasks.filter(t=>t.state!=='COMPLETE').sort((a,b)=>(a.state==='QUEUED')-(b.state==='QUEUED')||b.priority-a.priority).slice(0,5);if(ts.length<5)ts=ts.concat(twin.done.slice(-(5-ts.length)).reverse());
    html('missionRows',ts.map(t=>'<tr><td>'+t.id+'</td><td>'+t.type+' / '+t.sku+'</td><td>'+(t.robot||'—')+'</td><td>'+status(t.state)+'</td><td class="'+(t.priority===2?'priority':'')+'">'+(t.priority===2?'HIGH':'NORMAL')+'</td></tr>').join(''));html('events',eventRows(twin.events,25));
  }
  if(current==='fleet'){
    html('fleetRows',twin.robots.map(r=>'<tr data-robot="'+r.id+'"><td><button class="text-btn robot-link" data-id="'+r.id+'">'+r.id+'</button></td><td>'+status(r.state)+'</td><td>'+(r.task?.id||'—')+'</td><td>'+r.soc.toFixed(0)+'%</td><td>'+r.temp.toFixed(1)+'°C</td><td>'+r.dist.toFixed(1)+' m</td><td>'+r.path.length+' cells</td></tr>').join(''));document.querySelectorAll('.robot-link').forEach(b=>b.addEventListener('click',()=>{choose(b.dataset.id);go('mission');}));
    const d=twin.lastDecision;txt('decisionUnit',d?d.robot+' → '+d.task:'Awaiting assignment');txt('decisionScore',d?'Score '+d.score+' · '+d.reason+' · '+fmtTime(d.time):'No decision yet');txt('dReplans',m.replans);txt('dWait',m.wait);txt('dQueue',m.queued);
    html('stockRows',twin.stock.map(s=>'<tr><td>'+s.id+'</td><td>'+s.sku+'</td><td>'+s.count+'</td><td>'+s.reserveOut+'</td><td>'+s.reserveIn+'</td><td>'+s.capacity+'</td></tr>').join(''));
    html('allOrders',[...twin.tasks].reverse().slice(0,100).map(t=>'<tr><td>'+t.id+'</td><td>'+t.type+'</td><td>'+t.sku+' / '+t.slot+'</td><td>'+(t.robot||'—')+'</td><td>'+status(t.state)+'</td><td>'+((t.finished??twin.tick)-t.created)+'s</td></tr>').join(''));
  }
  if(current==='service'){updateService();html('serviceEvents',eventRows(twin.events.filter(e=>['SAFETY','CRITICAL','RECOVERY','SERVICE','SYSTEM'].includes(e.type)),50));}
  if(current==='analytics'){txt('aCycle',m.latency+' s');txt('aEnergy',m.energy.toFixed(1)+' Wh');txt('aSOC',m.soc+'%');drawChart();}
  updateBadge();
}
function drawChart(){
  const c=$('chart');if(c.clientWidth<3)return;const dpr=Math.min(window.devicePixelRatio||1,2);c.width=c.clientWidth*dpr;c.height=c.clientHeight*dpr;const ctx=c.getContext('2d');ctx.scale(dpr,dpr);const w=c.clientWidth,h=c.clientHeight,pad=32;ctx.clearRect(0,0,w,h);const series=twin.history, max=Math.max(100,...series.map(p=>p.cph));ctx.font='10px ui-monospace, monospace';ctx.fillStyle='#8ca7b6';ctx.strokeStyle='#2e4351';ctx.lineWidth=1;for(let i=0;i<=4;i++){const y=12+(h-40)*i/4;ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(w-10,y);ctx.stroke();ctx.fillText(Math.round(max*(1-i/4)),0,y+3);}
  const line=(field,col,limit)=>{if(series.length<2)return;ctx.strokeStyle=col;ctx.lineWidth=2.5;ctx.beginPath();series.forEach((p,i)=>{const x=pad+(w-pad-10)*i/Math.max(1,series.length-1),y=12+(h-40)*(1-p[field]/limit);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();};line('cph','#61d5b0',max);line('util','#dca864',100);
  ctx.fillStyle='#61d5b0';ctx.fillText('● Cases / hour',pad,h-7);ctx.fillStyle='#dca864';ctx.fillText('● Utilization %',pad+112,h-7);if(series.length>1){ctx.fillStyle='#8ca7b6';ctx.fillText(fmtTime(series.at(-1).t).slice(3),w-40,h-7);}
}
$('benchmark').addEventListener('click',()=>{const b=benchmark(360,42);currentBench=b;const fields=[['Completed orders','completed',''],['Average cycle time','latency','s'],['Congestion wait steps','wait',''],['Energy used','energy',' Wh'],['Collisions','collision','']];html('benchmarkResults',fields.map(([label,k,u])=>{let max=Math.max(1,...b.map(x=>x[k]));return '<div class="bench-row"><div>'+label+'</div>'+b.map((x,i)=>'<div class="bench-bars"><span>'+x.mode+'</span><div class="bench-bar '+(i?'adaptive':'')+'"><i style="width:'+x[k]/max*100+'%"></i></div><b>'+Number(x[k].toFixed(1))+u+'</b></div>').join('')+'</div>';}).join('')+'<div class="callout">Run complete. Both policies received '+b[0].generated+' generated orders under seed 42. Results are model-specific, not production claims.</div>');toast('Reproducible benchmark complete.');});
let exploded=false,params={};
function readDesign(){return {width:+$('width').value,length:+$('length').value,payload:+$('payload').value,radius:+$('radius').value/1000,speed:+$('velocity').value,accel:+$('acceleration').value,grade:+$('grade').value/100,exploded};}
function updateDesign(){params=readDesign();for(const [id,val] of [['widthVal',params.width+' mm'],['lengthVal',params.length+' mm'],['payloadVal',params.payload+' kg'],['radiusVal',Math.round(params.radius*1000)+' mm'],['velocityVal',params.speed.toFixed(1)+' m/s'],['accelerationVal',params.accel.toFixed(2)+' m/s²'],['gradeVal',(params.grade*100).toFixed(1)+'%']])txt(id,val);
  const m=mechanical({...params,width:params.width/1000});
  const list=[['Gross mass',m.total.toFixed(0)+' kg','58 kg chassis + payload',m.payloadOK],['Motor shaft torque',m.torque.toFixed(2)+' N·m','Target ≤ 1.8 N·m / motor',m.torqueOK],['Estimated stopping distance',m.stop.toFixed(2)+' m','Analytical limit 1.20 m',m.stopOK],['Static tip margin',m.tipMargin.toFixed(1)+'×','Threshold 1.5×',m.tipMargin>=1.5],['Wheel speed',m.wheelRPM.toFixed(0)+' rpm','No slip, steady speed',true],['Required traction force',m.force.toFixed(1)+' N','Rolling + grade + acceleration',true],['Cruise electrical power',m.power.toFixed(0)+' W','Includes 32 W auxiliary',true],['Estimated operating time',m.runtime.toFixed(1)+' h','80% of 960 Wh usable',true]];
  html('mechResults',list.map(([n,v,s,ok])=>'<article><small>'+n+'</small><strong class="'+(ok?'good':'alert')+'">'+v+'</strong><p>'+s+'</p></article>').join(''));txt('designBadge',m.allOK?'ENVELOPE PASS':'LIMIT EXCEEDED');$('designBadge').style.color=m.allOK?'#62d3b0':'#ffb2a1';txt('mechNotes',m.allOK?'Concept dimensions meet the selected analytical limits. Verify traction, contact, structural stress, braking and sensor performance using hardware before any implementation.':'One or more model limits are exceeded. Reduce payload, acceleration or speed; change wheel radius or chassis width, then reassess. Not a substitute for physical testing.');
}
for(const id of ['width','length','payload','radius','velocity','acceleration','grade'])$(id).addEventListener('input',updateDesign);
$('explode').addEventListener('click',()=>{exploded=!exploded;$('explode').classList.toggle('active',exploded);$('explode').textContent=exploded?'Assemble':'Explode';updateDesign();});
$('cadReset').addEventListener('click',()=>cadScene?.view('iso'));
$('exportVariantMesh').addEventListener('click',()=>{if(!cadScene){toast('WebGL is unavailable.',true);return;}const p=readDesign();exportFile('iw-amr-'+p.width+'x'+p.length+'-concept.stl',cadScene.exportSTL(p),'model/stl');toast('Current assembled concept mesh exported in millimeters.');});
$('exportDesign').addEventListener('click',()=>{const p=readDesign();exportFile('ironweave-amr-design.json',JSON.stringify({width_mm:p.width,length_mm:p.length,wheel_radius_mm:Math.round(p.radius*1000),payload_kg:p.payload,speed_mps:p.speed,acceleration_mps2:p.accel,grade_percent:p.grade*100,model:mechanical({...p,width:p.width/1000}),note:'Concept estimates; regenerate STEP with engineering/cad/generate.py.'},null,2));});
$('optimizeDesign').addEventListener('click',()=>{
 const result=optimizeDesign(readDesign());
 if(!result.best){txt('optimizerStatus','No feasible concept among '+result.evaluated+' candidates. Reduce payload or requested envelope.');toast('No feasible design found.',true);return;}
 const p=result.best.params;
 for(const [id,v] of [['width',p.width],['length',p.length],['radius',p.radius*1000],['velocity',p.speed],['acceleration',p.accel]])$(id).value=v;
 updateDesign();txt('optimizerStatus',result.feasible+' feasible of '+result.evaluated+' candidates. Selected '+p.width+' × '+p.length+' mm, '+p.speed.toFixed(1)+' m/s, score '+result.best.score.toFixed(2)+'.');toast('Constrained auto-sizing completed.');
});
$('applyDesign').addEventListener('click',()=>{
 const p=readDesign(),m=mechanical({...p,width:p.width/1000});
 if(!m.allOK){toast('Cannot apply a design outside analytical limits.',true);return;}
 if(twin.applyProfile({capacity:p.payload,speed:p.speed})){toast('Envelope applied to new assignments: '+p.payload+' kg max payload; '+Math.min(CELL,p.speed).toFixed(2)+' m/s grid limit.');}
});
updateDesign();
// fixed-step simulation, rendering interpolation decoupled from state update
function frame(now){
  try{
    if(playing){const dt=1000/speed;let steps=0;while(now-stepAt>=dt&&steps++<24){twin.step();stepAt+=dt;}if(steps>=24)stepAt=now;}
    let alpha=playing&&!twin.estop?Math.min(1,Math.max(0,(now-stepAt)/(1000/speed))):1;
    if(current==='mission'&&scene)scene.renderWarehouse(twin,alpha,options);
    if(current==='engineering'&&cadScene)cadScene.renderCAD(params);
    if(now-lastUI>=260){updateUI();lastUI=now;}
  }catch(e){console.error('Twin error',e);playing=false;toast('Simulation stopped: '+e.message,true);}
  requestAnimationFrame(frame);
}
for(let i=0;i<10;i++)twin.step();stepAt=performance.now();updateUI();requestAnimationFrame(frame);
// Read-only test hook exposes serialized model snapshots for local integration tests.
window.ironweave={snapshot:()=>twin.exportLog(),benchmark:()=>benchmark(360,42)};
