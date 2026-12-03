"use strict";

const GROUPS = { dali: "大理", zoo: "动物园", "outing-30": "逛街" };
const STORAGE_KEY = "vividlog-template-catalog-shortlist-v1";
const LEGACY_KEY = "vividlog-spatiotemporal-lab-saved";
const select = (id) => document.getElementById(id);
const grid = select("catalog-grid");
const controls = {
  pool: select("pool-filter"),
  series: select("series-filter"),
  dependency: select("dependency-filter"),
  sort: select("sort-order"),
  shortlistOnly: select("shortlist-only"),
};
const cards = new Map();
const ordered = [];
const selected = new Set();
const indexFrame = new WeakMap();
const byId = new Intl.Collator("en", { numeric: true });
let globalGroup = "dali";
let flashTimer;

function loadSelection() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const prior = JSON.parse(raw ?? localStorage.getItem(LEGACY_KEY) ?? "[]");
    if (Array.isArray(prior)) {
      prior.filter((id) => cards.has(id)).forEach((id) => selected.add(id));
    }
  } catch {
    // The page still works when a browser policy disables storage.
  }
}

function saveSelection() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...selected]));
  } catch {
    // The selection remains usable for this visit.
  }
}

function showPoster(state) {
  if (!state.sample?.poster || state.video.hasAttribute("src")) return;
  state.video.poster = state.sample.poster;
  const crop = state.sample.posterCrop;
  if (!Array.isArray(crop) || crop.length !== 4 || crop[2] <= 0 || crop[3] <= 0) return;
  const [x, y, w, h] = crop;
  state.posterImage.style.width = 100 / w + "%";
  state.posterImage.style.height = 100 / h + "%";
  state.posterImage.style.left = -100 * x / w + "%";
  state.posterImage.style.top = -100 * y / h + "%";
  state.posterImage.src = state.sample.poster;
  state.tile.hidden = false;
}

const observePosters = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
  for (const entry of entries) {
    const state = indexFrame.get(entry.target);
    state.nearby = entry.isIntersecting;
    if (state.nearby && !state.node.hidden) showPoster(state);
  }
}, { rootMargin: "320px 0px" }) : null;

function setGroup(state, group) {
  if (state.group === group) return;
  state.group = group;
  state.sample = state.template.samples[group];
  state.node.dataset.activeGroup = group;
  state.node.dataset.available = String(Boolean(state.sample));
  refreshMetadata(state);
  state.playRequest += 1;
  state.video.pause();
  if (state.video.hasAttribute("src")) {
    state.video.removeAttribute("src");
    state.video.load();
  }
  state.video.removeAttribute("poster");
  state.video.setAttribute("aria-label", state.template.name + " · " + GROUPS[group]);
  state.tile.hidden = true;
  state.posterImage.removeAttribute("src");
  state.play.hidden = !state.sample;
  state.play.setAttribute("aria-label", "播放" + state.template.name + " · " + GROUPS[group]);
  state.status.hidden = Boolean(state.sample);
  state.status.textContent = state.sample ? "" : GROUPS[group] + "未出片";

  for (const button of state.groupButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.group === group));
  }
  state.contact.hidden = !state.sample?.contact;
  if (state.sample?.contact) {
    state.contact.href = state.sample.contact;
    state.contact.textContent = state.sample.contactLabel ?? "1fps 接触表";
  } else {
    state.contact.removeAttribute("href");
  }
  if (!observePosters || state.nearby) showPoster(state);
}

function pauseOthers(video) {
  for (const state of ordered) {
    if (state.video !== video && !state.video.paused) state.video.pause();
  }
}

async function play(state) {
  if (!state.sample) return;
  const request = ++state.playRequest;
  pauseOthers(state.video);
  state.play.hidden = true;
  state.status.hidden = false;
  state.status.textContent = "正在载入…";
  if (state.video.getAttribute("src") !== state.sample.video) {
    state.video.src = state.sample.video;
  }
  try {
    await state.video.play();
    if (request === state.playRequest) {
      state.tile.hidden = true;
      state.status.hidden = true;
    }
  } catch (error) {
    if (request !== state.playRequest) return;
    if (error.name === "AbortError") {
      state.status.hidden = true;
      state.play.hidden = state.video.readyState >= 2;
      return;
    }
    state.video.removeAttribute("src");
    state.video.load();
    state.play.hidden = false;
    state.status.textContent = "载入失败，点击重试";
    showPoster(state);
  }
}

function addBadge(parent, text, className = "") {
  const span = document.createElement("span");
  span.className = "badge " + className;
  span.textContent = text;
  parent.append(span);
}

function refreshMetadata(state) {
  const { template, sample, meta } = state;
  meta.replaceChildren();
  const pools = { production: "生产默认", experimental: "实验可选", history: "历史旧线" };
  addBadge(meta, pools[template.pool], template.pool === "history" ? "archive" : template.pool);
  if (sample?.spec) {
    addBadge(meta, sample.spec.width + "×" + sample.spec.height);
    addBadge(meta, sample.spec.fpsLabel + "fps");
    addBadge(meta, sample.spec.audioLabel);
  } else if (template.fps != null) {
    addBadge(meta, template.fps + "fps");
  }
  if (template.historyLabel) addBadge(meta, template.historyLabel, "source");
  if (template.sam2) addBadge(meta, "SAM2");
  if (template.qwen) addBadge(meta, "Qwen");
  if (Number.isFinite(template.score)) addBadge(meta, "综合 " + template.score, "score");
}

function renderCard(template, recommendation) {
  const node = select("catalog-card").content.firstElementChild.cloneNode(true);
  node.dataset.template = template.id;
  node.dataset.pool = template.pool;
  node.dataset.series = template.series;
  node.dataset.sam2 = String(template.sam2);
  node.dataset.qwen = String(template.qwen);
  node.dataset.score = template.score ?? "";
  node.querySelector(".template-id").textContent = template.id;
  node.querySelector("h2").textContent = template.name;
  node.querySelector(".description").textContent = template.description;
  const detail = node.querySelector("[data-detail]");
  detail.href = template.detail;
  if (template.detail === "#history-context") {
    detail.addEventListener("click", () => { select("history-context").open = true; });
  }
  detail.setAttribute("aria-label", template.name + "详情");

  const state = {
    node, template, recommendation, meta: node.querySelector(".metadata"),
    video: node.querySelector("video"),
    frame: node.querySelector(".video-frame"),
    tile: node.querySelector(".poster-tile"),
    posterImage: node.querySelector(".poster-tile img"),
    play: node.querySelector("[data-play]"),
    status: node.querySelector(".video-status"),
    pick: node.querySelector("[data-select-template]"),
    contact: node.querySelector("[data-contact]"),
    groupButtons: [...node.querySelectorAll("[data-group]")],
    playRequest: 0,
    nearby: false,
  };
  state.pick.dataset.selectTemplate = template.id;
  state.pick.addEventListener("click", () => {
    if (selected.has(template.id)) selected.delete(template.id);
    else selected.add(template.id);
    updateShortlist();
  });
  for (const button of state.groupButtons) {
    const group = button.dataset.group;
    if (!template.samples[group]) {
      button.disabled = true;
      button.textContent = GROUPS[group] + " · 未出片";
      button.setAttribute("aria-label", GROUPS[group] + "未出片");
    } else {
      button.addEventListener("click", () => setGroup(state, group));
    }
  }
  state.play.addEventListener("click", () => play(state));
  state.video.addEventListener("play", () => pauseOthers(state.video));
  state.video.addEventListener("playing", () => {
    state.tile.hidden = true;
    state.status.hidden = true;
    state.play.hidden = true;
  });
  state.video.addEventListener("error", () => {
    if (!state.video.hasAttribute("src")) return;
    state.status.textContent = "载入失败，点击重试";
    state.status.hidden = false;
    state.play.hidden = false;
  });
  setGroup(state, globalGroup);
  if (observePosters) {
    indexFrame.set(state.frame, state);
    observePosters.observe(state.frame);
  }
  return state;
}

function applyFilters() {
  let shown = 0;
  for (const state of ordered) {
    const { template } = state;
    const dependency = controls.dependency.value;
    const visible = (
      (controls.pool.value === "all" || controls.pool.value === template.pool) &&
      (controls.series.value === "all" || controls.series.value === template.series) &&
      (dependency === "all" ||
        (dependency === "sam2" && template.sam2) ||
        (dependency === "no-sam2" && !template.sam2) ||
        (dependency === "qwen" && template.qwen)) &&
      (!controls.shortlistOnly.checked || selected.has(template.id))
    );
    state.node.hidden = !visible;
    if (!visible) state.video.pause();
    if (visible) shown += 1;
  }
  select("results-count").textContent = "显示 " + shown + " / " + ordered.length + " 款";
  select("reset-filters").hidden = (
    controls.pool.value === "all" && controls.series.value === "all" &&
    controls.dependency.value === "all" && !controls.shortlistOnly.checked
  );
  const empty = select("catalog-empty");
  empty.hidden = shown !== 0;
  empty.textContent = controls.shortlistOnly.checked && selected.size === 0 ?
    "还没有已选模板。关闭「只看已选」继续挑片。" : "没有符合条件的模板。试试重置筛选。";
}

function reorder() {
  const rules = {
    recommended: (a, b) => a.recommendation - b.recommendation,
    id: (a, b) => byId.compare(a.template.id, b.template.id),
    score: (a, b) => {
      const left = Number.isFinite(a.template.score) ? a.template.score : -Infinity;
      const right = Number.isFinite(b.template.score) ? b.template.score : -Infinity;
      return right - left || a.recommendation - b.recommendation;
    },
  };
  const sorted = [...ordered].sort(rules[controls.sort.value]);
  for (const state of sorted) {
    state.video.pause();
    grid.append(state.node);
  }
}

function updateShortlist({ save = true } = {}) {
  if (save) saveSelection();
  for (const [id, state] of cards) {
    const active = selected.has(id);
    state.node.dataset.selected = String(active);
    state.pick.setAttribute("aria-pressed", String(active));
    state.pick.textContent = active ? "✓ 已选" : "＋ 选入";
    state.pick.setAttribute("aria-label", (active ? "移除 " : "选入 ") + id + " " + state.template.name);
  }
  const chips = [...selected].map((id) => {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.remove = id;
    button.textContent = id + " ×";
    button.setAttribute("aria-label", "移除 " + id + " " + cards.get(id).template.name);
    button.addEventListener("click", () => {
      selected.delete(id);
      updateShortlist();
      (cards.get(id).node.hidden ? select("shortlist-only") : cards.get(id).pick).focus({ preventScroll: true });
    });
    li.append(button);
    return li;
  });
  select("shortlist-chips").replaceChildren(...chips);
  select("shortlist-count").textContent = "已选 " + selected.size + " 款";
  select("shortlist-clear").disabled = selected.size === 0;
  select("shortlist-copy").disabled = selected.size === 0;
  applyFilters();
}

async function copyShortlist() {
  const templateNames = [...selected].map((id) => id + " " + cards.get(id).template.name);
  if (!templateNames.length) return;
  const plain = "我选中的 VividLog 模板（" + templateNames.length + "款）：" + templateNames.join("、");
  try {
    await navigator.clipboard.writeText(plain);
    select("copy-status").textContent = "已复制 " + templateNames.length + " 款模板";
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { select("copy-status").textContent = ""; }, 2500);
  } catch {
    const field = select("copy-text");
    field.value = plain;
    const dialog = select("copy-dialog");
    if (!dialog.open) dialog.showModal();
    field.focus();
    field.select();
  }
}

function registerControls() {
  const groupButtons = [...document.querySelectorAll("[data-global-group]")];
  for (const button of groupButtons) {
    button.addEventListener("click", () => {
      globalGroup = button.dataset.globalGroup;
      for (const option of groupButtons) {
        option.setAttribute("aria-pressed", String(option.dataset.globalGroup === globalGroup));
      }
      ordered.forEach((state) => setGroup(state, globalGroup));
    });
  }
  for (const control of [controls.pool, controls.series, controls.dependency, controls.shortlistOnly]) {
    control.addEventListener("change", applyFilters);
  }
  controls.sort.addEventListener("change", reorder);
  select("reset-filters").addEventListener("click", () => {
    controls.pool.value = controls.series.value = controls.dependency.value = "all";
    controls.shortlistOnly.checked = false;
    applyFilters();
    controls.pool.focus();
  });
  select("shortlist-clear").addEventListener("click", () => {
    selected.clear();
    updateShortlist();
  });
  select("shortlist-copy").addEventListener("click", copyShortlist);

  const bar = document.querySelector(".shortlist");
  const reserve = () => document.documentElement.style.setProperty("--shortlist-height", bar.offsetHeight + "px");
  if ("ResizeObserver" in window) new ResizeObserver(reserve).observe(bar);
  else window.addEventListener("resize", reserve);
  reserve();
}

async function start() {
  try {
    const response = await fetch("catalog.json");
    if (!response.ok) throw new Error("catalog response");
    const data = await response.json();
    if (!Array.isArray(data.templates) || data.templates.length !== data.templateCount ||
        data.templateCount < 42) throw new Error("catalog entry count");
    for (const [rank, template] of data.templates.entries()) {
      if (cards.has(template.id)) throw new Error("duplicate catalog entry");
      const state = renderCard(template, rank);
      cards.set(template.id, state);
      ordered.push(state);
    }
    grid.append(...ordered.map((state) => state.node));
    const samples = ordered.reduce((sum, { template }) => sum + Object.values(template.samples).filter(Boolean).length, 0);
    const history = ordered.filter(({ template }) => template.pool === "history").length;
    const extras = ordered.filter(({ template }) => template.series === "archive-extra").length;
    controls.pool.querySelector('[value="all"]').textContent = "全部（" + ordered.length + "）";
    controls.pool.querySelector('[value="history"]').textContent = "早期生产与历史旧线（" + history + "）";
    const extraFilter = controls.series.querySelector('[value="archive-extra"]');
    extraFilter.hidden = extras === 0;
    extraFilter.disabled = extras === 0;
    extraFilter.textContent = "原生档案补录（" + extras + "）";
    select("catalog-total").textContent = ordered.length + " 款模板 · " + samples + " 条样片";
    registerControls();
    loadSelection();
    updateShortlist({ save: selected.size > 0 });
  } catch (error) {
    select("catalog-total").textContent = "载入失败";
    const state = select("catalog-empty");
    state.hidden = false;
    state.textContent = "清单暂时无法载入，请刷新页面。";
    console.error(error);
  }
}

start();
