/* ═══════════════════════════════════════════════════════════
   md.reader — Renderer Process
   ═══════════════════════════════════════════════════════════ */

const { Marked } = require('marked');
const hljs = require('highlight.js');
const { gfmHeadingId } = require('marked-gfm-heading-id');

// ─── Markdown Setup ────────────────────────────────────────

function escapeHTMLStr(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const marked = new Marked(
  gfmHeadingId()
);

marked.setOptions({
  gfm: true,
  breaks: false,
  pedantic: false,
  smartypants: false,
});

// Custom renderer — marked 12.x uses positional args, not token objects
marked.use({
  renderer: {
    code(code, language) {
      const src = code || '';
      const lang = language || '';
      let highlighted;
      try {
        highlighted = lang && hljs.getLanguage(lang)
          ? hljs.highlight(src, { language: lang }).value
          : hljs.highlightAuto(src).value;
      } catch {
        highlighted = escapeHTMLStr(src);
      }
      const langAttr = lang ? ` data-lang="${lang}"` : '';
      return `<pre${langAttr}><code class="hljs${lang ? ` language-${lang}` : ''}">${highlighted}</code></pre>`;
    },
    codespan(code) {
      return `<code>${escapeHTMLStr(code)}</code>`;
    },
  },
});

// ─── DOM References ────────────────────────────────────────

const contentEl = document.getElementById('content');
const emptyState = document.getElementById('empty-state');
const titlebarFilename = document.getElementById('titlebar-filename');
const tocEl = document.getElementById('toc');
const findBar = document.getElementById('find-bar');
const findInput = document.getElementById('find-input');
const findCount = document.getElementById('find-count');
const findClose = document.getElementById('find-close');
const btnTheme = document.getElementById('btn-theme');
const btnToc = document.getElementById('btn-toc');
const fileTreeEl = document.getElementById('file-tree');
const fileTreeList = document.getElementById('file-tree-list');
const fileTreeTitle = document.getElementById('file-tree-title');
const fileTreePath = document.getElementById('file-tree-path');
const fileTreeUp = document.getElementById('file-tree-up');
const btnFiles = document.getElementById('btn-files');
const btnFind = document.getElementById('btn-find');

// ─── State ─────────────────────────────────────────────────

const MAX_PANES = 4;
let currentTheme = localStorage.getItem('mdread-theme') || 'dark';
let currentFontSize = parseInt(localStorage.getItem('mdread-font-size') || '18', 10);
let tocVisible = false;
let findVisible = false;
let fileTreeVisible = false;
let activePane = null;
let paneCounter = 0;

// panes: ordered array of { id, filePath, fileName, el, articleEl }
let panes = [];

// Initialize
document.documentElement.setAttribute('data-theme', currentTheme);
document.documentElement.style.fontSize = currentFontSize + 'px';

// ─── Pane Management ──────────────────────────────────────

function createPane() {
  if (panes.length >= MAX_PANES) return null;

  const id = String(paneCounter++);
  const el = document.createElement('div');
  el.className = 'pane';
  el.dataset.paneId = id;

  const closeBtn = document.createElement('button');
  closeBtn.className = 'pane-close';
  closeBtn.innerHTML = '✕';
  closeBtn.title = 'Close pane';
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closePane(id);
  });

  const articleEl = document.createElement('article');
  articleEl.className = 'article';

  el.appendChild(closeBtn);
  el.appendChild(articleEl);
  contentEl.appendChild(el);

  el.addEventListener('click', () => setActivePane(id));

  const pane = { id, filePath: null, fileName: '', el, articleEl };
  panes.push(pane);

  updateLayout();
  setActivePane(id);
  return pane;
}

function closePane(id) {
  const idx = panes.findIndex((p) => p.id === id);
  if (idx === -1) return;

  // Must keep at least one pane — if closing last, just clear it
  if (panes.length === 1) {
    panes[0].filePath = null;
    panes[0].fileName = '';
    panes[0].articleEl.innerHTML = '';
    emptyState.classList.remove('hidden');
    updateTitlebar();
    updateActiveFile();
    return;
  }

  panes[idx].el.remove();
  panes.splice(idx, 1);
  window.mdread.closePane(id);

  // If we closed the active pane, activate the nearest
  if (activePane === id) {
    const newIdx = Math.min(idx, panes.length - 1);
    setActivePane(panes[newIdx].id);
  }

  updateLayout();
  updateTitlebar();
  updateActiveFile();
}

function getPane(id) {
  return panes.find((p) => p.id === id);
}

function getActivePaneObj() {
  return panes.find((p) => p.id === activePane) || panes[0];
}

function setActivePane(id) {
  activePane = id;
  panes.forEach((p) => p.el.classList.toggle('active', p.id === id));
  generateTOC();
}

function getActiveArticle() {
  const p = getActivePaneObj();
  return p ? p.articleEl : null;
}

function updateLayout() {
  contentEl.classList.toggle('multi-pane', panes.length > 1);
}

function updateTitlebar() {
  const names = panes.filter((p) => p.fileName).map((p) => p.fileName);
  titlebarFilename.textContent = names.join('  ·  ');
}

// Ensure at least one pane exists on startup
function ensureDefaultPane() {
  if (panes.length === 0) createPane();
}

// ─── Render Markdown ───────────────────────────────────────

function renderMarkdown(content, paneId) {
  const pane = getPane(paneId);
  if (!pane) return;
  let html;
  try {
    html = marked.parse(content);
  } catch (err) {
    console.error('Markdown parse error:', err);
    html = `<pre style="color: var(--fg-muted); white-space: pre-wrap;">${escapeHTMLStr(content)}</pre>`;
  }
  pane.articleEl.innerHTML = html;
  emptyState.classList.add('hidden');

  if (paneId === activePane) {
    generateTOC();
  }

  pane.articleEl.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const target = pane.articleEl.querySelector(a.getAttribute('href'));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });
}

// ─── Table of Contents ─────────────────────────────────────

function generateTOC() {
  const article = getActiveArticle();
  if (!article) { tocEl.innerHTML = ''; return; }
  const headings = article.querySelectorAll('h1, h2, h3, h4');
  if (headings.length === 0) {
    tocEl.innerHTML = '';
    return;
  }

  let html = '<p class="toc-title">Contents</p><ul class="toc-list">';
  headings.forEach((h) => {
    const level = parseInt(h.tagName[1], 10);
    const id = h.id || '';
    const text = h.textContent;
    html += `<li class="toc-item">
      <a class="toc-link" href="#${id}" data-level="${level}">${text}</a>
    </li>`;
  });
  html += '</ul>';
  tocEl.innerHTML = html;

  tocEl.querySelectorAll('.toc-link').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const target = article.querySelector(link.getAttribute('href'));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });
}

// ─── Theme Toggle ──────────────────────────────────────────

function toggleTheme() {
  currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', currentTheme);
  localStorage.setItem('mdread-theme', currentTheme);
}

btnTheme.addEventListener('click', toggleTheme);

// ─── TOC Toggle ────────────────────────────────────────────

function toggleTOC() {
  tocVisible = !tocVisible;
  tocEl.classList.toggle('visible', tocVisible);
}

btnToc.addEventListener('click', toggleTOC);

// ─── File Tree ──────────────────────────────────────────────

function escapeHTML(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function escapeAttr(str) {
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

const ICON_FOLDER = '<svg class="file-tree-icon" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M1.5 3.5V11a1 1 0 001 1h9a1 1 0 001-1V5.5a1 1 0 00-1-1H7L5.5 3H2.5a1 1 0 00-1 .5z"/></svg>';
const ICON_FILE = '<svg class="file-tree-icon" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M3.5 1.5h4.5l3 3V12a1 1 0 01-1 1h-6.5a1 1 0 01-1-1V2.5a1 1 0 011-1z"/><path d="M8 1.5V5h3.5"/></svg>';

function buildTreeHTML(items) {
  let html = '';
  for (const item of items) {
    if (item.type === 'folder') {
      html += `<li class="file-tree-folder">
        <div class="file-tree-folder-name">
          <svg class="file-tree-chevron" width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.5"><polyline points="3,2 7,5 3,8"/></svg>
          ${ICON_FOLDER}
          ${escapeHTML(item.name)}
        </div>
        <ul class="file-tree-children">
          ${buildTreeHTML(item.children)}
        </ul>
      </li>`;
    } else {
      html += `<li>
        <a class="file-tree-file" data-path="${escapeAttr(item.path)}">${ICON_FILE}${escapeHTML(item.name)}</a>
      </li>`;
    }
  }
  return html;
}

function renderFileTree(tree) {
  fileTreeList.innerHTML = buildTreeHTML(tree);

  fileTreeList.querySelectorAll('.file-tree-file').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      if (e.metaKey || e.ctrlKey) {
        // Cmd+Click: open in a new pane
        openInNewPane(el.dataset.path);
      } else {
        // Normal click: open in active pane
        window.mdread.switchFile(el.dataset.path, activePane);
      }
    });
  });

  fileTreeList.querySelectorAll('.file-tree-folder-name').forEach((el) => {
    el.addEventListener('click', () => {
      el.closest('.file-tree-folder').classList.toggle('collapsed');
    });
  });

  updateActiveFile();
}

function openInNewPane(filePath) {
  if (panes.length < MAX_PANES) {
    const pane = createPane();
    if (pane) window.mdread.switchFile(filePath, pane.id);
  } else {
    // At max, open in active pane
    window.mdread.switchFile(filePath, activePane);
  }
}

function updateActiveFile() {
  const activePaths = new Set(panes.map((p) => p.filePath).filter(Boolean));
  fileTreeList.querySelectorAll('.file-tree-file').forEach((el) => {
    el.classList.toggle('active', activePaths.has(el.dataset.path));
  });
}

function toggleFileTree() {
  fileTreeVisible = !fileTreeVisible;
  fileTreeEl.classList.toggle('visible', fileTreeVisible);
}

btnFiles.addEventListener('click', toggleFileTree);
fileTreeUp.addEventListener('click', () => window.mdread.openParentFolder());

// ─── Font Size ─────────────────────────────────────────────

function changeFontSize(direction) {
  if (direction === 'increase' && currentFontSize < 28) currentFontSize += 1;
  else if (direction === 'decrease' && currentFontSize > 12) currentFontSize -= 1;
  else if (direction === 'reset') currentFontSize = 18;

  document.documentElement.style.fontSize = currentFontSize + 'px';
  localStorage.setItem('mdread-font-size', currentFontSize.toString());
}

// ─── Find in Document ──────────────────────────────────────

function toggleFind() {
  findVisible = !findVisible;
  findBar.classList.toggle('visible', findVisible);
  if (findVisible) {
    findInput.focus();
    findInput.select();
  } else {
    clearHighlights();
    findCount.textContent = '';
  }
}

function clearHighlights() {
  const article = getActiveArticle();
  if (!article) return;
  article.querySelectorAll('.search-highlight').forEach((el) => {
    const parent = el.parentNode;
    parent.replaceChild(document.createTextNode(el.textContent), el);
    parent.normalize();
  });
}

function performFind(query) {
  clearHighlights();
  if (!query) {
    findCount.textContent = '';
    return;
  }

  const article = getActiveArticle();
  if (!article) return;
  const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT, null);
  const matches = [];

  while (walker.nextNode()) {
    const node = walker.currentNode;
    const idx = node.textContent.toLowerCase().indexOf(query.toLowerCase());
    if (idx >= 0) {
      matches.push({ node, idx });
    }
  }

  matches.reverse().forEach(({ node, idx }) => {
    const range = document.createRange();
    range.setStart(node, idx);
    range.setEnd(node, idx + query.length);
    const span = document.createElement('span');
    span.className = 'search-highlight';
    range.surroundContents(span);
  });

  findCount.textContent = matches.length > 0 ? `${matches.length} found` : 'No results';
}

findInput.addEventListener('input', (e) => performFind(e.target.value));
findClose.addEventListener('click', toggleFind);
btnFind.addEventListener('click', toggleFind);

// ─── Drag and Drop ─────────────────────────────────────────

document.addEventListener('dragover', (e) => {
  e.preventDefault();
  e.stopPropagation();
  document.body.classList.add('drop-active');
});

document.addEventListener('dragleave', (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (e.clientX === 0 && e.clientY === 0) {
    document.body.classList.remove('drop-active');
  }
});

document.addEventListener('drop', (e) => {
  e.preventDefault();
  e.stopPropagation();
  document.body.classList.remove('drop-active');

  const file = e.dataTransfer.files[0];
  if (file && (file.name.endsWith('.md') || file.name.endsWith('.markdown') || file.name.endsWith('.txt'))) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const p = getActivePaneObj();
      if (p) {
        renderMarkdown(ev.target.result, p.id);
        p.fileName = file.name;
        updateTitlebar();
      }
    };
    reader.readAsText(file);
  }
});

// ─── IPC Listeners ─────────────────────────────────────────

window.mdread.onFileOpened((data) => {
  const paneId = data.pane || '0';
  let pane = getPane(paneId);
  if (!pane) {
    // Create the pane if it doesn't exist yet (e.g., first file on startup)
    ensureDefaultPane();
    pane = panes[0];
  }
  pane.filePath = data.filePath;
  pane.fileName = `${data.dirName}/${data.fileName}`;
  renderMarkdown(data.content, pane.id);
  updateTitlebar();
  updateActiveFile();
});

window.mdread.onFileUpdated((data) => {
  for (const pane of panes) {
    if (pane.filePath === data.filePath) {
      const scrollY = pane.el.scrollTop;
      renderMarkdown(data.content, pane.id);
      pane.el.scrollTop = scrollY;
    }
  }
});

window.mdread.onToggleTheme(() => toggleTheme());
window.mdread.onToggleToc(() => toggleTOC());
window.mdread.onFontSize((direction) => changeFontSize(direction));
window.mdread.onToggleFind(() => toggleFind());
window.mdread.onToggleFileTree(() => toggleFileTree());
window.mdread.onToggleSplit(() => {
  if (panes.length < 2) {
    createPane();
  } else {
    // Close the last pane
    closePane(panes[panes.length - 1].id);
  }
});

window.mdread.onFolderOpened((data) => {
  fileTreeTitle.textContent = data.folderName;
  fileTreePath.textContent = data.folderPath;
  fileTreePath.title = data.folderPath;
  renderFileTree(data.tree);
  if (!fileTreeVisible) {
    toggleFileTree();
  }
  ensureDefaultPane();
});

window.mdread.onFolderUpdated((data) => {
  renderFileTree(data.tree);
});

// ─── Keyboard Shortcuts ────────────────────────────────────

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (findVisible) toggleFind();
    else if (fileTreeVisible) toggleFileTree();
    else if (tocVisible) toggleTOC();
  }
});
