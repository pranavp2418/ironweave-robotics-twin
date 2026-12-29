/* Dependency-free WebGL scene: real triangle meshes, orthographic camera and depth lighting. */
const v3=(x,y,z)=>[x,y,z];
const sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l);};
const mul=(a,b)=>{const c=new Float32Array(16);for(let j=0;j<4;j++)for(let i=0;i<4;i++)for(let k=0;k<4;k++)c[j*4+i]+=a[k*4+i]*b[j*4+k];return c;};
const look=(eye,center)=>{const z=norm(sub(eye,center)),x=norm(cross([0,1,0],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);};
const ortho=(l,r,b,t,n,f)=>new Float32Array([2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1]);
const colors=new Map;
function rgb(s){if(Array.isArray(s))return s;if(!colors.has(s)){let n=parseInt(s.replace('#',''),16);colors.set(s,[((n>>16)&255)/255,((n>>8)&255)/255,(n&255)/255]);}return colors.get(s);}
class Mesh{
  constructor(){this.data=[];}
  tri(a,b,c,n,col){col=rgb(col);for(const v of [a,b,c])this.data.push(...v,...n,...col);}
  quad(a,b,c,d,n,col){this.tri(a,b,c,n,col);this.tri(a,c,d,n,col);}
  box(x,y,z,w,h,d,col,angle=0){
    const xx=w/2,yy=h/2,zz=d/2,co=Math.cos(angle),si=Math.sin(angle);
    let P=[[-xx,-yy,-zz],[xx,-yy,-zz],[xx,yy,-zz],[-xx,yy,-zz],[-xx,-yy,zz],[xx,-yy,zz],[xx,yy,zz],[-xx,yy,zz]];
    P=P.map(([a,b,c])=>[x+a*co+c*si,y+b,z-a*si+c*co]);
    const faces=[[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]];
    for(const f of faces){const [a,b,c,d]=f.map(i=>P[i]);this.quad(a,b,c,d,norm(cross(sub(b,a),sub(c,a))),col);}
  }
  cylinder(x,y,z,r,h,col,axis='y',segments=20){
    const transform=(a,b,c)=>axis==='x'?[x+b,y+a,z+c]:axis==='z'?[x+a,y+c,z+b]:[x+a,y+b,z+c];
    for(let i=0;i<segments;i++){const a=2*Math.PI*i/segments,b=2*Math.PI*(i+1)/segments;
      const p=transform(r*Math.cos(a),-h/2,r*Math.sin(a)),q=transform(r*Math.cos(b),-h/2,r*Math.sin(b)),s=transform(r*Math.cos(b),h/2,r*Math.sin(b)),t=transform(r*Math.cos(a),h/2,r*Math.sin(a));
      this.quad(p,t,s,q,norm(cross(sub(t,p),sub(s,p))),col);
      let ctr=transform(0,h/2,0);this.tri(ctr,s,t,norm(cross(sub(s,ctr),sub(t,ctr))),col);
      ctr=transform(0,-h/2,0);this.tri(ctr,p,q,norm(cross(sub(p,ctr),sub(q,ctr))),col);
    }
  }
  line(a,b,width,col,y=.035){const dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz);if(l>.00001)this.box((a.x+b.x)/2,y,(a.z+b.z)/2,width,.018,l,col,Math.atan2(dx,dz));}
}
const VS='attribute vec3 p; attribute vec3 n; attribute vec3 c; uniform mat4 vp; varying vec3 vc; varying vec3 vn; void main(){gl_Position=vp*vec4(p,1.0);vc=c;vn=n;}';
const FS='precision mediump float; varying vec3 vc; varying vec3 vn; void main(){float l=0.47+0.53*max(dot(normalize(vn),normalize(vec3(-0.4,0.9,0.65))),0.0);gl_FragColor=vec4(vc*l,1.0);}';
function shader(gl,type,s){const sh=gl.createShader(type);gl.shaderSource(sh,s);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;}
export class Scene{
  constructor(canvas,labels,onSelect=()=>{}){
    this.canvas=canvas;this.labels=labels;this.onSelect=onSelect;this.mode='warehouse';this.theta=.62;this.phi=.86;this.zoom=1;this.drag=null;this.projections=[];this.model=null;
    const gl=canvas.getContext('webgl',{antialias:true,alpha:false,preserveDrawingBuffer:true});if(!gl)throw Error('WebGL unavailable');
    this.gl=gl;const program=gl.createProgram();gl.attachShader(program,shader(gl,gl.VERTEX_SHADER,VS));gl.attachShader(program,shader(gl,gl.FRAGMENT_SHADER,FS));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
    this.program=program;this.attrs=['p','n','c'].map(k=>gl.getAttribLocation(program,k));this.uniform=gl.getUniformLocation(program,'vp');
    this.staticBuf=gl.createBuffer();this.dynamicBuf=gl.createBuffer();this.staticCount=0;gl.enable(gl.DEPTH_TEST);
    canvas.addEventListener('pointerdown',e=>{this.drag={x:e.clientX,y:e.clientY,theta:this.theta,phi:this.phi};canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener('pointermove',e=>{if(!this.drag)return;this.theta=this.drag.theta+(e.clientX-this.drag.x)*.008;this.phi=Math.max(.14,Math.min(1.52,this.drag.phi+(e.clientY-this.drag.y)*.007));});
    canvas.addEventListener('pointerup',e=>{if(!this.drag)return;const d=Math.hypot(e.clientX-this.drag.x,e.clientY-this.drag.y);this.drag=null;if(d<5&&this.mode==='warehouse'){const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;const p=this.projections.map(p=>({...p,d:Math.hypot(p.x-x,p.y-y)})).sort((a,b)=>a.d-b.d)[0];if(p&&p.d<48)this.onSelect(p.id);}});
    canvas.addEventListener('wheel',e=>{e.preventDefault();this.zoom=Math.max(.65,Math.min(2.3,this.zoom*Math.exp(-e.deltaY*.001)));},{passive:false});
  }
  view(kind){if(kind==='top'){this.phi=1.52;this.theta=0;}else{this.phi=.86;this.theta=.62;}this.zoom=1;}
  switch(mode){if(this.mode!==mode){this.mode=mode;this.view('iso');this.labels?.replaceChildren();}}
  upload(buf,data,usage){const gl=this.gl;gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),usage);}
  drawBuffer(buf,count){if(!count)return;const gl=this.gl;gl.bindBuffer(gl.ARRAY_BUFFER,buf);this.attrs.forEach((a,i)=>{gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,3,gl.FLOAT,false,36,i*12);});gl.drawArrays(gl.TRIANGLES,0,count);}
  warehouseStatic(racks,docks,chargers,slots,COLS,ROWS){
    const m=new Mesh();m.box((COLS-1)/2,-.16,(ROWS-1)/2,COLS+.2,.28,ROWS+.2,'#293745');
    for(let x=0;x<COLS;x++)for(let z=0;z<ROWS;z++)m.box(x,-.012,z,.984,.012,.984,(x+z)%2===0?'#354652':'#32424f');
    // aisle guide stripes along dedicated transverse corridors
    for(let x=0;x<COLS-1;x++){m.box(x+.5,.012,7.42,.72,.012,.045,'#b38a48');m.box(x+.5,.012,1.40,.73,.012,.04,'#677b83');}
    const rs=new Set(racks.map(p=>p.x+','+p.z));
    for(const p of racks){
      const {x,z}=p;const lean=rs.has((x-1)+','+z);
      m.box(x,.10,z,.92,.13,.94,'#c38134');
      for(const a of [-.43,.43])for(const b of [-.43,.43])m.box(x+a,1.25,z+b,.072,2.50,.072,'#526674');
      for(let y of [.65,1.36,2.09]){m.box(x,y,z,.88,.07,.89,'#a96e38');m.box(x,y+.03,z-.47,.92,.075,.055,'#e09241');m.box(x,y+.03,z+.47,.92,.075,.055,'#e09241');}
      for(let j=0;j<3;j++){let y=.39+j*.71;let col=['#b39a72','#80959b','#c8b18a'][(x+z+j)%3];if((x*3+z+j)%8!==0){m.box(x-.20,y,z,.30,.42,.61,col);m.box(x+.20,y,z,.31,.42,.61,col);m.box(x,y+.02,z+.315,.07,.16,.012,'#d7d7ba');}}
      if(!lean)m.box(x-.48,1.25,z,.04,2.5,.05,'#f8ac58');
    }
    for(const p of slots)m.box(p.x,.012,p.z,.73,.013,.73,'#46626b');
    for(const p of docks){
      const c=p.kind==='in'?'#39756c':'#9c6a41';
      m.box(p.x,.045,p.z,1.0,.06,1.0,c);
      // powered roller conveyor sits outside travel cells
      const cx=p.kind==='in'?-0.42:22.42;m.box(cx,.46,p.z,.93,.17,1.65,'#506775');
      for(let j=0;j<8;j++)m.cylinder(cx,.60,p.z-.72+j*.21,.075,.91,'#9bafb1','x',8);
      for(let q of [-.72,.72])for(let x of [-.37,.37])m.box(cx+x,.25,p.z+q,.075,.50,.075,'#7e8f98');
      m.box(cx,.84,p.z,.65,.45,.50,'#c7a46c');
    }
    for(const c of chargers){m.box(c.x,.02,c.z,.88,.04,.89,'#386c6d');m.box(c.x,.26,c.z+.42,.84,.5,.15,'#344b58');m.box(c.x,.46,c.z+.32,.20,.06,.06,'#5cc9ac');}
    // guardrails, perimeter studs; leave docks and charger access unobstructed in model
    for(let x=0;x<COLS;x+=2){m.box(x,.45,-.49,.065,.9,.065,'#607888');m.box(x,.43,14.49,.06,.86,.06,'#607888');}
    m.box((COLS-1)/2,.85,-.47,COLS,.07,.07,'#607888');m.box((COLS-1)/2,.45,-.47,COLS,.06,.06,'#607888');
    this.staticMesh=m.data;this.upload(this.staticBuf,m.data,this.gl.STATIC_DRAW);this.staticCount=m.data.length/9;
  }
  renderWarehouse(twin,alpha,options){
    this.switch('warehouse');const m=new Mesh();this.projections=[];
    if(options.heat)for(const [k,v] of twin.heat){const [x,z]=k.split(',').map(Number);const f=Math.min(v/5,1);m.box(x,.025,z,.82,.02,.82,[.12+f*.70,.33+f*.15,.35-f*.20]);}
    for(const k of twin.blocked){const [x,z]=k.split(',').map(Number);m.box(x,.06,z,.94,.1,.94,'#a23b3b');for(let a of [-.25,.25])m.box(x+a,.20,z,.08,.38,.8,'#dc9b55',.55);}
    if(options.paths)for(const r of twin.robots){if(r.fault||!r.path.length)continue;let prev={x:r.px+(r.x-r.px)*alpha,z:r.pz+(r.z-r.pz)*alpha};const col=options.selected===r.id?'#ecf2ad':'#426e76';for(const p of r.path){m.line(prev,p,options.selected===r.id?.075:.035,col,.04);prev=p;}}
    for(const r of twin.robots){
      const x=r.px+(r.x-r.px)*alpha,z=r.pz+(r.z-r.pz)*alpha,a=r.heading,select=options.selected===r.id;
      const c=r.fault?'#d96c63':r.state==='CHARGING'?'#e5b655':r.state==='IDLE'?'#8aa9bb':'#49bca6';
      if(select){m.box(x,.023,z,.99,.022,.99,'#cce5c7');m.box(x,.037,z,.87,.02,.87,'#284e50');}
      for(const o of [-.31,.31]){
        const c2=Math.cos(a),s2=Math.sin(a);
        m.box(x+o*c2,.115,z-o*s2,.16,.17,.48,'#182329',a);
      }
      m.box(x,.155,z,.66,.20,.74,'#21303a',a);m.box(x,.248,z,.65,.095,.72,c,a);
      m.box(x,.305,z,.49,.065,.57,'#334c57',a);m.box(x,.346,z,.37,.025,.43,'#7f9298',a);
      m.cylinder(x,.37,z,.09,.06,'#b4dfcf','y',12);
      const fx=Math.sin(a)*.346,fz=Math.cos(a)*.346;m.box(x+fx,.25,z+fz,.18,.045,.04,'#bafce6',a);
      if(r.load){m.box(x,.39,z,.57,.055,.55,'#b28b57',a);m.box(x,.58,z,.51,.33,.48,'#d8b377',a);m.box(x,.59,z,.055,.33,.49,'#ecd09c',a);}
      if(r.fault)m.cylinder(x,.52,z,.095,.13,'#ed7c6a','y',10);
    }
    this.render(m,[(23-1)/2,.35,(15-1)/2],22.0,true);
    for(const r of twin.robots){const x=r.px+(r.x-r.px)*alpha,z=r.pz+(r.z-r.pz)*alpha;const p=this.project([x,r.load?1.02:.75,z]);this.projections.push({...p,id:r.id});}
    this.updateLabels(twin,options);
  }
  updateLabels(twin,options){
    if(!this.labels)return;
    if(this.labels.children.length!==twin.robots.length+5){
      this.labels.replaceChildren();for(const r of twin.robots){const d=document.createElement('button');d.className='robot-label';d.type='button';d.textContent=r.id;d.addEventListener('click',e=>{e.stopPropagation();this.onSelect(r.id);});this.labels.append(d);}for(const label of ['IN-01','IN-02','OUT-01','OUT-02','CHARGERS']){const d=document.createElement('span');d.className='station-label';d.textContent=label;this.labels.append(d);}
    }
    this.projections.forEach((p,i)=>{const d=this.labels.children[i],r=twin.robots[i];d.style.left=p.x+'px';d.style.top=p.y+'px';d.className='robot-label'+(r.fault?' fault':'')+(options.selected===r.id?' selected':'');d.style.display=options.labels?'':'none';d.textContent=r.id+(r.fault?' !':'');});
    [[-.55,.92,4],[-.55,.92,10],[22.5,.92,4],[22.5,.92,10],[10,.35,14.7]].forEach((pos,i)=>{const p=this.project(pos),d=this.labels.children[twin.robots.length+i];d.style.left=p.x+'px';d.style.top=p.y+'px';d.style.display=options.labels?'':'none';});
  }
  cadMesh(params,includeDatum=true){
    const m=new Mesh(),s=params.exploded?1:0,w=params.width/1000,l=params.length/1000;
    const h=.22; const yaw=0;
    // chassis tray/structural base (meters), battery, motor pair, wheel hubs, lift and LiDAR
    m.box(0,.075,0,w,.10,l,'#4f6f87');m.box(0,.135-s*.01,0,w-.065,.026,l-.065,'#91a8b7');
    for(const a of [-1,1])for(const b of [-1,1])m.cylinder(a*(w/2-.075),.158,b*(l/2-.08),.025,.038,'#c4d6df','y',12);
    const wheel=params.radius;for(const side of [-1,1]){
      const x=side*(w/2+.016+s*.16);m.cylinder(x,wheel,0,wheel,.096,'#27343e','x',28);m.cylinder(x,wheel,0,wheel*.61,.106,'#a1b8c0','x',24);
      m.cylinder(side*(w/2-.14-s*.05),wheel+.05+s*.15,0,.06,.16,'#507d88','x',24);
      m.cylinder(side*(w/2-.07-s*.05),wheel+.05+s*.15,0,.04,.07,'#b7a46b','x',20);
      for(const z of [-l*.34,l*.34])m.cylinder(side*(w*.28+s*.12),.057,z,.049,.07,'#435a63','x',16);
    }
    m.box(0,.155+s*.26,-.15,.30,.12,.29,'#caab58');m.box(0,.173+s*.26,-.15,.25,.025,.19,'#e3c775');
    m.box(0,.17+s*.37,.16,.33,.08,.23,'#427f7c');for(let j=0;j<6;j++)m.box(-.12+j*.047,.218+s*.37,.16,.024,.013,.17,'#bed4a4');
    m.box(0,.26+s*.48,0,w-.06,.08,l-.06,'#44a99b');
    m.box(0,.34+s*.67,0,w*.72,.055,l*.71,'#a8bcba');
    for(const side of [-1,1])m.cylinder(side*w*.32,.338+s*.70,l*.31,.052,.06,'#879e9f','y',24);
    m.cylinder(0,.405+s*.82,-l*.23,.081,.09,'#32444f','y',32);m.cylinder(0,.45+s*.82,-l*.23,.08,.023,'#b9d9d4','y',32);
    if(params.payload>0&&!params.exploded){m.box(0,.42,0,w*.65,.045,l*.59,'#b58a54');m.box(0,.56,0,w*.59,.22,l*.52,'#c4a471');}
    // datum grid, architectural perspective
    if(includeDatum){m.box(0,-.035,0,2.6,.04,2.6,'#273b48');for(let i=-6;i<=6;i++){m.box(i*.2,-.012,0,.005,.005,2.6,'#45606c');m.box(0,-.012,i*.2,2.6,.005,.005,'#45606c');}}
    return m;
  }
  /** Browser procedural concept mesh; does not claim CAD B-rep equivalence. Binary STL in mm. */
  exportSTL(params){
    const m=this.cadMesh({...params,exploded:false,payload:0},false),triangles=m.data.length/27;
    const data=new ArrayBuffer(84+50*triangles),dv=new DataView(data);
    const label='IRONWEAVE variant concept mesh (mm)';
    for(let i=0;i<label.length;i++)dv.setUint8(i,label.charCodeAt(i));
    dv.setUint32(80,triangles,true);
    for(let i=0;i<triangles;i++){const base=84+i*50,start=i*27;let off=base;
      for(let j=0;j<3;j++){dv.setFloat32(off,m.data[start+3+j],true);off+=4;}
      for(let v=0;v<3;v++)for(let j=0;j<3;j++){dv.setFloat32(off,m.data[start+v*9+j]*1000,true);off+=4;}
      dv.setUint16(off,0,true);
    }return data;
  }
  renderCAD(params){
    this.switch('cad');const s=params.exploded?1:0;
    this.render(this.cadMesh(params),[0,s?.57:.25,0],s?1.95:1.30,false);
  }
  render(mesh,center,size,drawStatic){
    const {canvas,gl}=this;const rect=canvas.getBoundingClientRect(),scale=Math.min(window.devicePixelRatio||1,1.7),W=Math.max(1,Math.round(rect.width*scale)),H=Math.max(1,Math.round(rect.height*scale));
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
    gl.viewport(0,0,W,H);gl.clearColor(.065,.095,.125,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const aspect=W/H,rad=50,eye=[center[0]+rad*Math.cos(this.phi)*Math.sin(this.theta),center[1]+rad*Math.sin(this.phi),center[2]+rad*Math.cos(this.phi)*Math.cos(this.theta)];
    const h=size/this.zoom,w=h*aspect;const scaleFit=drawStatic?Math.max(1,1.4/aspect):Math.max(1,1.05/aspect);
    this.vp=mul(ortho(-w*scaleFit/2,w*scaleFit/2,-h*scaleFit/2,h*scaleFit/2,.1,120),look(eye,center));gl.uniformMatrix4fv(this.uniform,false,this.vp);
    if(drawStatic)this.drawBuffer(this.staticBuf,this.staticCount);
    this.upload(this.dynamicBuf,mesh.data,gl.DYNAMIC_DRAW);this.drawBuffer(this.dynamicBuf,mesh.data.length/9);
  }
  project(p){const m=this.vp,x=p[0],y=p[1],z=p[2],nx=m[0]*x+m[4]*y+m[8]*z+m[12],ny=m[1]*x+m[5]*y+m[9]*z+m[13];return {x:(nx+1)*this.canvas.clientWidth/2,y:(1-ny)*this.canvas.clientHeight/2};}
}
