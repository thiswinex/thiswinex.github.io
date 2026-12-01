'use strict';

const tabs = [...document.querySelectorAll('[data-case-tab]')];
const cases = [...document.querySelectorAll('[data-case]')];

function showCase(id, writeHash = false) {
    if (!tabs.some(tab => tab.dataset.caseTab === id)) id = tabs[0].dataset.caseTab;
    for (const panel of cases) {
        panel.hidden = panel.dataset.case !== id;
        if (panel.hidden) panel.querySelectorAll('video').forEach(video => video.pause());
    }
    for (const tab of tabs) {
        const current = tab.dataset.caseTab === id;
        tab.setAttribute('aria-selected', String(current));
        tab.tabIndex = current ? 0 : -1;
    }
    if (writeHash) history.replaceState(null, '', '#case-' + id);
}

function openFromHash() {
    const hash = location.hash.slice(1);
    if (hash.startsWith('case-') || hash.startsWith('pool-')) showCase(hash.slice(5));
    else if (!cases.some(panel => !panel.hidden)) showCase(tabs[0].dataset.caseTab);
}

const filtered = (panel, mode, query) => {
    let count = 0;
    const columns = [...panel.querySelectorAll('[data-pool-column]')];
    for (const column of columns) {
        const modeMatch = mode === 'all' || column.dataset.poolColumn === mode;
        column.hidden = !modeMatch;
        let visible = 0;
        for (const shot of column.querySelectorAll('[data-candidate]')) {
            const match = modeMatch && shot.dataset.search.toLocaleLowerCase().includes(query);
            shot.hidden = !match;
            if (match) visible += 1;
        }
        column.querySelector('[data-pool-count]').textContent = visible;
        count += visible;
    }
    panel.querySelector('.pool-columns').dataset.filtered = String(mode !== 'all');
    panel.querySelector('[data-visible-count]').textContent = '当前显示 ' + count + ' 段';
};

for (const [index, tab] of tabs.entries()) {
    tab.addEventListener('click', () => showCase(tab.dataset.caseTab, true));
    tab.addEventListener('keydown', event => {
        const move = {ArrowLeft: -1, ArrowRight: 1}[event.key];
        if (!move && !['Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 :
            (index + move + tabs.length) % tabs.length;
        tabs[next].focus();
        showCase(tabs[next].dataset.caseTab, true);
    });
}

for (const panel of cases) {
    const input = panel.querySelector('[data-search-input]');
    const buttons = [...panel.querySelectorAll('[data-filter]')];
    let mode = 'all';
    const update = () => filtered(panel, mode, input.value.trim().toLocaleLowerCase());
    input.addEventListener('input', update);
    for (const button of buttons) {
        button.addEventListener('click', () => {
            mode = button.dataset.filter;
            for (const item of buttons) item.setAttribute('aria-pressed', String(item === button));
            update();
        });
    }
}

document.addEventListener('play', event => {
    if (!(event.target instanceof HTMLVideoElement)) return;
    for (const video of document.querySelectorAll('video')) {
        if (video !== event.target) video.pause();
    }
}, true);

window.addEventListener('hashchange', openFromHash);
openFromHash();
