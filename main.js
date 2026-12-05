const tabsEl = document.getElementById('tabs');
const listEl = document.getElementById('list');
const countEl = document.getElementById('count');

let links = [];
let current = '전체';

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function renderTabs() {
  // links.json에 처음 등장한 순서대로 탭을 만든다
  const categories = [...new Set(links.map((l) => l.category))];
  const tabs = [['전체', links.length], ...categories.map((c) => [c, links.filter((l) => l.category === c).length])];

  tabsEl.innerHTML = tabs.map(([name, n]) => `
    <button class="tab" role="tab" type="button" data-cat="${escapeHtml(name)}"
            aria-selected="${name === current}">
      ${escapeHtml(name)}<span class="tab-count">${n}</span>
    </button>
  `).join('');
}

function renderList() {
  const items = current === '전체' ? links : links.filter((l) => l.category === current);
  countEl.textContent = items.length;

  if (!items.length) {
    listEl.innerHTML = '<p class="empty">아직 정리된 링크가 없어요.</p>';
    return;
  }

  listEl.innerHTML = items.map((l) => `
    <a class="card" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer">
      <span class="card-tag">${escapeHtml(l.category)}</span>
      <h2 class="card-title">${escapeHtml(l.title)}</h2>
      <p class="card-desc">${escapeHtml(l.description)}</p>
      <div class="card-meta">
        <span>${escapeHtml(l.source || new URL(l.url).hostname.replace(/^www\./, ''))} ↗</span>
        ${l.added ? `<time datetime="${escapeHtml(l.added)}">${escapeHtml(l.added.replace(/-/g, '.'))} 추가</time>` : ''}
      </div>
    </a>
  `).join('');
}

tabsEl.addEventListener('click', (e) => {
  const tab = e.target.closest('.tab');
  if (!tab) return;
  current = tab.dataset.cat;
  renderTabs();
  renderList();
});

fetch('links.json')
  .then((res) => res.json())
  .then((data) => {
    // 최근에 추가한 링크가 먼저 보이도록 정렬 (같은 날짜는 파일 순서 유지)
    links = data.sort((a, b) => (b.added || '').localeCompare(a.added || ''));
    renderTabs();
    renderList();
  })
  .catch(() => {
    listEl.innerHTML = '<p class="empty">링크를 불러오지 못했어요.</p>';
  });
