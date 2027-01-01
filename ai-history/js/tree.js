import { Vector3 as V, CatmullRomCurve3 } from '../vendor/three.module.min.js';

const { sin, cos, PI } = Math;
const tau = PI * 2;
const mix = (a,b,t) => a+(b-a)*t;

// Shared line and point buffers. The fourth coordinate of a point in the
// shader is its path distance, so a signal can travel across a whole branch.
export function growTree() {
  let seed = 92427;
  const rand = () => (seed = Math.imul(1664525, seed)+1013904223 >>> 0) / 4294967296;
  const signed = () => rand()*2-1;
  const jitter = r => new V(signed()*r,signed()*r,signed()*r);
  const buffer = () => ({position:[], data:[]});
  const branches = buffer(), nodes = buffer(), dust = buffer(), stars = buffer();
  const anchors = [];
  function add(buf, p, a, r, id, d) {
    buf.position.push(p.x,p.y,p.z);
    buf.data.push(a,r,id,d);
  }
  function line(a,b,light,id,d1,d2,end=light) {
    add(branches,a,light,0,id,d1);
    add(branches,b,end,0,id,d2);
  }
  function spark(p,id,d,size=1, power=1) {
    add(nodes,p, power, size, id, d);
  }

  // Subdivide off axis at several scales to form tapering, forked dendrites.
  function nerve(a,b,id,light,depth,d,span,rough=.135) {
    if(!depth) {
      line(a,b,light,id,d,d+span,light*.87);
      if(rand()<.32) add(dust,b.clone().add(jitter(.055)),rand()*.7,rand()*2.2+.65,id,d+span);
      return;
    }
    const mid = a.clone().lerp(b,.5).add(jitter(a.distanceTo(b)*rough));
    nerve(a,mid,id,light,depth-1,d,span/2,rough);
    nerve(mid,b,id,light*.88,depth-1,d+span/2,span/2,rough);
    if(depth>1 && rand()<.39) {
      const tip=mid.clone().lerp(b,.56).add(jitter(mid.distanceTo(b)*.8));
      nerve(mid,tip,id,light*.71,depth-2,d+span/2,span*.4);
      spark(tip,id,d+span*.9,1+rand()*2.5,.65);
    }
  }

  // A single curved leader. Every bough starts on this spline, so the
  // junctions stay connected from behind and in profile.
  const path = points => new CatmullRomCurve3(points.map(p=>p.isVector3?p:new V(...p)));
  const trunk=path([
    [0,-3.18,0],[-.09,-2.79,.02],[.045,-2.11,.07],[-.13,-1.36,-.05],
    [-.04,-.83,-.1],[.22,-.28,.06],[.12,.33,.15],[.4,.94,.13],
    [.28,1.52,-.08],[.02,1.86,-.18],[-.14,2.38,-.1],[-.02,2.93,0],[-.25,3.37,.12]
  ]);
  const up = new V(0,1,0);
  const terminals = [];

  // Parallel transport keeps a cross section perpendicular to the curve
  // through its bends. Each fibre has its own radius and twist.
  function fibres(curve,id,count,width,d0,d1,light,root=false) {
    const steps=(curve.points.length-1)*7;
    const axis=curve.getPoints(steps);
    const frames=[];
    let u=new V(.7,0,.7);
    for(let i=0;i<=steps;i++) {
      const t=i/steps;
      const dir=curve.getTangent(t);
      const v=new V().crossVectors(dir,u).normalize();
      u=new V().crossVectors(v,dir).normalize();
      frames.push({u,v,w:width(t),d:mix(d0,d1,t)});
    }
    for(let j=0;j<count;j++){
      const phase=tau*(j*.618+rand()*.1), twist=signed()*1.75+2.6;
      const r=.15+.85*rand()**.48;
      const strength=light*(.34+rand()**3*1.65);
      const zone=id<0?j%6:id;
      let prev,prevLight;
      for(let k=0;k<=steps;k++){
        const t=k/steps, {u,v,w,d}=frames[k];
        const angle=phase+t*twist+.23*sin(12*t+phase);
        const radius=w*r*(1+.13*sin(19*t+phase*4)+.065*signed());
        const p=axis[k].clone().addScaledVector(u,radius*cos(angle))
          .addScaledVector(v,radius*sin(angle)).add(jitter(.004+.012*w));
        const a=strength*(.82+.18*sin(phase+9*t))*(root?(1-t)**.95:1-.52*t);
        if(k) line(prev,p,prevLight,zone,frames[k-1].d,d,a);
        if(rand()<.24) add(dust,p.clone().add(jitter(w*.38+.04)),rand()*.78,rand()*1.7+.55,zone,d);
        if(rand()<.032) spark(p,zone,d,1.25+rand()**3*2.7,.67+rand()*.52);
        prev=p;prevLight=a;
      }
    }
  }

  const distance=t=>2+t*5.2;
  fibres(trunk,-1,96,t=>.012+.365*(1-t)**1.47+.28*Math.exp(-t*23),2,7.2,.37);

  // Exposed roots leave the base at different elevations, then divide.
  for(let i=0;i<36;i++) {
    const angle=i*2.39996, extent=1.75+rand()*3.05;
    const dir=new V(cos(angle),0,sin(angle));
    const cross=new V(-dir.z,0,dir.x);
    const start=rand()*.115;
    const points=[trunk.getPoint(start)];
    for(const t of [.12,.26,.45,.72,1]){
      const p=dir.clone().multiplyScalar(.16+t*extent)
        .addScaledVector(cross,signed()*(.13+t*.38));
      p.y=-3.36+.63*Math.exp(-7*t)-.11*t+signed()*.12;
      points.push(p);
    }
    const root=path(points);
    fibres(root,i%6,8,t=>.18*(1-t)**2+.008,distance(start),0,.188,true);
    for(let k=0;k<8;k++){
      const t=.19+rand()*.78, a=root.getPoint(t);
      const b=a.clone().addScaledVector(dir,.12+rand()*.83)
        .addScaledVector(cross,signed()*.84);
      b.y-=rand()*.3;
      nerve(a,b,i%6,.38*(1-t),4,2*(1-t),-.6);
    }
  }

  // Terminal branches fork in local 3D space. A progressively smaller
  // opening angle and radius leave dark gaps between groups of synapses.
  function fork(origin,dir,length,id,d,level) {
    const drift=jitter(.19);
    const end=origin.clone().addScaledVector(dir,length).addScaledVector(drift,length);
    const radial=Math.hypot(end.x,end.z);
    if(radial>4.1) { end.x*=4.1/radial; end.z*=4.1/radial; }
    end.y=Math.min(end.y,3.62-.042*radial*radial+.11*signed());
    const next=d+length*.68;
    const mid=origin.clone().lerp(end,.49).add(jitter(.13*length));
    if(level>1) {
      const radius=.011*level;
      const curve=path([origin,mid,end]);
      fibres(curve,id,level+1,t=>radius*(1-t*.87),d,next,.35);
    } else {
      nerve(origin,mid,id,.43,2,d,(next-d)*.5);
      nerve(mid,end,id,.4,2,(d+next)/2,(next-d)*.5);
    }
    spark(end,id,next,1.2+rand()**3*3.1,.68+rand()*.62);
    if(!level){
      terminals.push({end,id,next});
      for(let i=0;i<6;i++) {
        const p=end.clone().add(jitter(.04+rand()*.14));
        add(dust,p,.27+rand()*.59,.58+rand()**2*1.8,id,next);
        if(i<2) nerve(end,p,id,.21,1,next,.14);
      }
      return;
    }
    const normal=new V().crossVectors(dir,Math.abs(dir.y)>.93?new V(1,0,0):up).normalize();
    const binormal=new V().crossVectors(normal,dir);
    const base=rand()*tau;
    const count=rand()<.44?3:2;
    for(let i=0;i<count;i++){
      const phi=base+i*tau/count;
      const spread=i===0?.34:.64+rand()*.68;
      const child=dir.clone().addScaledVector(normal,spread*cos(phi))
        .addScaledVector(binormal,spread*sin(phi)).addScaledVector(up,.17);
      if(end.y>2.9) child.y*=.44;
      fork(i===2?mid:end,child.normalize(),length*(.55+rand()*.26),id,next,level-1);
    }
  }

  // Each chapter has a primary fork and supporting boughs in depth.
  // Entries give the chapter, height on the leader, girth, and knots.
  const limbs=[
    [0,.28,.18, [-.66,-.8,.16],[-1.32,-.46,.36],[-2.25,-.36,.74],[-2.89,.16,.92],[-3.72,.38,.9]],
    [1,.39,.155,[-.5,.04,-.18],[-.95,.77,-.46],[-1.92,1.1,-.82],[-2.5,1.61,-1.22],[-3.18,1.81,-1.13]],
    [2,.55,.13,[.01,1.13,.53],[-.58,1.58,1.13],[-.78,2.33,1.4],[-1.48,2.66,1.63],[-1.72,3.01,1.49]],
    [3,.65,.11,[.91,1.55,-.44],[1.34,2.22,-.85],[1.74,2.64,-1.46],[2.43,2.89,-1.41]],
    [4,.44,.17,[.87,.15,.35],[1.65,.42,.55],[2.16,1.25,.78],[2.9,1.54,1.21],[3.32,2.03,1.41]],
    [5,.32,.145,[.74,-.61,-.3],[1.51,-.47,-.6],[2.59,.04,-.78],[3.22,.04,-1.1],[3.77,.57,-.93]],
    [0,.38,.115,[-.35,-.1,1.04],[-.82,.38,1.98],[-1.18,.37,2.86],[-1.57,.96,3.43]],
    [1,.29,.145,[-.21,-.57,-1.07],[-.64,-.42,-1.81],[-.91,.37,-2.52],[-1.27,.53,-3.6]],
    [2,.68,.095,[-.52,1.76,-.8],[-1.12,2.31,-.86],[-1.66,2.82,-.79]],
    [3,.51,.125,[.45,.82,-.97],[.35,1.42,-1.72],[.05,1.97,-2.46],[.28,2.14,-3.03]],
    [4,.49,.11,[.62,.65,1.18],[.94,1.31,1.84],[1.1,1.54,2.53],[.83,2.05,2.98]],
    [5,.36,.13,[.63,-.39,-.88],[1.47,-.03,-1.67],[1.57,.6,-2.34],[2.19,1.14,-2.95]],
    [2,.74,.08,[-.03,2.33,.75],[.18,2.87,.91],[.67,3.23,1.16]],
    [5,.26,.118,[.55,-.97,.59],[1.25,-.56,1.13],[1.57,-.37,2.06],[2.11,.09,2.69]]
  ];
  for(const [id,t0,girth,...knots] of limbs){
    const curve=path([trunk.getPoint(t0),...knots]);
    const d0=distance(t0), span=curve.getLength()*.72;
    fibres(curve,id,Math.round(215*girth),t=>girth*(1-t)**1.07+.013,d0,d0+span,.32);
    if(!anchors[id]) anchors[id]=curve.getPoint([.69,.67,.59,.56,.74,.65][id]);
    const n=knots.length*2;
    for(let i=0;i<n;i++){
      const t=.26+.74*i/(n-1);
      const a=curve.getPoint(t), tangent=curve.getTangent(t);
      const yaw=(i%2?1:-1)*(.43+rand()*.96);
      const dir=tangent.applyAxisAngle(up,yaw);
      dir.y+=rand()*.85+(a.y<1?.27:-.14);
      const length=(.48+rand()*.41)*(1-t*.32);
      fork(a,dir.normalize(),length,id,d0+t*span,3);
      spark(a,id,d0+t*span,2+rand()*3,1.25);
    }
  }

  // A sparse local network between adjacent twigs, never across the whole crown.
  const cells=new Map();
  for(const {end,id,next} of terminals) {
    const key=[end.x,end.y,end.z].map(x=>Math.floor(x/.55)).join('/');
    const neighbor=cells.get(key);
    if(neighbor && end.distanceTo(neighbor)<.57) nerve(end,neighbor,id,.22,2,next,.27);
    cells.set(key,end);
    for(let i=0;i<4;i++){
      const p=end.clone().add(jitter(.24*rand()));
      add(dust,p,.3+rand()*.63,.75+rand()**3*1.77,id,next);
    }
  }
  for(let i=0;i<2500;i++){
    const p=new V(signed()*13,signed()*7,signed()*7);
    add(stars,p,.21+rand()**2*.53,.88+rand()**3*1.87,-1,rand()*6);
  }
  return {branches,nodes,dust,stars,anchors};
}