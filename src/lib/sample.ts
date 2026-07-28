// the handbook is a permanent, editable reference document with a reserved id
export const GUIDE_ID = 'guide'
export const SAMPLE_TITLE = 'Markdown Handbook'

export const SAMPLE = `# Welcome to Prism

**Prism** is a free, dark-first **markdown editor and reader** that runs entirely in your browser. There's nothing to install and no account to create — everything you write is *saved locally* on your device and never sent anywhere.

> [!TIP]
> Use the toggle in the top bar to switch views: **Write** is a distraction-free editor, **Split** shows your markdown and its live preview side by side, and **Read** gives you a clean, centered page for reading.

This handbook is a complete guide to the markdown syntax Prism understands, and it lives permanently in your sidebar. Edit it freely to experiment — and create your own documents with the **+ New document** button.

## The studio at a glance

- **Three view modes** — Write, Split, and Read, with a **draggable divider** between the split panes (double-click it to reset)
- **Synced scrolling** — in Split view the preview follows your place as you scroll the markdown, and vice versa
- **Zoom** — magnify from 50% to 200% with the toolbar buttons, \`Ctrl\` \`+\` / \`Ctrl\` \`-\` / \`Ctrl\` \`0\`, or \`Ctrl\` + scroll wheel
- **Collapsible sidebar** — press \`Ctrl\` \`B\` or click the panel icon to write distraction-free
- **Search everything** — press \`Ctrl\` \`K\` to find any document by title or content
- **Find & replace** — press \`Ctrl\` \`F\` to search the document you're editing; \`Enter\` and \`Shift\` \`Enter\` step through matches, and the panel can replace one match or all of them
- **Outline** — press \`Ctrl\` \`Shift\` \`O\` for a heading list that follows your scrolling; click any entry to jump there
- **Organize** — double-click a document in the sidebar to rename it, drag to reorder (or \`Alt\` \`↑\`/\`↓\`), and use the copy icon to duplicate it
- **Open .md files** — use *Open .md / backup* in the sidebar, or simply **drag & drop** markdown files anywhere in the window
- **Make it yours** — the gear menu offers six accent colors, five reading fonts, a colorful-headings toggle, and an adjustable reading width
- **Download** — export any document as raw \`.md\`, a self-contained \`.html\` page, or PDF (dark or formal) — and **back up the whole workspace** as a single JSON file you can restore anytime
- **Editor niceties** — \`Tab\` indents two spaces and \`Shift\` \`Tab\` outdents (both work across a whole selection), \`Ctrl\` \`B\` / \`Ctrl\` \`I\` / \`Ctrl\` \`E\` wrap the selected text in bold, italics, or code, \`Enter\` continues lists and quotes automatically, every heading gets a linkable anchor, and deleting a document always asks first
- **Live preview extras** — hover a code block for a **Copy** button, and click any task checkbox to tick it off right in the preview
- **Private & local** — every document lives in your browser's localStorage; nothing is ever uploaded

## What is Markdown?

Markdown is a lightweight markup language for formatting plain text. Instead of clicking toolbar buttons, you type simple punctuation — asterisks for **bold**, hashes for headings, dashes for lists — and it renders as rich text. It's the standard for README files, documentation, notes, and blogs across the web.

## Headings

Start a line with 1–6 \`#\` characters. Level 1 and 2 headings get an underline:

\`\`\`markdown
# Heading 1
## Heading 2
### Heading 3
#### Heading 4
\`\`\`

## Text formatting

\`\`\`markdown
**bold**   *italic*   ***bold italic***
~~strikethrough~~   ==highlight==   \`inline code\`
\`\`\`

renders as: **bold**, *italic*, ***bold italic***, ~~strikethrough~~, ==highlight==, and \`inline code\`.

## Links & images

\`\`\`markdown
[link text](https://example.com)
![alt text](https://example.com/image.png)
\`\`\`

Bare URLs like https://example.com are linked automatically. You can also link to any heading in the same document — try it: [jump to the Tables section](#tables).

## Lists

Use \`-\`, \`*\`, or \`+\` for bullets and numbers for ordered lists. Indent two spaces to nest — and just press \`Enter\`: Prism continues the list for you (an empty item ends it):

1. First step
2. Second step
3. Third step, with details:
   - a nested bullet
   - another one

### Task lists

\`\`\`markdown
- [x] a completed task
- [ ] an open task
\`\`\`

- [x] Learn markdown basics
- [x] Try all three view modes
- [ ] Write something great

## Blockquotes

\`\`\`markdown
> Quoted text — great for citations and pull quotes.
\`\`\`

> "The best writing tool is the one that gets out of your way."
> — every writer, eventually

## Callouts

GitHub-style admonitions draw attention to important notes. Five flavors are supported:

\`\`\`markdown
> [!NOTE]
> Useful context the reader should know.
\`\`\`

> [!NOTE]
> Useful context the reader should know.

> [!TIP]
> A helpful suggestion or shortcut.

> [!IMPORTANT]
> Information the reader shouldn't miss.

> [!WARNING]
> Something that needs caution.

> [!CAUTION]
> Deleting a document can't be undone.

## Code blocks

Fence code with three backticks and a language name for syntax highlighting, and hover the block for a **Copy** button. Over forty languages are supported — JavaScript, TypeScript, Python, C, C++, C#, Java, Kotlin, Swift, Go, Rust, Ruby, PHP, Lua, R, Elixir, Haskell, SQL, HTML, CSS, JSON, YAML, TOML, Bash, PowerShell, Dockerfile, Makefile, Terraform, GraphQL, diffs, markdown itself, and more — including the short aliases you already type (\`yml\`, \`c++\`, \`rb\`, \`kt\`, \`tf\`, \`ps1\`, \`sh\`). Use \`text\` when you want no highlighting:

\`\`\`ts
interface Doc {
  id: string;
  title: string;
  updated: number;
}

// Everything persists to localStorage
export function save(docs: Doc[]): void {
  localStorage.setItem('prism-md.v1', JSON.stringify(docs));
}
\`\`\`

\`\`\`python
def fibonacci(n: int) -> int:
    """Classic recursion demo."""
    return n if n < 2 else fibonacci(n - 1) + fibonacci(n - 2)
\`\`\`

\`\`\`cpp
#include <vector>

// C, C++, C#, Java, Kotlin, Swift and friends all highlight
template <typename T>
T sum(const std::vector<T>& xs) {
  T total = 0;
  for (const auto& x : xs) total += x;
  return total;
}
\`\`\`

\`\`\`yaml
# config files too — YAML, TOML, INI, JSON
name: prism
build:
  command: npm run build
  publish: dist
  minify: true
\`\`\`

\`\`\`diff
--- a/README.md
+++ b/README.md
@@ -1,3 +1,3 @@
-Old line that went away
+New line that replaced it
 unchanged context line
\`\`\`

## Tables

Pipes make columns; the second row sets alignment with colons (\`:---\` left, \`:---:\` center, \`---:\` right):

\`\`\`markdown
| Feature | Status | Notes |
|:--------|:------:|------:|
| Tables  |   ✓    | aligned |
\`\`\`

| Feature | Status | Notes |
|:--------|:------:|------:|
| GFM tables | ✓ | alignment supported |
| Task lists | ✓ | see above |
| Callouts | ✓ | five flavors |
| Math | ✓ | TeX subset |
| Mermaid | ✓ | rendered live |

## Math

Wrap TeX in single \`$\` for inline math like $E = mc^2$, or double \`$$\` on their own lines for display math:

$$
\\frac{1}{n} \\sum_{i=1}^{n} (x_i - \\mu)^2 \\le \\sigma^2 \\cdot \\pi
$$

Greek letters (\`\\alpha\`, \`\\sigma\`, \`\\pi\`), fractions, square roots, super/subscripts, and common operators are supported.

## Footnotes

Reference with \`[^1]\` and define anywhere with \`[^1]: text\` — definitions collect at the bottom of the document[^1].

## Horizontal rules

Three or more dashes on their own line:

---

## Diagrams

Mermaid diagrams render right in the preview (and in PDF exports). The rendering engine loads lazily, only when a document actually contains a diagram:

\`\`\`mermaid
graph LR
  Write --> Preview
  Preview --> Read
  Read --> Write
\`\`\`

## Your documents, your device

Prism keeps every document in your browser's localStorage — the green dot in the sidebar means your work is saved. Nothing is uploaded, tracked, or shared. Happy writing!

[^1]: Like this one. Footnotes are numbered by the label you give them.
`
