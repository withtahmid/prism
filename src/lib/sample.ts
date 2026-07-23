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
- **Organize** — double-click a document in the sidebar to rename it, drag to reorder (or \`Alt\` \`↑\`/\`↓\`)
- **Open .md files** — use *Open .md / backup* in the sidebar, or simply **drag & drop** markdown files anywhere in the window
- **Make it yours** — the gear menu offers six accent colors, five reading fonts, a colorful-headings toggle, and an adjustable reading width
- **Download** — export any document as raw \`.md\` or PDF (dark or formal) — and **back up the whole workspace** as a single JSON file you can restore anytime
- **Editor niceties** — \`Tab\` indents two spaces, \`Enter\` continues lists and quotes automatically, every heading gets a linkable anchor, and deleting a document always asks first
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

Fence code with three backticks and a language name for syntax highlighting. Prism highlights JavaScript, TypeScript, Python, HTML, CSS, JSON, Bash, SQL, Rust, and Go:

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
