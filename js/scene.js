import * as THREE from '../vendor/three.module.min.js';
import { growTree } from './tree.js';

const vertex = `
  attribute vec4 info;
  uniform float seconds, pixelScale, activeZone, pulse;
  varying vec3 tint;
  varying float radius;
  void main() {
    vec4 pos = modelViewMatrix * vec4(position,1.);
    gl_Position = projectionMatrix * pos;
    float z = -pos.z;
    float d = info.w;
    float phase = position.x*1.1+position.z*.86;
    float selected = 1.-step(.4,abs(activeZone-info.z));
    float wave = pow(max(0.,cos(d*1.18-seconds*1.08+info.z*.76)),8.);
    float bolt = exp(-2.2*pow(abs(d-pulse*6.4),2.));
    float energy = .87 + wave*.5;
    float depth = mix(.32,1.17,smoothstep(15.,23.,38.-z));
    float a = info.x;
    vec3 blue = mix(vec3(.25,.48,.72),vec3(.65,.84,1.),.5+.47*sin(phase+d*.85));
    #ifdef POINTS
      radius = info.y*pixelScale*19./z;
      gl_PointSize = max(1.,radius);
      a *= min(1.,radius);
      blue = mix(blue,vec3(.95,.99,1.),.37+smoothstep(1.,4.,info.y)*.59);
      energy += .13*sin(phase*12.+seconds*1.13);
    #endif
    #ifdef SKY
      energy = .86+.12*sin(seconds*.9+phase);
      depth=1.;
      blue=mix(vec3(.25,.55,1.),vec3(.89,.94,1.),.5+.5*sin(phase));
    #else
      if(activeZone>-.5) {
        energy *= mix(.78,1.22,selected);
        energy += selected*bolt*1.7;
        blue = mix(blue,vec3(.59,.97,1.),selected*(.22+.68*bolt));
      }
    #endif
    tint = blue*a*energy*depth;
  }`;
const fragment = `
  varying vec3 tint;
  varying float radius;
  void main(){
    float glow = 1.;
    #ifdef POINTS
      vec2 uv=gl_PointCoord*2.-1.;
      float r=dot(uv,uv);
      glow = 1.-smoothstep(.20,1.,r);

    #endif
    gl_FragColor=vec4(tint*glow,1.);
  }`;

export function createScene(canvas, onProject) {
  const renderer = new THREE.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'high-performance'});
  const camera = new THREE.PerspectiveCamera(29.49,1,.1,80);
  camera.position.z=19;
  renderer.setClearColor(0x000000,1);
  const scene=new THREE.Scene(), tree=new THREE.Group();
  scene.add(tree);
  const model=growTree();
  const uniforms = {
    seconds:{value:0}, pixelScale:{value:1}, activeZone:{value:-1}, pulse:{value:8}
  };
  function layer(parent,buf,points,sky=false) {
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(buf.position,3));
    geo.setAttribute('info',new THREE.Float32BufferAttribute(buf.data,4));
    const material=new THREE.ShaderMaterial({
      vertexShader:vertex, fragmentShader:fragment,
      uniforms, defines:{POINTS:points, SKY:sky},
      transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,depthTest:false
    });
    const object=points ? new THREE.Points(geo,material) : new THREE.LineSegments(geo,material);
    parent.add(object);
    return object;
  }
  layer(tree,model.branches,false);
  layer(tree,model.nodes,true);
  const dust=layer(tree,model.dust,true);
  const stars=layer(scene,model.stars,true,true);

  const narrow=matchMedia('(max-width: 900px)');
  let width, height, quality=1, time=0, selected=-1, start=0, drag;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let current={x:0,y:0,slide:0}, from={...current}, to={...current}, progress=1;
  function size() {
    width=Math.max(1,canvas.clientWidth); height=Math.max(1,canvas.clientHeight);
    camera.aspect=width/height;
    camera.updateProjectionMatrix();
    const dpr=Math.min(devicePixelRatio,narrow.matches?1.35:1.75,Math.sqrt((narrow.matches?600000:2650000)/(width*height)))*quality;
    renderer.setPixelRatio(dpr);
    renderer.setSize(width,height,false);
    uniforms.pixelScale.value=dpr*height/850;
    dust.geometry.setDrawRange(0, Math.floor(quality*(narrow.matches?.66:1)*dust.geometry.attributes.position.count));
    stars.geometry.setDrawRange(0, Math.floor((narrow.matches?.64:1)*stars.geometry.attributes.position.count));
  }
  size();
  window.addEventListener('resize',size);
  new ResizeObserver(size).observe(canvas);
  narrow.addEventListener('change',size);
  function rotate(index) {
    selected=index;
    start=performance.now();
    uniforms.activeZone.value=index;
    const point=model.anchors[index];
    const y=point ? -Math.atan2(point.x,point.z) : 0;
    const delta=y-current.y;
    from={...current};
    to={x:point ? (point.y-1.54)*.075 : 0,
        y:current.y+Math.atan2(Math.sin(delta),Math.cos(delta)),slide:point ? 1 : 0};
    drag=null;
    progress=0;
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0) return;
    drag={x:e.clientX,y:e.clientY,rx:current.x,ry:current.y};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(!drag) return;
    const y=drag.ry+(e.clientX-drag.x)*.006;
    const x=THREE.MathUtils.clamp(drag.rx+(e.clientY-drag.y)*.0035,-.29,.29);
    current={x,y,slide:current.slide};
    from={...current}; to={x,y,slide:selected<0?0:1};
    progress=0;
  };
  canvas.onlostpointercapture=()=>drag=null;

  let last=0,count=0,elapsed=0;
  const screen=new THREE.Vector3();
  function frame(now) {
    const dt=Math.max(0,Math.min(.2,(now-last)/1000));
    last=now;
    if(document.hidden) {count=elapsed=0; return;}
    if(!reduced.matches) time+=dt;
    uniforms.seconds.value=time;
    uniforms.pulse.value=reduced.matches?8:(now-start)/1000;
    if(progress<1){
      progress=reduced.matches?1:Math.min(1,progress+dt/.82);
      const t=1-(1-progress)**4;
      for(const key of ['slide','x','y']) current[key]=THREE.MathUtils.lerp(from[key],to[key],t);
    }
    const slide=current.slide;
    tree.rotation.set(current.x+.019*Math.cos(time*.44),current.y+.068*Math.sin(time*.32),0,'XYZ');
    // Offset the view, keeping the trunk on the camera's optical axis.
    camera.projectionMatrix.elements[8]=narrow.matches?0:-(.161-slide*.372)*2;
    tree.position.set(0,-.21,0);
    tree.scale.setScalar(narrow.matches ? Math.min(1.13,camera.aspect/1.04) : Math.min(1,camera.aspect/1.61)*(1-slide*.055));
    stars.rotation.z=.022*Math.sin(time*.076);
    renderer.render(scene,camera);
    model.anchors.forEach((point,i)=>{
      screen.copy(point).applyMatrix4(tree.matrixWorld).project(camera);
      onProject(i,(screen.x+1)*width/2,(1-screen.y)*height/2,screen.z);
    });
    elapsed+=dt;
    if(++count>=80){
      const fps=count/elapsed;
      const next=fps<38?Math.max(narrow.matches?.65:.84,quality-.075):fps>56?Math.min(1,quality+.075):quality;
      if(Math.abs(next-quality)>.01){quality=next;size();}
      count=elapsed=0;
    }
  }
  renderer.setAnimationLoop(frame);
  return rotate;
}
