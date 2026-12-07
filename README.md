# Justice for Jacky — unofficial community information hub

**Internal only.** Not for public release until reviewed with a partner NGO. Brief and open items live in Notion.

- Copy: `i18n/<locale>.json` (en is the source; every locale must have every key). Locale flags, incl. `needsReview`, in `i18n/locales.json`.
- Source URLs and the GoFundMe link: `src/site.json`. Page structure: `src/template.html`.
- `node scripts/build.mjs` → `dist/` (fails on missing/empty/unknown keys, external scripts, embedded media, missing noindex).
- Preview: `pnpm preview` (or `npx serve dist`). Pages stays disabled; see `.github/workflows/pages.yml` for launch steps.

Content rules: unofficial, no suspect names, no attack video, no payment handling, every fact cited.
