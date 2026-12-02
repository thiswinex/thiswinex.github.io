'use strict';
const q=(selector,parent=document)=>parent.querySelector(selector);
const key='vividlog-spatiotemporal-lab-saved';
let saved=new Set();
try {saved=new Set(JSON.parse(localStorage.getItem(key)||'[]'));} catch {}

function arc(template){return q(template).content.firstElementChild.cloneNode(true);}
function text(tag,value){const element=document.createElement(tag);element.textContent=value;return element;}
function anchor(value,url){const element=text('a',value);element.href=url;return element;}
function update(){
  const panels=[...document.querySelectorAll('[data-mechanism]')];
  q('#saved-count').textContent=panels.filter(p=>saved.has(p.dataset.mechanism)).length;
  const only=q('#saved-only').getAttribute('aria-pressed')==='true';
  for(const panel of panels){
    const marked=saved.has(panel.dataset.mechanism);
    const toggle=q('.save',panel);
    toggle.textContent=marked?'已选':'选这款';
    toggle.setAttribute('aria-pressed',marked);
    panel.hidden=only&&!marked;
    if(panel.hidden) for(const film of panel.querySelectorAll('video')) film.pause();
  }
}
function filmCard(film,spec){
  const card=arc('#film-template');
  card.dataset.film=film.id;
  const player=q('video',card);
  player.src=film.video;player.poster=film.poster;
  player.setAttribute('aria-label',`${spec.name} ${film.group_label}`);
  player.addEventListener('play',()=>{
    for (const other of document.querySelectorAll('video')) if (other!==player) other.pause();
  });
  q('h3',card).textContent=film.group_label;
  q('.spec',card).textContent=`${film.seconds.toFixed(2)} 秒 · 30 fps`;
  const figure=q('.steps-image',card);
  figure.href=film.storyboard;
  q('img',figure).src=film.storyboard;
  q('img',figure).alt=spec.steps.join('、');
  for(const [i,step] of spec.steps.entries()) q('.steps',card).append(text('span',`${i+1} ${step}`));
  q('.motion',card).href=film.motion;
  q('.overview',card).href=film.overview;
  q('.download',card).href=film.video;
  return card;
}
function mechanismCard(spec){
  const panel=arc('#mechanism-template');
  panel.dataset.mechanism=spec.id;panel.id=spec.id;
  q('.code',panel).textContent=spec.id;
  q('h2',panel).textContent=spec.name;
  q('.mechanism-copy',panel).textContent=spec.description;
  q('.reels',panel).append(...spec.films.map(film=>filmCard(film,spec)));
  q('.save',panel).onclick=()=>{
    if(saved.has(spec.id)) saved.delete(spec.id);else saved.add(spec.id);
    try {localStorage.setItem(key,JSON.stringify([...saved]));} catch {}
    update();
  };
  return panel;
}
async function display(){
  const response=await fetch('lab-data.json');if(!response.ok)throw new Error('gallery data unavailable');
  const data=await response.json();
  for(const spec of data.mechanisms){
    q('#jump').append(anchor(spec.id,`#${spec.id}`));
    q('#reels').append(mechanismCard(spec));
  }
  q('#saved-only').onclick=({currentTarget})=>{
    currentTarget.setAttribute('aria-pressed',currentTarget.getAttribute('aria-pressed')!=='true');update();
  };
  const list=text('dl','');
  for(const row of data.curation.story){
    const status=row.slots.length===row.requested?'':`（输出 ${row.slots.length} 格）`;
    list.append(text('dt',`${row.requested} 格方案${status}`),text('dd',row.slots.join(' → ')));
  }
  q('#story').append(text('p',data.curation.note),list);
  for(const score of data.music) q('#music').append(anchor(score.title,score.source_url));
  update();
  if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
display().catch(()=>q('#reels').textContent='样片资料暂未加载，请刷新页面。');
