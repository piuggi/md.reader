# md.reader — Decision Log

Architectural and design decisions, with rationale.

---

### 001. Standalone Electron app over VS Code extension
**Date:** 2026-03-28
**Decision:** Build md.reader as a standalone Electron app, not a VS Code extension.
**Why:** VS Code's markdown extension API exposes only 3 contribution points (previewStyles, markdownItPlugins, previewScripts). No layout control, no window chrome, no sidebar panels. The editorial reading experience — custom titlebar, TOC sidebar, find-in-document, drag-and-drop, live reload — exceeds what the extension sandbox can deliver. Estimated 60-70% effort for 30-40% of the experience.
**Alternative considered:** VS Code extension with `markdown.styles` CSS injection. Rejected because TOC sidebar is impossible within the preview panel, find-in-document not available in preview webview, and CSS cascade fights VS Code's own styles.

---

### 002. Display name: md.reader
**Date:** 2026-03-28
**Decision:** Use "md.reader" as the display name everywhere. Internal JS API stays `window.mdread`.
**Why:** Dots aren't valid in JS property access syntax without bracket notation. Keeping the API as `mdread` avoids `window['md.reader']` everywhere in renderer code.

---

### 003. Dark-first, Swiss-editorial design direction
**Date:** 2026-03-28 (established at scaffolding)
**Decision:** Dark theme is primary. Design references: geist.co + madebyteacher.com.
**Why:** No gradients, no shadows, no rounded-corner-everything. Hierarchy from type size, weight, and spacing. Typography stack: DM Serif Display (headings), Switzer (body), Geist Mono (code). Same stack as chris.piuggi.com.

---

### 004. esbuild for renderer bundling
**Date:** 2026-03-28
**Decision:** Use esbuild to bundle renderer.js + deps into a single IIFE file. Keep `contextIsolation: true` and `nodeIntegration: false`.
**Why:** The renderer used `require()` which is unavailable with `nodeIntegration: false`. Enabling node integration would weaken security. Bundling is the standard Electron pattern — fast (13ms builds), zero runtime config, preserves security model.
**Alternative considered:** Enabling `nodeIntegration: true`. Rejected because it exposes the full Node.js API to the renderer, which is an unnecessary security surface for a tool that opens arbitrary files.

---

### 005. Mutually exclusive sidebars (file tree vs TOC)
**Date:** 2026-03-28
**Decision:** File tree and TOC share the same 280px left sidebar slot. Opening one closes the other.
**Why:** Keeps the reading UI clean and avoids dual-sidebar layout complexity. The user's flow is: open folder (file tree appears), click a file, toggle to TOC for heading navigation, toggle back for file switching. Both use the same CSS pattern (fixed position, slide-in transform, sibling selector for content margin).
**Alternative considered:** Tabs for open files + separate sidebar for folder browsing. Rejected as over-engineered for a reading tool — file tree navigation is sufficient.

---

### 006. Folder tree shows only directories containing markdown
**Date:** 2026-03-28
**Decision:** `scanFolder()` only includes folders that recursively contain at least one .md file. Empty folders and non-markdown-only folders are hidden.
**Why:** The tree is for navigating markdown content. Showing empty directories or folders with only images/configs adds noise. Filters: dot-dirs, node_modules, depth limit 10.

---

### 007. Folder-first — always open with a folder context
**Date:** 2026-03-28
**Decision:** App always opens in folder mode. No more empty state on launch.
**Why:** The user reads markdown files daily as part of engineering work. Opening into an empty state adds friction. The CWD is almost always relevant. If a file is opened directly, its parent folder provides the browsing context.

---

### 008. Split pane via Cmd+\ with Cmd+Click to target other pane
**Date:** 2026-03-28
**Decision:** Side-by-side reading via a toggleable split view. Cmd+Click on a file in the tree opens it in the opposite pane and auto-activates split if needed.
**Why:** Comparing two markdown files (e.g., an ADR and its implementation, or two versions of a spec) is a common workflow. The interaction model: normal click = active pane, Cmd+Click = other pane. This avoids a separate "open in right pane" UI element.
**Alternative considered:** Always-on dual pane. Rejected — single-pane reading is the primary use case, split is occasional.

---

### 009. marked 12.x renderer uses positional args, not token objects
**Date:** 2026-03-28
**Decision:** Custom renderer methods use `code(code, language)` and `codespan(code)` signatures.
**Why:** marked 12.0.2 passes raw strings as positional arguments to renderer methods, not `{ text, lang }` token objects. The token-object pattern is marked v14+. Using positional args is correct for the installed version. Verified by introspecting `...args` in a test script.

---

### 010. Dynamic panes (1-4) with close buttons, replacing hardcoded left/right
**Date:** 2026-03-28
**Decision:** Panes are dynamically created DOM elements in an ordered array, max 4. Each has a hover-visible close button. Cmd+Click opens a new pane.
**Why:** The hardcoded left/right model was too rigid. Users reading architecture docs, ADRs, and specs frequently need to compare 3-4 files. Dynamic panes with close buttons let users control their reading layout without predefined slots.
**Alternative considered:** Tab bar for switching files in a single pane. Rejected — side-by-side reading is the core use case for multi-file, not sequential switching.

---

### 011. Warm neutral color palette for reduced eye strain
**Date:** 2026-03-28
**Decision:** Shifted both themes from pure grey to warm neutrals. Dark: `#111110` bg / `#e8e4dc` fg. Light: `#faf9f6` bg / `#2c2a25` fg.
**Why:** Pure white-on-black and pure black-on-white cause more eye strain during extended reading. Warm off-whites (cream) and warm off-blacks reduce contrast harshness while maintaining readability. Matches the editorial design direction — warm tones feel more considered and less "default dark mode."

---

### 012. Responsive content width scaling with viewport
**Date:** 2026-03-28
**Decision:** Content width grows with window: 840px base → 920/1060/1200px at breakpoints.
**Why:** The original 680px was optimal for ~65 chars/line at 18px but felt narrow on a 27" display. Wider content at larger viewports uses the available space while still maintaining readable line lengths. The breakpoints are conservative — even at 1200px, line length stays comfortable.
