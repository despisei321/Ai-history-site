import { createScene } from './scene.js';
import { chapters } from './chapters.js';

const $ = selector => document.querySelector(selector);
const menu=$('dialog'), panel=$('.panel'), intro=$('.intro'), article=$('.article');
const number = i => String(i+1).padStart(2,'0');
let current=-1, timer, rotate;
const mobile=matchMedia('(max-width: 900px)');
const menuButton=$('#menu');
function button(parent,index,html,label) {
  const b=document.createElement('button');
  b.innerHTML=html;
  b.dataset.index=index;
  if(label) b.setAttribute('aria-label',label);
  b.addEventListener('click',()=>select(index));
  $(parent).append(b);
  return b;
}
button('.links',-1,'<svg><use href="#diamond"/></svg> Главное древо');
const points=chapters.map(({label},i)=>{
  button('nav',i,label);
  button('.links',i,`<small>${number(i)}</small> ${label}`);
  button('.pager',i,'',label);
  const point=button('#points',i,`<i></i><span>${number(i)} · ${label}</span>`,label);
  point.className='node';
  return point;
});
const navButtons=document.querySelectorAll('nav button');
function fill(index){
  const {title,art,alt,cards,sources}=chapters[index];
  $('.chapter').textContent=`Раздел ${number(index)} / 06`;
  article.innerHTML=`<h2 id="heading" tabindex="-1">${title}</h2><img src="assets/art/${art}.svg" alt="${alt}">`+
    cards.map(([date,heading,text])=>`<article><h3><b>${date}</b>${heading}</h3><p>${text}</p></article>`).join('');
  const refs=document.createElement('div');
  refs.className='sources';
  const label=document.createElement('span');
  label.textContent='Источники'; refs.append(label);
  for(const [name,url] of sources || []) {
    const link=document.createElement('a'); link.textContent=name; link.href=url;
    link.target='_blank'; link.rel='noopener noreferrer'; refs.append(link);
  }
  article.append(refs);
  article.scrollTop=0;
  $('.next span').textContent=index===5?'К древу':'Далее';
}

function select(index) {
  const reading=index>=0;
  const shouldFocus=menu.open || intro.contains(document.activeElement) ||
    $('#points').contains(document.activeElement) || panel.contains(document.activeElement);
  if(menu.open) menu.close();
  clearTimeout(timer);
  rotate?.(index);
  document.body.classList.toggle('reading',reading);
  intro.inert=reading;
  document.querySelectorAll('[data-index]').forEach(b=>{
    if(Number(b.dataset.index)===index) b.setAttribute('aria-current','page');
    else b.removeAttribute('aria-current');
  });
  points.forEach(p=>p.inert=reading);
  panel.classList.remove('open');
  panel.inert=true;
  current=index;
  if(mobile.matches) window.scrollTo(0,0);
  if(shouldFocus) (reading?(mobile.matches?menuButton:navButtons[index]):$('.brand')).focus({preventScroll:true});
  if(!reading) return;
  timer=setTimeout(()=>{
    fill(index);
    panel.inert=false;
    panel.classList.add('open');
    if(shouldFocus && mobile.matches) $('#heading').focus({preventScroll:true});
  },matchMedia('(prefers-reduced-motion: reduce)').matches?0:290);
}

$('.brand').onclick=$('.panel .close').onclick=()=>select(-1);
$('#start').onclick=()=>select(0);
$('.prev').onclick=()=>select(current-1);
$('.next').onclick=()=>select(current===5?-1:current+1);
menuButton.onclick=()=>{menu.showModal();menuButton.setAttribute('aria-expanded','true');};
menu.addEventListener('close',()=>menuButton.setAttribute('aria-expanded','false'));
$('dialog .close').onclick=()=>menu.close();
menu.onclick=e=>{if(e.clientX<menu.getBoundingClientRect().left) menu.close()};
$('#reset').onclick=()=>rotate?.(current);
const full=$('#full');
if(!document.fullscreenEnabled) full.hidden=true;
full.onclick=async()=>{
  try { if(document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen(); } catch { full.title='Полноэкранный режим недоступен'; }
};
document.addEventListener('fullscreenchange',()=>{
  const active=!!document.fullscreenElement;
  full.title=active?'Выйти из полноэкранного режима':'На весь экран';
  full.setAttribute('aria-label',full.title);
  full.setAttribute('aria-pressed',String(active));
});
document.addEventListener('keydown',e=>{
  if(menu.open||e.altKey||e.ctrlKey||e.metaKey) return;
  if(e.key==='Escape' && current>=0) select(-1);
  if(e.target.closest?.('a,input,textarea,select') || e.isComposing) return;
  if(e.key==='ArrowRight') {e.preventDefault();select(current===5?-1:current+1);}
  if(e.key==='ArrowLeft') {e.preventDefault();select(current<0?5:current-1);}
});
try {
  rotate=createScene($('canvas'),(i,x,y,z)=>{
    const point=points[i];
    point.style.transform=`translate3d(${x}px,${y}px,0)`;
    point.style.zIndex=Math.round(100000*(1-z)).toString();
  });
} catch(error) {
  console.error(error);
  document.body.classList.add('no-webgl');
  for(const s of ['#points','#reset','.hint','canvas']) $(s).style.display='none';
  $('#error').hidden=false;
}
