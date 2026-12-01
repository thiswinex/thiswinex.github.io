'use strict';

const $ = (selector, parent = document) => parent.querySelector(selector);
const savedKey = 'vividlog-concept-shortlist';
let saved = new Set();
try { saved = new Set(JSON.parse(localStorage.getItem(savedKey) || '[]')); } catch {}

function element(tag, customClass, text) {
  const node = document.createElement(tag);
  if (customClass) node.className = customClass;
  if (text !== undefined) node.textContent = text;
  return node;
}

function image(link, src, alt) {
  const photo = $('img', link);
  photo.src = src;
  photo.alt = alt;
}

function conceptCard(data, references) {
  const node = $('#concept-template').content.firstElementChild.cloneNode(true);
  node.dataset.cid = data.id;
  const art = $('.art', node);
  art.href = data.image;
  image(art, data.image, data.alt);
  $('.code', node).textContent = data.id;
  $('h3', node).textContent = data.name;
  $('.title-meta', node).textContent = `${data.cells} 格 · ${data.motif} · ${data.hierarchy}`;
  $('.motion', node).textContent = data.motion;
  $('.audience', node).textContent = `适合 ${data.scenes}`;
  $('.derivation', node).textContent = data.learning;
  const save = $('.save', node);
  save.onclick = () => {
    if (saved.has(data.id)) saved.delete(data.id);
    else saved.add(data.id);
    try { localStorage.setItem(savedKey, JSON.stringify([...saved])); } catch {}
    refreshSaved();
  };
  for (const id of data.references) {
    const ref = references.get(id);
    const anchor = element('a', 'precedent');
    anchor.href = ref.url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.title = ref.title;
    const photo = element('img');
    photo.src = ref.thumb;
    photo.alt = ref.title;
    photo.loading = 'lazy';
    anchor.append(photo, element('span', '', `${ref.id} ↗`));
    $('.precedents', node).append(anchor);
  }
  return node;
}

function refreshSaved() {
  const selectionOnly = $('#saved-toggle').getAttribute('aria-pressed') === 'true';
  const cards = [...document.querySelectorAll('[data-cid]')];
  $('#saved-count').textContent = cards.filter(node => saved.has(node.dataset.cid)).length;
  for (const node of cards) {
    const selected = saved.has(node.dataset.cid);
    node.hidden = selectionOnly && !selected;
    const button = $('.save', node);
    button.setAttribute('aria-pressed', selected);
    button.textContent = selected ? '已选' : '选这款';
  }
}

function referenceCard(data) {
  const node = $('#ref-template').content.firstElementChild.cloneNode(true);
  node.dataset.rid = data.id;
  node.dataset.cluster = data.cluster;
  node.dataset.search = [data.id, data.title, data.platform, data.cluster, ...data.tags].join(' ').toLowerCase();
  const link = $('.reference-thumb', node);
  link.href = data.url;
  image(link, data.thumb, data.title);
  $('.code', node).textContent = `${data.id} · ${data.platform}`;
  $('h3', node).textContent = data.title;
  $('.summary', node).textContent = `${data.cells} 格 · ${data.style_detail}${data.heat_label ? ' · ' + data.heat_label : ''}`;
  $('.detail', node).textContent = data.layout;
  $('.reason', node).textContent = data.selection_reason;
  return node;
}

async function render() {
  const [concepts, references] = await Promise.all(['concepts.json', 'references-100.json'].map(async path => {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`加载失败 ${res.status}`);
    return res.json();
  }));
  const byId = new Map(references.map(ref => [ref.id, ref]));
  $('#counts').textContent = `${concepts.length} 个设计提案 · ${references.length} 条带出处的画面参考`;
  $('#concept-list').append(...concepts.map(value => conceptCard(value, byId)));
  $('#ref-grid').append(...references.map(referenceCard));
  refreshSaved();
  $('#saved-toggle').onclick = event => {
    const button = event.currentTarget;
    button.setAttribute('aria-pressed', button.getAttribute('aria-pressed') !== 'true');
    refreshSaved();
  };
  const filter = $('#cluster');
  const search = $('#search');
  for (const cluster of [...new Set(references.map(row => row.cluster))].sort((a, b) => a.localeCompare(b, 'zh'))) {
    const option = element('option', '', cluster);
    option.value = cluster;
    filter.append(option);
  }
  const applyFilters = () => {
    const query = search.value.trim().toLowerCase();
    let count = 0;
    for (const node of $('#ref-grid').children) {
      node.hidden = !!(filter.value && node.dataset.cluster !== filter.value) || !node.dataset.search.includes(query);
      count += Number(!node.hidden);
    }
    $('#result-count').textContent = `${count} 条`;
    $('#empty-library').hidden = count > 0;
  };
  filter.addEventListener('change', applyFilters);
  search.addEventListener('input', applyFilters);
  applyFilters();
}

render().catch(() => { $('#counts').textContent = '暂时无法加载评审资料，请刷新页面。'; });
