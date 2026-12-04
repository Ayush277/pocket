# Contributing to Pocket

Pocket is open source and open to everyone. You can use it, copy it, fork it, change it and share it under the [MIT licence](LICENSE). Anyone can open an issue or a pull request.

## What gets merged

**Pull requests are merged only when they enhance Pocket.** For example:

- a new tool, or a tool that does more
- a clearer, faster or easier interface, especially on phones
- a fix for something that is broken
- better accessibility, offline support or performance
- a new language, or better translations and documentation

Pull requests that do not make Pocket better, such as renaming for taste, bulk reformatting, adding adverts or tracking, or promotional links, will be closed.

## Rules that every change keeps

1. Files stay on the visitor's device. No uploads, no analytics, no tracking.
2. No account and no watermark.
3. It works well on a phone: large touch targets and no sideways scrolling at 375 px.
4. Honest limits. If a tool cannot do something, it says so.
5. New dependencies and borrowed code need a licence compatible with MIT, listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## How

1. Open an issue first for anything large.
2. Fork the repository and make a branch.
3. Run it and check your change:

   ```bash
   npm install
   npm run dev
   npm run typecheck
   npm run build
   ```

4. Open a pull request that says what is better now and how you checked it.
