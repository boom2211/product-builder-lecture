const tabsEl = document.getElementById('tabs');
const listEl = document.getElementById('list');
const countEl = document.getElementById('count');
const totalEl = document.getElementById('total');
const listTitleEl = document.getElementById('listTitle');
const themeToggle = document.getElementById('themeToggle');

// 카테고리별 아이콘과 색상. 새 카테고리는 여기에 추가하고, 없으면 기본값을 쓴다
const CATEGORY_STYLE = {
  '전체': { icon: '✨', color: 'indigo' },
  '영상 편집·생성': { icon: '🎬', color: 'pink' },
  '릴스 기획·분석': { icon: '📱', color: 'orange' },
  '블로그 자동화': { icon: '✍️', color: 'green' },
  'Claude Code 활용': { icon: '🤖', color: 'violet' },
  'AI 도구 가이드': { icon: '🧭', color: 'teal' },
  'AI 자료 모음': { icon: '📚', color: 'blue' },
  '확인 필요': { icon: '🔍', color: 'slate' }
};
const DEFAULT_STYLE = { icon: '🔗', color: 'teal' };

let links = [];
let current = '전체';

function styleOf(category) {
  return CATEGORY_STYLE[category] || DEFAULT_STYLE;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function renderTabs() {
  // CATEGORY_STYLE에 적힌 순서를 우선, 나머지는 처음 등장한 순서대로
  const known = Object.keys(CATEGORY_STYLE);
  const categories = [...new Set(links.map((l) => l.category))]
    .sort((a, b) => (known.indexOf(a) + 1 || 999) - (known.indexOf(b) + 1 || 999));
  const tabs = [['전체', links.length], ...categories.map((c) => [c, links.filter((l) => l.category === c).length])];

  tabsEl.innerHTML = tabs.map(([name, n]) => {
    const s = styleOf(name);
    return `
      <button class="cat-tile c-${s.color}" role="tab" type="button" data-cat="${escapeHtml(name)}"
              aria-selected="${name === current}">
        <span class="cat-icon" aria-hidden="true">${s.icon}</span>
        <span class="cat-name">${escapeHtml(name)}</span>
        <span class="cat-count">링크 ${n}개</span>
      </button>
    `;
  }).join('');
}

function renderList() {
  const items = current === '전체' ? links : links.filter((l) => l.category === current);
  countEl.textContent = items.length;
  listTitleEl.textContent = current === '전체' ? '전체 링크' : current;

  if (!items.length) {
    listEl.innerHTML = '<p class="empty">아직 정리된 링크가 없어요.</p>';
    return;
  }

  listEl.innerHTML = items.map((l) => `
    <a class="card c-${styleOf(l.category).color}" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer">
      <span class="card-tag"><span class="dot" aria-hidden="true"></span>${escapeHtml(l.category)}</span>
      <h3 class="card-title">${escapeHtml(l.title)}</h3>
      <p class="card-desc">${escapeHtml(l.description)}</p>
      <div class="card-meta">
        <span class="card-source">${escapeHtml(l.source || new URL(l.url).hostname.replace(/^www\./, ''))}</span>
        ${l.added ? `<time datetime="${escapeHtml(l.added)}">${escapeHtml(l.added.replace(/-/g, '.'))} 추가</time>` : ''}
      </div>
    </a>
  `).join('');
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  themeToggle.setAttribute('aria-label', theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환');
}

themeToggle.addEventListener('click', () => {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('theme', next); } catch (e) {}
  applyTheme(next);
});

applyTheme(document.documentElement.getAttribute('data-theme') || 'light');

tabsEl.addEventListener('click', (e) => {
  const tab = e.target.closest('.cat-tile');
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
    totalEl.textContent = links.length;
    renderTabs();
    renderList();
  })
  .catch(() => {
    listEl.innerHTML = '<p class="empty">링크를 불러오지 못했어요.</p>';
  });
