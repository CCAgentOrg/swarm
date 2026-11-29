# OpenSwarm documentation

The documentation site for OpenSwarm. It is a **separate application** from the
swarm hub: its own `package.json`, its own dependencies, no database — and it
exports to plain static files, so it can be deployed anywhere and on its own
domain.

```text
docs/
├── app/
│   ├── [[...slug]]/page.tsx   one route renders every page
│   ├── layout.tsx             header, sidebar, footer
│   └── globals.css            design tokens shared with the hub
├── components/                Callout, Card, Steps, Badge, CodeBlock, Sidebar
├── content/                   the pages, as .mdx — one file per page
├── lib/
│   ├── docs.ts                registers every page (imports them all)
│   ├── site.ts                repo and instance links
│   └── types.ts               page metadata types
├── mdx-components.tsx         components available inside .mdx
└── next.config.ts             output: "export"
```

## Run it locally

Requires Node.js 20.9 or newer.

```bash
cd docs
npm install
npm run dev        # http://localhost:3001
```

Port 3001 is the default so it can run beside the hub on 3000.

## Build

```bash
npm run build     # writes the static site to docs/out
npm run check     # verifies every internal link resolves to an exported page
```

`docs/out` is self-contained: HTML, CSS and a little JavaScript. Serve it with
any static file server.

## Deploy

Because the output is static, any static host works. On Vercel:

1. **Add a new project** from the same repository — do not reuse the hub's project.
2. Set **Root Directory** to `docs`.
3. Deploy. Vercel detects Next.js and, from `next.config.ts`, the static export.
4. Attach a domain or subdomain.

Then link the hub to it: set `NEXT_PUBLIC_DOCS_URL` on the **hub's** project to
the documentation address. The hub adds a *Docs* link to its header and footer
when the variable is set.

Other hosts: publish `docs/out` as the site root. Links use trailing slashes
(`/concepts/verification/`), so each page resolves to its own `index.html`
without rewrite rules.

## Writing a page

1. Create `docs/content/<section>/<page>.mdx`. Start it with the page's metadata:

   ```mdx
   export const meta = {
     title: "Page title",
     description: "One line, used in search and as the meta description.",
     section: "Concepts",
     order: 5,
   };
   ```

   Do not begin the body with a heading — the title is rendered for you.

2. Register it in `docs/lib/docs.ts`: one import, and one entry in `pages` with
   its `path` and the source file's location.

`section` must be one of the headings in `lib/types.ts`; `order` positions the
page within its section. The sidebar, the search index, the previous/next links
and the build's list of pages all derive from that one array.

### Components

Besides Markdown, these are available in every page:

| Component | Use |
|---|---|
| `<Callout type="note" \| "warn" \| "danger">` | A highlighted aside, with an optional `title` |
| `<Cards>` with `<Card title href>` | A grid of links |
| `<Steps>` | An ordered list drawn as numbered steps |
| `<Badge tone="get" \| "post" \| "ok" \| "warn" \| "bad">` | An inline label |

Internal links use ordinary paths (`/concepts/verification/`). `npm run check`
verifies that each one resolves to an exported page. External links open in a
new tab. Tables get a scroll container automatically.

### Content rules

- **Describe the code as it is, not as it is intended to become.** If a page
  says the hub enforces something, it should be enforced in `src/`.
- **State limits next to promises.** Where the hub's own copy overstates, the
  docs say so — see `content/status/limitations.mdx`.
- **Keep security detail out.** These pages are public. Findings with
  reproduction steps belong in `BACKLOG.md` at the repository root.

## Site-wide links

The repository URL, the default branch and the instance's name and address are
in `docs/lib/site.ts`. Change them when forking.
