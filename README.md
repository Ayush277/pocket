# Pocket

Everything you need, in your pocket. 198 tools for PDFs, images, video, audio, data, text and more that run in your browser. Your files are not uploaded.

## Privacy by design

- Tools run in your browser. Pocket has no server that receives files.
- Recent files, kept copies, saved workflows and the whiteboard are encrypted with AES-256-GCM before they are stored, using a non-exportable key made on your device. This protects the data at rest, not an unlocked browser. Downloaded results are ordinary files.
- A content security policy (in `vercel.json`, repeated in each page) blocks connections to other sites. Hugging Face is the one exception, for AI model downloads. If you host elsewhere, send the same headers so background workers are covered too.

## Open source

Pocket is free and open to everyone under the [MIT licence](LICENSE). Use it, fork it, send ideas.

**Pull requests are merged only when they enhance Pocket.** Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## Run

```bash
npm install
```

```bash
npm run dev
```

For the production build, which includes offline support:

```bash
npm run build
```

```bash
npm start
```

`npm run build` writes a static site to `out/`; `npm start` serves it at http://localhost:3211.

## Deploy

Hosted on Vercel from this repository: pushes to `main` update the site, and other branches get preview builds. [`vercel.json`](vercel.json) sets the build command and the `out/` folder.

| Variable | Meaning |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | Full public address, used in the sitemap. On Vercel it defaults to the production domain |
| `NEXT_PUBLIC_BASE_PATH` | Only if the site lives under a path, such as `/pocket`. Leave unset on Vercel |

## What is inside

14 categories: PDF, Images, Video, Audio, Data, Developer, Text, Design, Files, Utilities, Business, Social, Security and Career. Plus search, favorites, recent files, workflows, themes, three interface languages and offline use.

Made for phones first: a thumb-reach dock, a swipeable tool menu, and an animated guide on every tool that shows the next step. Animations and the guide can be switched off in Settings.

## Limits

- Tool names and descriptions are in English; only the main interface is translated (English, Hindi, Spanish).
- AI tools download their model from Hugging Face on first use.
- OCR reads English only.
- PDF compression and some conversions redraw pages, so text may stop being selectable. Each tool says so.
- Office conversions keep text and tables, not the exact layout.
- Video and audio tools need a browser with WebCodecs. Large files can run out of memory.
- Peer-to-peer tools exchange a connection code by hand, and may fail on strict networks.
- Sponsor slots are marked "Upcoming".

## Support

If Pocket is useful to you, you can [buy me a tea](https://buymeatea.in/ayushkr27).

## Adding a tool

1. Add it to `src/registry/tools.ts`.
2. Add its component to the category file in `src/tools/` (many need only a `define({...})` entry).

## Credits

- Interface components from [Vengeance UI](https://www.vengeanceui.com), [Relic UI](https://relic-ui.vercel.app) and [Uiverse.io](https://uiverse.io)
- Ideas from [JellyKit](https://jellykit.site/) by Abhinav Jha and [HellYeah](https://hellyeahpdf.vercel.app/dashboard) ([source](https://github.com/Ashutoshx7/hellyeahpdf)). Code, copy and branding here are our own.

Licences for third party code, fonts and models are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Contact

- Portfolio: https://ayushkdev.vercel.app/
- GitHub: https://github.com/Ayush277
- LinkedIn: https://www.linkedin.com/in/ayushkumar277
- LeetCode: https://leetcode.com/u/Happy277/
- Instagram: https://www.instagram.com/ayushkr.27/
