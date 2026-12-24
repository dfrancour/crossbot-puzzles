# Crossbot puzzles

`README.md` describes the data and how to publish. Run `npm test` after changing code, and `npm run index` then `npm run check` after changing puzzles.

- **This repository is public, and its history is permanent.** Never commit a puzzle before its day, and don't spoil a puzzle in a commit message.
- **Crossbot's own puzzles only.** Never commit downloaded puzzles (LA Times or any other), or use their content in tests or fixtures. Invent examples.
- **The puzzle files are the data.** `index.json` is built from them; don't edit it by hand.
- **Readers depend on the index's fields**, and find each puzzle by its `path` there. Add fields freely; removing or changing one means a new `schema_version`, and the site ([crossword-player](https://github.com/dfrancour/crossword-player)'s `core/daily.mjs`) has to know it.
