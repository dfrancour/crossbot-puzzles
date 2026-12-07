# Crossbot puzzles

Crossbot's crosswords, one per day, as [ipuz](https://libipuz.org/ipuz-spec.html) files with an index. The repository is the database: git is the store, GitHub serves the files.

**Status:** not launched. No puzzles yet.

## Reading it

```
https://raw.githubusercontent.com/dfrancour/crossbot-puzzles/main/index.json
https://raw.githubusercontent.com/dfrancour/crossbot-puzzles/main/puzzles/2026/2026-01-02.ipuz
```

Read the index, then fetch a puzzle by its date, always at `puzzles/YYYY/YYYY-MM-DD.ipuz`. Readers rely on that path, so it won't change. GitHub caches a file for about five minutes after a change; send `If-None-Match` with the last `ETag`, and an unchanged file isn't sent again.

**Spoilers:** each `.ipuz` holds its solution. The index doesn't.

## Layout

| Path | What's there |
|---|---|
| `puzzles/YYYY/YYYY-MM-DD.ipuz` | The puzzles, by date. These are the data. |
| `index.json` | Every puzzle, newest first. Built from the puzzles by `npm run index`; never edited by hand. |
| `src/` | The checks and the index builder. No dependencies; Node 22 or later. |
| `test/` | Tests. `test/fixtures/example.ipuz` is an example of the format, not a published puzzle. |
| `LICENSE-PUZZLES` | The puzzles' license. |

### The index

```json
{
  "schema_version": 1,
  "puzzles": [
    {"date":"2026-01-02","title":"Example Mini","author":"Crossbot","difficulty":"Friday","width":5,"height":5,"blocks":"#.......................#"}
  ]
}
```

- `date`: the day it was published, in New York. At most one puzzle a day, and a day may have none.
- `difficulty`: the day of the week it plays like, Monday the easiest to Saturday the hardest. It need not be the weekday of `date`.
- `title`: the puzzle's name, in plain text with curly quotes (’ “ ”), at most 40 characters. It never carries the date: readers show `date` themselves.
- `blocks`: the grid's shape, row by row from the top left: `#` for a block, `.` for a square. `width` × `height` characters, for drawing a small picture of the grid.

New fields may be added. `schema_version` goes up if a field is removed or changes meaning.

### A puzzle

An ipuz v2 crossword, as Crossbot's constructor exports it. `npm run check` requires:

- `author` is `Crossbot` and `origin` starts with `crossword-constructor`: nobody else's puzzles belong here;
- `date` (`MM/DD/YYYY`) matches the file's name and isn't in the future;
- a `title` as the index describes it, and a `difficulty` that is a day of the week;
- a grid and solution of the same shape, standard numbering, and exactly one clue for each answer.

`explanation` is the constructor's note, to show after solving.

## Publishing

```sh
cp some-puzzle.ipuz puzzles/2026/2026-01-02.ipuz
npm run index
npm run check
git add puzzles index.json
git commit -m 'add(2026-01-02): Example Mini'
```

Crossbot's publisher does the same with these scripts, commits as `Crossbot` and pushes. It adds puzzles only; corrections and withdrawals are by hand.

Publish a puzzle on its day, not before: everything here is public, answers included, and stays in the history.

To correct a puzzle, edit its file in place; to withdraw one, delete it. Then run `npm run index` and commit. Commit messages say what happened, without spoilers:

| | |
|---|---|
| `add(2026-01-02): Example Mini` | a new puzzle |
| `fix(2026-01-02): 12-Down's clue` | a correction |
| `remove(2026-01-02): why` | a withdrawal |

`git log -- puzzles/2026/2026-01-02.ipuz` is one puzzle's history.

Every push to `main` is checked again (`npm test`, `npm run check`), but by then it is public: check before pushing.

## License

The puzzles (`puzzles/`, `index.json` and the example in `test/fixtures/`) are licensed under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/): share and adapt them non-commercially, with credit to Crossbot and a link to this repository. The full text is in [`LICENSE-PUZZLES`](LICENSE-PUZZLES). It doesn't cover the code.

The puzzles are made with [spread the word(list)](https://www.spreadthewordlist.com/) by Brooke Husic and Enrique Henestroza Anguiano. The license named in a puzzle's `origin` field is the word list's, not the puzzle's.
