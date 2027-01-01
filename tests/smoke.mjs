import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {chapters} from '../js/chapters.js';
import {growTree} from '../js/tree.js';

const model=growTree();
assert.equal(chapters.length,6);
assert.equal(model.anchors.length,6);
const names=new Set();
for(const chapter of chapters){
  assert(chapter.label && chapter.title && chapter.alt);
  assert(!names.has(chapter.label));names.add(chapter.label);
  assert(existsSync(new URL('../assets/art/'+chapter.art+'.svg',import.meta.url)));
  assert(chapter.cards.length>=2);
  assert(chapter.sources.length>=1);
  for(const [name,url] of chapter.sources){assert(name);assert.equal(new URL(url).protocol,'https:');}
}
for(const [name,buffer] of Object.entries(model)){
  if(name==='anchors'){for(const v of buffer)assert(v.toArray().every(Number.isFinite));continue;}
  assert.equal(buffer.position.length/3,buffer.data.length/4);
  assert(buffer.position.every(Number.isFinite));
  assert(buffer.data.every(Number.isFinite));
  if(name==='branches')assert.equal(buffer.position.length%6,0);
}
assert(model.branches.position.length/3>100000);
console.log('PASS model: six sections and anchors, finite geometry, all illustrations and source links present.');
console.log('Vertex counts:',Object.fromEntries(Object.entries(model).filter(([k])=>k!=='anchors').map(([k,v])=>[k,v.position.length/3])));

// Exercise the real navigation module with a lightweight DOM, mocked renderer,
// and actual asynchronous transitions. This is not a WebGL/browser test.
const registry={};
const doc={activeElement:null,fullscreenEnabled:false};
class Element {
  constructor(name=''){this.name=name;this.children=[];this.dataset={};this.attributes={};this.style={};this.inert=false;this.open=false;this.listeners={};this.scrollTop=0;this.hidden=false;this._html='';this.textContent='';const c=new Set();this.classList={add:x=>c.add(x),remove:x=>c.delete(x),contains:x=>c.has(x),toggle:(x,y)=>{y?c.add(x):c.delete(x);}};}
  set innerHTML(str){this._html=str;this.children=[];if(str.includes('id="heading"')){const el=new Element('heading');registry['#heading']=el;el.textContent=str.match(/<h2[^>]*>(.*?)<\/h2>/)?.[1];this.children.push(el);}}
  get innerHTML(){return this._html;}
  append(...items){this.children.push(...items);}
  contains(el){return this===el||this.children.some(e=>e.contains?.(el));}
  addEventListener(name,fn){this.listeners[name]=fn;}
  setAttribute(k,v){this.attributes[k]=v;}
  removeAttribute(k){delete this.attributes[k];}
  focus(){doc.activeElement=this;}
  click(){if(this.inert)return;this.focus();this.listeners.click?.();this.onclick?.();}
  showModal(){this.open=true;}
  close(){this.open=false;this.listeners.close?.();}
  getBoundingClientRect(){return {left:400};}
}
for(const name of ['dialog','.panel','.intro','.article','#menu','.links','nav','.pager','#points','.chapter','.next span','.brand','.panel .close','#start','.prev','.next','dialog .close','#reset','#full','canvas','.hint','#error'])registry[name]=new Element(name);
registry['dialog'].append(registry['.links'],registry['dialog .close']);
registry['.panel'].append(registry['.article'],registry['.prev'],registry['.next'],registry['.panel .close'],registry['.pager']);
registry['.intro'].append(registry['#start']);
const all=()=>Object.values(registry).flatMap(e=>[e,...e.children]).filter((e,i,a)=>a.indexOf(e)===i);
doc.querySelector=name=>registry[name];
doc.querySelectorAll=name=>name==='nav button'?registry.nav.children:name==='[data-index]'?all().filter(e=>e.dataset.index!==undefined):[];
doc.createElement=()=>new Element;
doc.body=new Element('body');
doc.listeners={};doc.addEventListener=(name,fn)=>doc.listeners[name]=fn;
globalThis.document=doc;
globalThis.window={scrollTo(){}};
let mobile=false,reduced=false;
globalThis.matchMedia=q=>({get matches(){return q.includes('max-width')?mobile:reduced;}});
const rotations=[];
globalThis.__fakeScene=(c,cb)=>i=>rotations.push(i);
let code=readFileSync(new URL('../js/main.js',import.meta.url),'utf8')
  .replace("import { createScene } from './scene.js';","const createScene=globalThis.__fakeScene;")
  .replace("'./chapters.js'",JSON.stringify(new URL('../js/chapters.js',import.meta.url).href));
await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const panel=registry['.panel'], nav=registry.nav.children;
assert.equal(nav.length,6);
for(let i=0;i<6;i++){
  nav[i].click(); await wait(310);
  assert.equal(registry['#heading'].textContent,chapters[i].title);
  assert(panel.classList.contains('open'));assert.equal(panel.inert,false);
  assert.equal(nav[i].attributes['aria-current'],'page');
  assert.equal(registry['.article'].children.at(-1).children.length,chapters[i].sources.length+1);
}
// A user must be able to select all six projected nodes without returning home.
const nodes=registry['#points'].children;
assert.equal(nodes.length,6);
assert(nodes.every(n=>!n.inert),'All nodes stay interactive in reading mode');
for(let i=0;i<6;i++){
  nodes[i].click();await wait(310);
  assert.equal(registry['#heading'].textContent,chapters[i].title);
  assert.equal(rotations.at(-1),i);
  assert.equal(nodes[i].attributes['aria-current'],'page');
  assert(nodes.every((n,j)=>j===i||!n.attributes['aria-current']));
  assert.equal(doc.activeElement,nodes[i],'Point navigation retains keyboard focus');
}
nodes[0].click();nodes[1].click();nodes[4].click();await wait(310);
assert.equal(registry['#heading'].textContent,chapters[4].title);
assert.equal(rotations.at(-1),4);
const css=readFileSync(new URL('../style.css',import.meta.url),'utf8');
assert(!/\.reading\s+\.node:not\(\[aria-current\]\)\s*\{[^}]*?(?:opacity\s*:\s*0(?:[;}]|\s)|pointer-events\s*:\s*none)/s.test(css),'Inactive nodes cannot be hidden or disabled in reading mode');
nav[0].click();nav[1].click();nav[4].click();await wait(310);
assert.equal(registry['#heading'].textContent,chapters[4].title);
assert.equal(rotations.at(-1),4);
registry['#menu'].click();assert(registry.dialog.open);
registry['.links'].children[2].click();await wait(310);
assert(!registry.dialog.open);assert.equal(registry['#heading'].textContent,chapters[1].title);
mobile=true;
nodes[3].click();await wait(310);
assert.equal(registry['#heading'].textContent,chapters[3].title);
assert.equal(doc.activeElement,nodes[3]);
registry['#menu'].click();registry['.links'].children[5].click();await wait(310);
assert.equal(registry['#heading'].textContent,chapters[4].title);
assert.equal(doc.activeElement,registry['#heading']);
registry['.next'].click();await wait(310);assert.equal(registry['#heading'].textContent,chapters[5].title);
registry['.next'].click();assert(!panel.classList.contains('open'));assert.equal(rotations.at(-1),-1);
reduced=true;registry['#start'].click();await wait(10);assert(panel.classList.contains('open'));
registry['.panel .close'].click();assert(!panel.classList.contains('open'));
console.log('PASS navigation: all chapters, rapid selection, menu, mobile focus, next/home, reduced motion.');
