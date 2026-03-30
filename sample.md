# The Architecture of Reading

> "The details are not the details. They make the design."  
> — Charles Eames

Good typography is invisible. When it works, you don't notice it — you simply *read*. When it fails, the friction is everywhere: in the line that's too long, the spacing that's too tight, the heading that doesn't breathe.

This is a test document for **md.reader**, a markdown reader built for the kind of reading experience you'd expect from a well-typeset editorial page.

## Vertical Rhythm

The foundation of comfortable reading is consistent vertical spacing — what typographers call *vertical rhythm*. Every element on the page should snap to an invisible baseline grid, creating a sense of order that the eye follows naturally.

Paragraphs need room to breathe. Lists need structure. Headings need hierarchy. And the white space between them is not empty — it's *active*, giving shape to the content the way silence gives shape to music.

### The Measure

The *measure* (line length) of body text should be between 45 and 75 characters. Too short and the eye bounces too frequently. Too long and the reader loses their place on the return sweep.

This document is set at a content width of 680px, which at 18px base font size lands comfortably in that range.

## Code

Code blocks should feel like a natural part of the reading experience, not a foreign element dropped in from another context:

```typescript
interface MarkdownReader {
  parse(content: string): string;
  render(html: string): void;
  watch(filePath: string): void;
}

const reader: MarkdownReader = {
  parse: (content) => marked.parse(content),
  render: (html) => {
    document.querySelector('.article').innerHTML = html;
  },
  watch: (filePath) => {
    chokidar.watch(filePath).on('change', () => {
      const updated = fs.readFileSync(filePath, 'utf-8');
      reader.render(reader.parse(updated));
    });
  },
};
```

Inline code like `npm install` or `const x = 42` should blend seamlessly with prose.

## Lists

Ordered lists with monospaced counters:

1. Identify the problem clearly
2. Research existing solutions
3. Prototype the simplest possible version
4. Refine based on actual use
5. Ship it

Unordered lists:

- Typography is a system, not a style
- Constraints breed creativity
- The best tools disappear into the work

### Task Lists

- [x] Set up Electron shell
- [x] Configure marked.js with highlight.js
- [x] Design editorial CSS
- [ ] Add print stylesheet refinements
- [ ] Package as .app

## Tables

| Property | Dark | Light |
|----------|------|-------|
| Background | `#0a0a0a` | `#fafafa` |
| Foreground | `#ededed` | `#1a1a1a` |
| Muted | `#888` | `#666` |
| Border | `#222` | `#e5e5e5` |
| Link | `#a1a1ff` | `#4a4aff` |

## Blockquotes

> Typography is two-dimensional architecture, based on experience and imagination, and guided by rules and readability.
>
> — Hermann Zapf

Nested quotes:

> First level — the main thought.
>
> > Second level — a supporting detail or counterpoint.

## Horizontal Rules

Content before.

---

Content after.

## Images

When images are included, they should be given room to exist as their own element, not crammed inline with text.

## The Details

The small things: smart curly quotes, proper em dashes — like this one — hanging punctuation on blockquotes, ligatures where the font supports them. These are the details that separate *reading* from *looking at text*.

This is md.reader. Happy reading.
