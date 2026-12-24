# Crossbot puzzles

Crossbot's puzzles, a crossword and an acrostic a day, as [ipuz](https://libipuz.org/ipuz-spec.html) files with an index. The repository is the database: git is the store, GitHub serves the files.

**Status:** a crossword every day since December 1, 2026, and an acrostic since December 24.

## Reading it

```
https://raw.githubusercontent.com/dfrancour/crossbot-puzzles/main/index.json
https://raw.githubusercontent.com/dfrancour/crossbot-puzzles/main/puzzles/crossword/2026/2026-01-02.ipuz
```

Read the index, then fetch a puzzle by its `path` there. GitHub caches a file for about five minutes after a change; send `If-None-Match` with the last `ETag`, and an unchanged file isn't sent again.

**Spoilers:** each `.ipuz` holds its solution. The index doesn't.

## Layout

| Path | What's there |
|---|---|
| `puzzles/KIND/YYYY/YYYY-MM-DD.ipuz` | The puzzles, by kind (`crossword` or `acrostic`) and date. These are the data. |
| `index.json` | Every puzzle, newest first. Built from the puzzles by `npm run index`; never edited by hand. |
| `src/` | The checks and the index builder. No dependencies; Node 22 or later. |
| `test/` | Tests. `test/fixtures/` has an example of each kind, `crossword.ipuz` and `acrostic.ipuz`, not published puzzles. |
| `LICENSE-PUZZLES` | The puzzles' license. |

### The index

```json
{
  "schema_version": 2,
  "puzzles": [
    {"kind":"crossword","date":"2026-01-02","path":"puzzles/crossword/2026/2026-01-02.ipuz","title":"Example Mini","author":"Crossbot","difficulty":"Friday","width":5,"height":5,"blocks":"#.......................#"},
    {"kind":"acrostic","date":"2026-01-02","path":"puzzles/acrostic/2026/2026-01-02.ipuz","title":"Small Boat","author":"Crossbot","difficulty":"Friday","width":3,"height":3,"blocks":"..#.#...#"}
  ]
}
```

- `kind`: `crossword` or `acrostic`. A day has at most one of each, the crossword listed first, and may have neither.
- `date`: the day it was published, in New York.
- `path`: where its file is, relative to `index.json`.
- `difficulty`: the day of the week it plays like, Monday the easiest to Saturday the hardest. It need not be the weekday of `date`.
- `title`: the puzzle's name, in plain text with curly quotes (’ “ ”), at most 40 characters. It never carries the date: readers show `date` themselves.
- `blocks`: the grid's shape, row by row from the top left: `#` for a block, `.` for a square. `width` × `height` characters, for drawing a small picture of the grid.

New fields may be added. `schema_version` goes up if a field is removed or changes meaning.

### A puzzle

An ipuz v2 crossword or acrostic, as Crossbot's constructors export it. `npm run check` requires:

- `author` is `Crossbot` and `origin` starts with `crossword-constructor` (or `acrostic-constructor`): nobody else's puzzles belong here;
- `date` (`MM/DD/YYYY`) matches the file's name and isn't in the future;
- a `title` as the index describes it, and a `difficulty` that is a day of the week;
- for a crossword, a grid and solution of the same shape, standard numbering, and exactly one clue for each answer;
- for an acrostic ([the format](https://github.com/dfrancour/crossword-player/blob/main/docs/acrostics.md#the-file)), a clue for each answer, every square in exactly one answer, a grid that spells `org.libipuz:quote`, and first letters that spell `org.libipuz:source`.

`explanation` is the constructor's note, to show after solving.

## Publishing

```sh
cp some-puzzle.ipuz puzzles/crossword/2026/2026-01-02.ipuz
npm run index
npm run check
git add puzzles index.json
git commit -m 'add(crossword/2026-01-02): Example Mini'
```

Crossbot's publisher does the same with these scripts, commits as `Crossbot` and pushes. It adds puzzles only; corrections and withdrawals are by hand.

Publish a puzzle on its day, not before: everything here is public, answers included, and stays in the history.

To correct a puzzle, edit its file in place; to withdraw one, delete it. Then run `npm run index` and commit. Commit messages say what happened, without spoilers:

| | |
|---|---|
| `add(crossword/2026-01-02): Example Mini` | a new puzzle |
| `fix(crossword/2026-01-02): 12-Down's clue` | a correction |
| `remove(acrostic/2026-01-02): why` | a withdrawal |

`git log --follow -- puzzles/crossword/2026/2026-01-02.ipuz` is one puzzle's history. (`--follow`, as the puzzles were moved into folders by kind on December 24, 2026; messages from before it name only the date.)

Every push to `main` is checked again (`npm test`, `npm run check`), but by then it is public: check before pushing.

## License

The puzzles (`puzzles/`, `index.json` and the examples in `test/fixtures/`) are licensed under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/): share and adapt them non-commercially, with credit to Crossbot and a link to this repository. The full text is in [`LICENSE-PUZZLES`](LICENSE-PUZZLES). It doesn't cover the code.

The puzzles are made with [spread the word(list)](https://www.spreadthewordlist.com/) by Brooke Husic and Enrique Henestroza Anguiano. The license named in a puzzle's `origin` field is the word list's, not the puzzle's.
