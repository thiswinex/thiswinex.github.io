'use strict';
const q=(selector,parent=document)=>parent.querySelector(selector);
const key='vividlog-spatiotemporal-lab-saved';
const types=[
  {id:'all',label:'全部'},
  {id:'interaction',label:'拟真交互',mechanisms:['P01','P03','P09','P10','P16']},
  {id:'time',label:'时间戏法',mechanisms:['P02','P12','P13']},
  {id:'space',label:'3D空间与穿梭',mechanisms:['P04','P05','P06','P14','P15']},
  {id:'breakthrough',label:'抠像与介质破界',mechanisms:['P07','P08','P11']},
];
let saved=new Set();
try {
  const stored=JSON.parse(localStorage.getItem(key)||'[]');
  if(Array.isArray(stored))saved=new Set(stored);
} catch {}
let activeType='all';
let playing=null;

function arc(template){return q(template).content.firstElementChild.cloneNode(true);}
function text(tag,value){const element=document.createElement(tag);element.textContent=value;return element;}
function anchor(value,url){const element=text('a',value);element.href=url;return element;}
function matches(id){
  return activeType==='all'||types.find(type=>type.id===activeType).mechanisms.includes(id);
}
function onlySaved(){return q('#saved-only').getAttribute('aria-pressed')==='true';}
function update(){
  const panels=[...document.querySelectorAll('[data-mechanism]')];
  q('#saved-count').textContent=panels.filter(p=>saved.has(p.dataset.mechanism)).length;
  for(const button of document.querySelectorAll('[data-filter]')){
    button.setAttribute('aria-pressed',button.dataset.filter===activeType);
  }
  let visibleMechanisms=0;
  let visibleFilms=0;
  for(const panel of panels){
    const id=panel.dataset.mechanism;
    const marked=saved.has(id);
    const toggle=q('.save',panel);
    toggle.textContent=marked?'已选':'选这款';
    toggle.setAttribute('aria-pressed',marked);
    panel.hidden=!matches(id)||(onlySaved()&&!marked);
    if(panel.hidden) for(const film of panel.querySelectorAll('video')) film.pause();
    else{
      visibleMechanisms++;
      visibleFilms+=panel.querySelectorAll('[data-film]').length;
    }
  }
  q('#result-count').textContent=`显示 ${visibleMechanisms} 款机制 · ${visibleFilms} 条样片`;
  const empty=q('#no-results');
  empty.textContent=onlySaved()?'当前筛选没有已选机制。':'当前类型暂无样片。';
  empty.hidden=visibleMechanisms>0;
}
function revealMechanism(id){
  const panel=document.getElementById(id);
  if(!panel?.matches('[data-mechanism]'))return;
  if(!matches(id))activeType='all';
  if(onlySaved()&&!saved.has(id))q('#saved-only').setAttribute('aria-pressed','false');
  update();
  panel.scrollIntoView();
}
function filmCard(film,spec){
  const card=arc('#film-template');
  card.dataset.film=film.id;
  const player=q('video',card);
  player.src=film.video;player.poster=film.poster;
  player.setAttribute('aria-label',`${spec.name} ${film.group_label}`);
  player.addEventListener('play',()=>{
    if(playing&&playing!==player)playing.pause();
    playing=player;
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
  for(const type of types){
    const count=type.mechanisms
      ?data.mechanisms.filter(spec=>type.mechanisms.includes(spec.id)).length
      :data.mechanisms.length;
    const button=text('button',`${type.label} ${count}`);
    button.type='button';
    button.dataset.filter=type.id;
    button.setAttribute('aria-controls','reels');
    button.onclick=()=>{activeType=type.id;update();};
    q('#filters').append(button);
  }
  for(const spec of data.mechanisms){
    const jump=anchor(spec.id,`#${spec.id}`);
    jump.onclick=event=>{
      if(!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey)revealMechanism(spec.id);
    };
    q('#jump').append(jump);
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
  if(location.hash)revealMechanism(location.hash.slice(1));
  window.addEventListener('hashchange',()=>revealMechanism(location.hash.slice(1)));
}
display().catch(()=>q('#reels').textContent='样片资料暂未加载，请刷新页面。');
