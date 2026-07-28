# Prism — Free Online Markdown Editor & Reader with Live Preview

**[✨ Try Prism now → withtahmid.github.io/prism](https://withtahmid.github.io/prism/)**

Prism is a **free, open-source markdown editor and reader** that runs entirely in your browser. Write markdown with a **live preview**, syntax-highlighted code blocks, GFM tables, task lists, callouts, TeX math, and footnotes — in a beautiful dark-first interface. No sign-up, no server, no tracking: every document is saved to your browser's localStorage and **never leaves your device**.

![Prism markdown editor — split view with live preview](public/og.png)

## Why Prism?

- ⚡ **Instant live preview** — rendering happens on every keystroke with a dependency-free custom engine
- 🌗 **Dark-first design** — an editor that's easy on the eyes, with a distraction-free Read mode
- 🔒 **Private by design** — documents persist locally in your browser; nothing is uploaded or tracked
- 📄 **Multi-document** — create, import, rename, and organize documents in a collapsible sidebar (`Ctrl+B`)
- 🚀 **Zero install** — it's a static web page; open the link and start writing

## Features

- **Three view modes** — Write (editor only), Split (editor + live preview), Read (clean centered reading page)
- **Resizable split view** — drag the divider to resize editor/preview (20–80%, double-click to reset)
- **Synced scrolling** — in Split view the preview tracks your position as you scroll the markdown, and vice versa
- **Zoom** — 50–200% magnification via toolbar buttons, `Ctrl` `+` / `-` / `0`, or `Ctrl` + scroll wheel
- **Import** — open `.md` files from the sidebar or drag & drop them anywhere in the window
- **Search** — `Ctrl+K` quick switcher searches titles and content with highlighted snippets
- **Find & replace** — `Ctrl+F` searches the current document with match counts, `Enter`/`Shift+Enter` stepping, optional case matching, and replace / replace-all (in Read mode the browser's own find takes over the rendered page)
- **Document outline** — `Ctrl+Shift+O` docks a heading list that highlights your position as you scroll and jumps both panes when clicked
- **Interactive task lists** — click a `- [ ]` checkbox in the preview to tick it; the markdown source updates
- **Duplicate documents** — copy any document (including the handbook) straight from the sidebar
- **Customizable appearance** — six curated accent schemes (Notion Red by default, plus Azure, Jade, Marigold, Iris, and Orchid — derived from Notion's dark-mode palette, all WCAG AA on the dark background), five common reading fonts (IBM Plex Sans, Inter, System UI, Georgia, JetBrains Mono), a colorful-headings toggle, and adjustable reading width
- **Export** — download as `.md`, as a single styled `.html` page (styles inlined, diagrams baked in as SVG), as a dark PDF exactly as rendered, or as a formal black-on-white PDF
- **Workspace backup & restore** — one click exports every document + settings to a single JSON file; restore it anytime through the Open button (existing documents are always kept)
- **Heading anchors** — GitHub-style slug ids on every heading, so `[table of contents](#section)` links jump to their section
- **Syntax highlighting for 40+ languages** — JavaScript/TypeScript, Python, C, C++, C#, Java, Kotlin, Swift, Scala, Dart, Objective-C, Go, Rust, Zig, Ruby, PHP, Perl, Lua, R, MATLAB, Elixir, Haskell, Clojure/Lisp, Solidity, assembly, SQL, HTML/XML (plus Vue, Svelte, Jinja, ERB), CSS/SCSS/Less, JSON/JSONC, YAML, TOML/INI, Bash/Zsh/Fish, PowerShell, Batch, Dockerfile, Makefile, Terraform/HCL, GraphQL, Protobuf, diffs & patches, and markdown itself — with the aliases you'd expect (`yml`, `c++`, `cs`, `rb`, `kt`, `tf`, `ps1`, `sh`, `py`…). Use `text` for no highlighting at all
- **One-click code copy** — every code block in the preview has a Copy button (in the header, or floating on hover for plain blocks)
- **GitHub Flavored Markdown** — tables with column alignment, task lists, strikethrough, autolinks
- **Callouts / admonitions** — `> [!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`
- **TeX math** — inline `$E = mc^2$` and display `$$…$$` blocks (Greek letters, fractions, roots, sub/superscripts)
- **Mermaid diagrams** — rendered live in the preview and in PDF exports (the library lazy-loads only when a document contains a diagram)
- **Footnotes**, `==highlights==`, images, and horizontal rules
- **Keyboard-friendly & accessible** — `Ctrl+B` sidebar, `Ctrl+K` search, `Ctrl+F` find, `Ctrl+Shift+O` outline, `Ctrl` `±`/`0` zoom, `Tab`/`Shift+Tab` indent & outdent (whole selections too), `Ctrl+B`/`Ctrl+I`/`Ctrl+E` wrap the selection in bold/italic/code, Enter auto-continues lists/quotes, `Alt+↑/↓` reorders docs, arrow-key split resizing, visible focus rings, and `prefers-reduced-motion` support
- **Safe by default** — deleting a document asks for confirmation; documents survive corrupted storage and sync across tabs
- **Built-in Markdown Handbook** — a permanent, editable reference document covering every supported feature; it can't be deleted, so help is always one click away
- **Installable PWA** — web manifest and app icons; add it to your home screen or dock

## Quick start

Use it online at **[withtahmid.github.io/prism](https://withtahmid.github.io/prism/)**, or run it locally:

```bash
git clone https://github.com/withtahmid/prism.git
cd prism
npm install
npm run dev
```

Other scripts:

```bash
npm run build     # type-check + production build
npm run lint      # oxlint
npm run preview   # serve the production build
npm run test:e2e  # browser test suite (needs `npm run preview` running)
```

## Tech stack

- [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/) + [Vite](https://vite.dev/)
- Custom dependency-free markdown renderer (`src/lib/md-engine.ts`); the only runtime dependencies are React and mermaid (lazy-loaded solely for documents with diagrams)
- Deployed to GitHub Pages via GitHub Actions on every push to `main`

## Configuration

Appearance is configured in-app via the settings (gear) menu and persists per browser:

| Setting | Default | Description |
|---------|---------|-------------|
| Accent color | `#FF7369` (Notion Red) | Six schemes: Notion Red, Azure, Jade, Marigold, Iris, Orchid |
| Reading font | IBM Plex Sans | IBM Plex Sans, Inter, System UI, Georgia, JetBrains Mono |
| Colorful headings | on | Accent `#` glyphs and graded heading colors |
| Reading width | `760px` | Preview column width, 560–1040px |

## Deployment

Pushing to `main` triggers `.github/workflows/deploy.yml`, which lints, builds, and publishes `dist/` to GitHub Pages at [withtahmid.github.io/prism](https://withtahmid.github.io/prism/). One-time setup: in the repository settings, set **Pages → Source** to **GitHub Actions**.

## License

[MIT](LICENSE)

## Keywords

markdown editor · online markdown editor · markdown reader · markdown live preview · free markdown editor · markdown viewer · GFM · dark mode markdown · markdown notes · browser markdown editor

---

Made by [withtahmid](https://github.com/withtahmid). Contributions and issues welcome.
