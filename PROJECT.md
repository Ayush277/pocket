# Pocket: Project Spec

A browser-based toolbox for PDFs, images, data, text and developer tasks. Files are processed on the user's device and are never uploaded. This document records the original spec for the base build. Section 10 has the current status.

---

## 1. References

| | Primary: JellyKit | Secondary: HellYeah |
|---|---|---|
| URL | https://jellykit.site/ | https://hellyeahpdf.vercel.app/dashboard |
| Made by | Abhinav Jha (X: @AbhinavXJ) | GitHub: [Ashutoshx7/hellyeahpdf](https://github.com/Ashutoshx7/hellyeahpdf) |
| Pitch | 540+ tools that run in the browser | Started as a PDF toolkit, now a studio for PDF, image, video and audio |
| Size (as shown) | 548 tools, 12 headline categories | 78 tools plus 3 marked "Planned" |
| Look | Bold borders, offset shadows, category colours, uppercase headings | Minimal dark, soft cards, large headings |
| Use it for | **Structure and behaviour (what we replicate)** | Ideas for later: video, audio, workflows |

Observed on 5 December 2026. Counts and features may change.

### Ground rules
- Replicate the structure, flows and features. Write our own code, copy, icons and branding.
- Do not reuse either site's name, logo, text, sponsor blocks or user numbers.
- GitHub reports no license for the HellYeah repo, so do not copy its code.
- Credit both projects in the README as inspiration.

---

## 2. Product principles
1. **Local first.** No file leaves the device.
2. **No account, no watermark.**
3. **Works offline** after the first visit.
4. **One pattern for every tool**, so adding a tool is cheap.
5. **Honest limits.** Say what a tool cannot do.

---

## 3. Site map (following JellyKit)

| Route | Page |
|---|---|
| `/` | Dashboard |
| `/<category>/` | Category page |
| `/tools/<slug>/` | Tool page |
| `/recent/` | Recent files |
| `/favorites/` | Pinned tools |
| `/settings/` | Settings |
| `/privacy/` | How data is handled |
| `/contact/` | Contact |
| `*` | 404 with search and a link home |

---

## 4. Layout

### 4.1 App shell
- **Sidebar:** logo, collapse button, "Search everything" (⌘K), Home, Recent, Favorites, category list with tool counts and expandable shortcuts, then Contact, Privacy and Settings at the bottom.
- **Top bar:** page title, keyboard hints, language picker, "Local" status badge, theme toggle, settings.
- **Mobile:** sidebar becomes a drawer.

### 4.2 Dashboard, top to bottom
1. Hero: headline, one-line privacy promise, primary actions.
2. Universal drop zone: drop, choose or paste any file; detect its type and suggest tools.
3. Stats: tool count, category count, uploads (0).
4. Quick actions.
5. Recent files, with an empty state.
6. Favorites, with an empty state.
7. Most used (hand-picked list, no tracking).
8. One section per category: featured cards, short list, "All tools" link.
9. Privacy section.
10. Footer.

### 4.3 Category page
- Header: number, name, description, tool count.
- Featured and popular tools.
- Full list with sorting (Recommended, Popular, Recently used, A–Z) and a filter by input type.
- Links to other categories.

### 4.4 Tool page
- Header: category, tool name, favorite star, related tools, "Add files", main action button, "Local" badge.
- Body: drop zone, then file list, options and live preview, then download.
- Status bar: current step and "runs in this browser".
- Below: three-step how-to, FAQ, related tools (also helps search ranking).

---

## 5. Core features

| Feature | Behaviour |
|---|---|
| Command palette | ⌘K / Ctrl+K searches tools by name and keyword |
| Open file | ⌘O / Ctrl+O |
| Paste | ⌘V / Ctrl+V loads a file from the clipboard |
| Favorites | Star a tool; stored locally |
| Recent files | Name, size, type, thumbnail; can be turned off |
| Keep copies | Optional, off by default, size cap per file (JellyKit: 25 MB) |
| Theme | Light, Dark, System |
| Local data | Show storage used; clear history; erase everything |
| Offline | Service worker caches the app |
| Capability check | Detect browser support and adapt tools |

---

## 6. Tool inventory

### 6.1 JellyKit categories

| # | Category | Tools shown | Examples |
|---|---|---|---|
| 1 | Images | 99 | Photo editor, compressor, converter, resizer, cropper, metadata remover |
| 2 | PDF | 62 | See 6.2 |
| 3 | Data | 38 | CSV studio, JSON studio, CSV cleaner, CSV charts, duplicate row finder |
| 4 | Developer | 134 | Regex tester, diff checker, JWT decoder, Base64, hash, UUID, timestamp, SQL and YAML formatters |
| 5 | Text | 69 | Markdown editor, text cleaner, word counter, sort lines, LaTeX editor |
| 6 | Design | 45 | Color picker, gradients, palettes, shadows, contrast checker, type scale |
| 7 | Files | 17 | File inspector, ZIP create and extract, file type detector |
| 8 | Utilities | 91 | Unit converters, calculators, QR codes |
| 9 | Business | 32 | Invoice, receipt, expense report, margin and break-even calculators |
| 10 | Social | 33 | Post and banner sizes, character counter, caption formatter |
| 11 | Security | 36 | Password and passphrase generators, text redactor, EXIF remover |
| 12 | Media | 41 | Audio trimmer, waveform, video to GIF, frame extractor, compress video |

The sidebar also lists **Career** (1 tool). Per-category counts add up to more than 548, so some tools probably appear in more than one category.

### 6.2 PDF tools (JellyKit)

- **Workspaces:** PDF Editor, PDF Studio, PDF Viewer, Page Organizer, LaTeX Editor
- **Pages:** Merge, Split, Extract, Delete, Reorder, Rotate, Duplicate, Reverse, Remove by range, Extract odd or even, Merge front and back scans
- **Layout:** N-up, Booklet, Crop, Resize pages, Add margins
- **Edit:** Annotate, Sign, Watermark, Page numbers, Header and footer, Add date, Bates numbering, Flatten form, Redact
- **Optimise and compare:** Compress, Compare
- **To PDF:** Images, Text, Markdown, Word, PowerPoint, HTML
- **From PDF:** Images, JPG, PNG, WebP, Text, HTML, Extract images, Page screenshot
- **Security:** Unlock, Protect, Change password, Restrict permissions
- **Inspect:** Metadata, Remove metadata, Size analyzer, Structure, Page counter, Page size, Version, Fonts, Attachments, Color spaces, Word counter
- **Present:** Presentation mode

### 6.3 HellYeah extras (candidates for later)

| Area | Tools |
|---|---|
| Image (AI on device) | Remove background, upscale, remove objects |
| Image | Passport photo, collage, image to SVG, layered editor |
| Video | Compress, convert, trim and crop, merge, speed, social formats, timeline editor, automatic subtitles |
| Audio | Compress and convert, trim and merge, remove silence, speech to text, noise reduction, podcast editor |
| Workflow | Chain PDF and image tools and run them on many files |
| Scan | Scan document, OCR PDF |
| PDF | Repair, posterize, overlay, split pages in half, remove blank pages, grayscale, invert colours |
| Sharing | Peer-to-peer file share; whiteboard and share-for-review (planned) |

---

## 7. Tech stack (proposed)

| Need | Choice |
|---|---|
| Framework | Next.js (App Router, static export), TypeScript. JellyKit appears to use Next.js |
| Styling | Tailwind CSS with CSS variables for themes |
| Icons | Lucide |
| Search | Own command palette |
| Storage | IndexedDB (via `idb-keyval`), localStorage for preferences |
| PDF | @cantoo/pdf-lib (write and encrypt), pdf.js (render) |
| Images | Canvas, OffscreenCanvas |
| Data | Papa Parse |
| ZIP | fflate |
| Heavy work | Web Workers |
| Later | ffmpeg.wasm, tesseract.js, on-device AI models |
| Hosting | Vercel or any static host |

Some PDF features (encryption, strong compression) need more than pdf-lib. Choose those libraries when we reach them.

---

## 8. Architecture

```
src/
  app/                  routes
  components/shell/     sidebar, top bar, command palette
  components/tool/      drop zone, runner, outputs
  registry/             categories.ts, tools.ts
  tools/                tool UI and logic, grouped by category
  lib/                  storage, file handling, PDF and canvas helpers
  styles/tokens.css     colours
scripts/                asset copy, service worker, local server
```

**The tool registry drives everything.** Sidebar, dashboard, category pages, search and SEO text all read from it.

```ts
type Tool = {
  slug: string;
  name: string;
  category: string;
  description: string;
  keywords: string[];
  accepts: string[];
  featured?: boolean;
  status: "ready" | "planned";
};
```

Counts shown in the UI must come from the registry and include only `ready` tools.

---

## 9. Base design tokens

Keep all styling in tokens so the custom UI can replace it later.

| Token | Starting value (dark) |
|---|---|
| Background | `#161614` |
| Text | `#DCD8CF` |
| Accent | Choose our own |
| Font | Inter |
| Borders | Solid, 2px, with offset shadow |
| Categories | One colour each |

---

## 10. Build plan

Status (5 December 2026): all six phases are built. The name is Pocket, the UI uses Relic UI and Uiverse.io components, and the registry holds 198 tools in 14 categories. The README lists the limits.

| Phase | Scope | Done when |
|---|---|---|
| 1. Foundation | Project setup, tokens, app shell, registry, routes | Every route renders and themes switch |
| 2. Shared features | Drop zone, ⌘K, favorites, recent files, settings, privacy | State survives a reload |
| 3. First tools | The 12 below | Each works end to end with no upload |
| 4. Polish | Mobile, accessibility, offline, SEO pages | Works offline on desktop and mobile |
| 5. Our own UI | New design and extra features | To be defined |
| 6. Expansion | More categories, video, audio, workflows | Ongoing |

**First 12 tools:** Merge PDF, Split PDF, Compress PDF, Images to PDF, PDF to Images, Image Compressor, Image Converter, JSON Formatter, Diff Checker, QR Code Generator, Password Generator, Word Counter.

---

## 11. Quality bar
- No network request carries file content.
- Large files show progress, and failures explain why. Originals are never changed.
- Keyboard accessible, readable contrast, usable at 375px width.
- Sanitise untrusted SVG, HTML and Markdown.
- Any analytics must be disclosed on the privacy page.

---

## 12. To add later
- [x] Product name and logo
- [x] UI direction
- [x] Languages: English, Hindi, Spanish (interface only)
- [ ] Custom domain
- [ ] Donation link (shown as "Upcoming")
- [x] Project licence: MIT
- [x] Phone-first layout, motion and tool guide
- [ ] Translated tool names and descriptions
- [ ] OCR languages other than English
- [ ] Testing in Safari and Firefox
