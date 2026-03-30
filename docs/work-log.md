# md.reader — Work Log

## 2026-03-28

### Session 1: Project kickoff

**GAN analysis: Electron app vs VS Code extension**
- 4-agent panel (Advocate, Contrarian, PM, Systems Architect)
- Verdict: **finish md.reader** (85% confidence)
- Key finding: VS Code markdown extension API has only 3 contribution points — too low a ceiling for the editorial reading experience. The ~835 lines of CSS, TOC sidebar, find-in-document, and native macOS integration are structurally impossible in VS Code's preview sandbox.
- Contrarian's best argument: context switching cost of a separate window. Counterpoint: dedicated reading mode is a feature, not a bug — same reason PDFs open in Preview, not in the editor.
- Full analysis available in conversation history.

**Rename: mdread -> md.reader**
- Changed display name across all files (package.json, index.html, styles.css, renderer.js, sample.md, README.md)
- JS API bridge kept as `window.mdread` — `window.md.reader` isn't valid property access syntax
- localStorage keys kept as `mdread-theme`, `mdread-font-size` for same reason

**First build and test run**
- `npm install` clean, 89 packages, 1 moderate vuln (non-critical)
- Launched with sample.md for initial evaluation

### Session 2: Fix rendering bug + folder support

**Critical bug: renderer couldn't load modules**
- Root cause: `renderer.js` uses `require('marked')` etc., but `nodeIntegration: false` means `require()` is undefined in the renderer process. The entire rendering pipeline silently failed.
- Fix: Added esbuild to bundle `renderer.js` + deps into `renderer.bundle.js` (IIFE format, browser platform, chrome120 target). Bundle is 1.9MB (highlight.js language grammars are the bulk).
- Added `scripts/dev.js` for watch-mode development (esbuild watch + Electron spawn).
- Updated `npm start` to build-then-launch, `npm run dev` for watch mode.

**Multi-file and folder support**
- Added `scanFolder()` in main.js — recursive directory scan, filters for .md files, skips dot-dirs and node_modules, depth limit 10, only shows folders containing markdown
- Added `openFolder()` + `openFolderDialog()` — chokidar watches folder, debounced rescan on add/unlink, live reload on change for active file
- New menu: "Open Folder..." (Cmd+Shift+O), "Toggle File Tree" (Cmd+B)
- File tree sidebar (280px, same position/pattern as TOC) — Swiss-editorial style: Geist Mono filenames, uppercase folder names, chevron expand/collapse, active file highlight
- Sidebars are mutually exclusive — opening file tree closes TOC and vice versa
- New IPC channels: `folder-opened`, `folder-updated`, `toggle-file-tree`, `switch-file`, `open-folder-dialog`
- Smart watcher: single-file watcher skipped when folder watcher already covers the path

### Session 3: Folder-first mode + split pane view

**Folder-first startup**
- App now always opens in folder mode — no empty state on fresh launch
- Startup logic: CLI file arg → open parent folder + file; CLI dir arg → open that folder; no args → open CWD
- `openFile()` auto-opens parent folder if no folder is currently open (covers Cmd+O and drag-and-drop)
- File tree sidebar visible immediately on folder load

**Split pane view**
- Content area refactored to dual-pane layout: `.pane-left` (always visible) + `.pane-right` (shown in split mode)
- Toggle: Cmd+\ or View menu → "Toggle Split View"
- Active pane tracking — clicking in a pane makes it active; TOC and find scope to active pane
- Cmd+Click file in tree → opens in the other pane (auto-activates split if not already on)
- Normal click → opens in the active pane
- Live reload routes to correct pane by matching filePath
- Each pane scrolls independently, scroll position preserved on live reload
- Titlebar shows both filenames in split mode: `left-file · right-file`
- Active pane gets subtle top border indicator (`box-shadow: inset 0 2px 0 0`)
- In split mode, article max-width removed (uses full pane width with padding)

**State refactored to per-pane tracking**
- `panes = { left: { filePath, fileName }, right: { filePath, fileName } }`
- `paneFiles` in main.js tracks both paths for folder watcher live-reload
- `file-opened` and `file-updated` IPC events include pane identifier / filePath for routing

### Session 4: Bug fixes, rendering, CSS polish, multi-pane, file tree refinement

**Fixed code block rendering (critical)**
- marked 12.0.2 renderer methods use **positional args** (`code(code, lang)`) not token objects (`code({ text, lang })`). Destructuring was silently pulling undefined, cascading through hljs and crashing the entire `marked.parse()`.
- Removed `marked-highlight` extension — was double-highlighting code blocks (extension + custom renderer both calling hljs). Custom renderer handles highlighting directly.
- Added `codespan(code)` renderer for inline code — ensures `<code>` tags match what the CSS selectors target.
- Added try/catch around hljs calls with `escapeHTMLStr` fallback, and null-safe `String(str || '')` to prevent catch-block cascading.
- Wrapped `renderMarkdown` in try/catch — parse failures now show raw text instead of blank content.
- Wrapped `openFile` file reading in try/catch with console.error logging.

**Parent folder navigation**
- Added up-arrow button in file tree header to navigate to parent folder
- Shows full folder path below the folder name (right-truncated with ellipsis, full path on hover)
- New IPC: `open-parent-folder`

**CSS design updates**
- Colors shifted to warm neutrals for reduced eye strain:
  - Dark: `#111110` bg (warm off-black), `#e8e4dc` fg (cream), `#f5f2ec` headings
  - Light: `#faf9f6` bg (warm paper), `#2c2a25` fg (warm charcoal)
- Syntax highlighting more colorful: coral keywords, sky blue strings, lavender functions, amber built-ins, soft green types
- Table contrast improved: header text upgraded to `--fg-muted`, cell `<code>` uses heading color, stronger header border
- Content width responsive: 840px base → 920px @1200 → 1060px @1600 → 1200px @1920

**Dynamic multi-pane (1-4 panes)**
- Refactored from hardcoded left/right to dynamic array of pane objects
- Panes created dynamically via `createPane()` with max 4 limit
- Each pane has a hover-visible close button (✕)
- Closing last pane clears it instead of removing (always keep at least 1)
- Cmd+Click file in tree → opens in new pane (creates one if under max)
- Normal click → opens in active pane
- `Cmd+\` adds a pane or closes the last one
- Folder watcher checks all pane files for live reload, not just left/right

**File tree refinement**
- Added SVG icons: folder shape for directories, document shape for files (14x14, stroked, 50% opacity)
- Tree connectors: `└` and `├` characters for files under folders (CLI-style)
- Replaced triangle chevron with clean SVG arrow (rotates on expand/collapse)
- Folder names now same font size as files (`--fs-sm`), removed uppercase/letter-spacing
- Deeper indentation for nested items (`padding-left: 1.25rem` per level)

**App icon**
- Created `icon.svg`: dark rounded square, document silhouette, "md." in Georgia serif
- Set as dock icon on launch via `app.dock.setIcon(nativeImage)` with try/catch guard
