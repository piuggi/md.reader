# md.reader

A beautiful editorial markdown reader for macOS, built with Electron.

**Typography:** DM Serif Display · Switzer · Geist Mono  
**Aesthetic:** Dark-first, Swiss editorial, generous whitespace

## Install

```bash
cd md.reader
npm install
npm start
```

## Usage

**Open a file:**
- Drag and drop any `.md` file onto the window
- `⌘O` to open via file dialog
- CLI: `npm start -- /path/to/file.md`

**Reading controls:**
- `⌘⇧T` — Toggle dark/light theme
- `⌘⇧K` — Toggle table of contents sidebar
- `⌘+` / `⌘-` — Increase/decrease font size
- `⌘0` — Reset font size
- `⌘F` — Find in document
- `⌘⇧F` — Toggle fullscreen

**Live reload:** Files auto-refresh when saved externally.

## Customization

### Typography
Edit the font imports in `renderer/index.html` and the `--font-body`, `--font-heading`, and `--font-mono` variables in `renderer/styles.css`.

### Colors
All colors are defined as CSS custom properties in the `[data-theme='dark']` and `[data-theme='light']` blocks in `styles.css`.

### Content Width
Adjust `--content-width` (default: `680px`) in the `:root` block.

## Packaging as a .app

To create a standalone macOS app:

```bash
npm install --save-dev @electron/packager
npx @electron/packager . "md.reader" --platform=darwin --arch=arm64 --overwrite
```

This creates `md.reader-darwin-arm64/md.reader.app` which you can move to `/Applications`.

## License

MIT
