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
let edition='v2';
const updates=[];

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
function filmCard(film,spec,review){
  const card=arc('#film-template');
  card.dataset.film=film.id;
  const player=q('video',card);
  player.setAttribute('aria-label',`${spec.name} ${film.group_label}`);
  player.addEventListener('play',()=>{
    if(playing&&playing!==player)playing.pause();
    playing=player;
  });
  q('h3',card).textContent=film.group_label;
  const figure=q('.steps-image',card);
  q('img',figure).alt=spec.steps.join('、');
  for(const [i,step] of spec.steps.entries()) q('.steps',card).append(text('span',`${i+1} ${step}`));
  const note=review?.films[film.id];
  if(note){
    const element=q('.film-review',card);
    element.textContent=`V1 评审 · ${note}`;
    element.hidden=false;
  }
  function displayEdition(){
    const selected=edition==='v2'?film.v2:film;
    card.dataset.edition=edition;
    player.src=selected.video;
    player.poster=selected.poster;
    q('.spec',card).textContent=`${edition.toUpperCase()} · ${selected.seconds.toFixed(2)} 秒 · 30 fps`;
    figure.href=selected.storyboard;
    q('img',figure).src=selected.storyboard;
    q('.motion',card).href=selected.motion;
    q('.overview',card).href=selected.overview;
    q('.download',card).href=selected.video;
    const status=q('.film-v2-status',card);
    status.hidden=edition!=='v2';
    status.textContent=`V2 · ${film.v2.improvement} · 自动验收通过`;
  }
  updates.push(displayEdition);
  displayEdition();
  return card;
}
function changeEdition(next){
  if(next===edition)return;
  if(playing)playing.pause();
  playing=null;
  edition=next;
  for(const button of document.querySelectorAll('[data-edition]')){
    if(button.tagName==='BUTTON')button.setAttribute('aria-pressed',button.dataset.edition===edition);
  }
  for(const refresh of updates)refresh();
  update();
}
function mechanismCard(spec,review){
  const panel=arc('#mechanism-template');
  panel.dataset.mechanism=spec.id;panel.id=spec.id;
  q('.code',panel).textContent=spec.id;
  q('h2',panel).textContent=spec.name;
  q('.mechanism-copy',panel).textContent=spec.description;
  if(review){
    const element=q('.mechanism-review',panel);
    element.textContent=review.summary;
    element.hidden=false;
  }
  q('.reels',panel).append(...spec.films.map(film=>filmCard(film,spec,review)));
  q('.save',panel).onclick=()=>{
    if(saved.has(spec.id)) saved.delete(spec.id);else saved.add(spec.id);
    try {localStorage.setItem(key,JSON.stringify([...saved]));} catch {}
    update();
  };
  return panel;
}
function showReview(data,mechanisms){
  if(!data?.reviews)return;
  const section=q('#review');
  const mode=q('#review-sort',section);
  q('#review-method',section).textContent=data.method;
  q('#review-weights',section).textContent=data.weights;
  q('#review-recommendation',section).textContent=data.recommendation;
  const approved=mechanisms.flatMap(spec=>spec.films).filter(row=>row.v2?.approved).length;
  q('#v2-review-summary',section).textContent=`V2 更新 ${approved} 条。切换版本可在同一张卡上比较视频和动作分解。`;
  q('#v2-fixes',section).replaceChildren(...mechanisms.map(spec=>{
    const li=text('li','');
    li.append(anchor(`${spec.id} · ${spec.name}`,`#${spec.id}`),text('span',spec.v2_summary));
    return li;
  }));
  const score=(review,key)=>key==='combined'
    ? Math.round(40*review.idea+60*review.execution)/100
    : review[key];
  function rank(){
    const chosen=mode.value;
    const records=mechanisms
      .filter(spec=>data.reviews[spec.id])
      .map(spec=>({spec,review:data.reviews[spec.id]}))
      .sort((a,b)=>score(b.review,chosen)-score(a.review,chosen)||b.review.execution-a.review.execution);
    const items=records.map(({spec,review})=>{
      const item=text('li','');
      item.dataset.reviewMechanism=spec.id;
      const link=anchor(`${spec.id} · ${spec.name}`,`#${spec.id}`);
      link.onclick=event=>{
        if(!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey)revealMechanism(spec.id);
      };
      item.append(link,text('span',`综合 ${score(review,'combined').toFixed(2)} · 创意 ${review.idea.toFixed(1)} · 完成度 ${review.execution.toFixed(1)}`));
      return item;
    });
    q('#review-ranking',section).replaceChildren(...items);
  }
  mode.addEventListener('change',rank);
  rank();
  section.hidden=false;
}
async function display(){
  const response=await fetch('lab-data.json?v=motion-v2');if(!response.ok)throw new Error('gallery data unavailable');
  const data=await response.json();
  const review=await fetch('review.json?v=20261202')
    .then(result=>result.ok?result.json():null).catch(()=>null);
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
    q('#reels').append(mechanismCard(spec,review?.reviews?.[spec.id]));
  }
  q('#saved-only').onclick=({currentTarget})=>{
    currentTarget.setAttribute('aria-pressed',currentTarget.getAttribute('aria-pressed')!=='true');update();
  };
  for(const button of document.querySelectorAll('button[data-edition]')){
    button.onclick=()=>changeEdition(button.dataset.edition);
  }
  const list=text('dl','');
  for(const row of data.curation.story){
    const status=row.slots.length===row.requested?'':`（输出 ${row.slots.length} 格）`;
    list.append(text('dt',`${row.requested} 格方案${status}`),text('dd',row.slots.join(' → ')));
  }
  q('#story').append(text('p',data.curation.note),list);
  for(const score of data.music) q('#music').append(anchor(score.title,score.source_url));
  showReview(review,data.mechanisms);
  update();
  if(location.hash)revealMechanism(location.hash.slice(1));
  window.addEventListener('hashchange',()=>revealMechanism(location.hash.slice(1)));
}
display().catch(()=>q('#reels').textContent='样片资料暂未加载，请刷新页面。');
