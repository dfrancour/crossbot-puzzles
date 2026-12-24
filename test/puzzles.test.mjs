import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { blocks, checkAll, checkPuzzle, indexText, kindOf, puzzlePath, readPuzzles, today } from '../src/puzzles.mjs';

const fixture = (kind) => readFileSync(new URL(`fixtures/${kind}.ipuz`, import.meta.url), 'utf8');
const CROSSWORD = fixture('crossword'), ACROSTIC = fixture('acrostic'); // the acrostic: ON A RAT, from TAN and OAR
const NOW = new Date('2026-01-10T17:00:00Z');
const made = (text) => (change = () => {}) => { const p = JSON.parse(text); change(p); return p; };
const crossword = made(CROSSWORD), acrostic = made(ACROSTIC);
const check = (change, date = '2026-01-02') => checkPuzzle(crossword(change), date, NOW);

// A throwaway repository holding puzzles by path.
function repo(t, files) {
  const root = mkdtempSync(path.join(tmpdir(), 'crossbot-puzzles-'));
  t.after(() => rmSync(root, { recursive: true }));
  for (const [file, data] of Object.entries(files)) {
    mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    writeFileSync(path.join(root, file), typeof data === 'string' ? data : JSON.stringify(data));
  }
  return root;
}

test("the constructor's export passes", () => {
  assert.deepEqual(check(), []);
});

test('only Crossbot puzzles, on their own date', () => {
  assert.match(check((p) => { p.author = 'A. Nother'; })[0], /author/);
  assert.match(check((p) => { p.origin = 'somewhere else'; })[0], /origin/);
  assert.match(check(undefined, '2026-01-03')[0], /^date is/);
  assert.match(check((p) => { p.date = '01/11/2026'; }, '2026-01-11')[0], /after today/);
  assert.match(check((p) => { p.title = 'A &amp; B'; })[0], /plain text/);
  assert.match(check((p) => { p.difficulty = 'Hard'; })[0], /difficulty/);
});

test('a title names the puzzle, not its date, with curly quotes', () => {
  assert.deepEqual(check((p) => { p.title = 'Don’t “Stop”'; }), []);
  assert.deepEqual(check((p) => { p.title = 'So Long, 2026'; }), []);
  assert.match(check((p) => { p.title = "Don't Stop"; })[0], /straight quotes/);
  assert.match(check((p) => { p.title = 'Fri, Jan 2, 2026 - “EXAMPLE”'; })[0], /repeats the date/);
  assert.match(check((p) => { p.title = 'Example 2026-01-02'; })[0], /repeats the date/);
  assert.match(check((p) => { p.title = 'Example 01/02/2026'; })[0], /repeats the date/);
  assert.match(check((p) => { p.title = 'x'.repeat(41); })[0], /longer than 40/);
  assert.match(check((p) => { p.title = ' Example'; })[0], /spaces at its ends/);
  assert.match(check((p) => { p.title = ''; })[0], /no title/);
});

test('a broken grid, numbering or clue list fails', () => {
  assert.match(check((p) => { p.solution[0][1] = ''; })[0], /r0c1: bad answer/);
  assert.match(check((p) => { p.solution[0][1] = '#'; })[0], /r0c1: a block in only one/);
  assert.match(check((p) => { p.puzzle[0][1] = 9; })[0], /r0c1: numbered 9, expected 1/);
  assert.match(check((p) => { p.puzzle.pop(); })[0], /must be 5x5/);
  assert.match(check((p) => { p.clues.Down.pop(); })[0], /5-Down needs exactly one clue/);
  assert.match(check((p) => { p.clues.Across.push({ number: 9, clue: 'Extra' }); })[0], /9-Across has a clue but no answer/);
  assert.match(check((p) => { p.clues.Across[0].clue = ' '; })[0], /1-Across has an empty clue/);
  assert.deepEqual(checkPuzzle(null, '2026-01-02', NOW), ['not an ipuz object']);
});

test('today is the date in New York', () => {
  assert.equal(today(new Date('2026-01-10T04:59:00Z')), '2026-01-09');
  assert.equal(today(new Date('2026-01-10T05:00:00Z')), '2026-01-10');
});

test('the index lists puzzles newest first, without spoilers', (t) => {
  const later = crossword((p) => { p.date = '01/05/2026'; p.title = 'Later'; });
  const root = repo(t, { [puzzlePath('2026-01-02', 'crossword')]: crossword(), [puzzlePath('2026-01-05', 'crossword')]: later });
  const { puzzles, errors } = readPuzzles(root, NOW);
  assert.deepEqual(errors, []);
  const index = JSON.parse(indexText(puzzles));
  assert.deepEqual(index.puzzles.map((p) => p.date), ['2026-01-05', '2026-01-02']);
  assert.deepEqual(index.puzzles[1], {
    kind: 'crossword', date: '2026-01-02', path: 'puzzles/crossword/2026/2026-01-02.ipuz', title: 'Example Mini', author: 'Crossbot', difficulty: 'Friday', width: 5, height: 5,
    blocks: blocks(crossword()),
  });
  const shape = blocks(crossword());
  assert.equal(shape.length, 25);
  assert.match(shape, /^[#.]+$/);
  assert.equal(shape, crossword().solution.flat().map((v) => (v === '#' ? '#' : '.')).join(''));
});

test('files in the wrong place, or that are not JSON, are reported', (t) => {
  const root = repo(t, {
    'puzzles/crossword/2025/2026-01-02.ipuz': crossword(), 'puzzles/crossword/2026/2026-02-30.ipuz': crossword(),
    'puzzles/2026/2026-01-02.ipuz': crossword(), 'puzzles/sudoku/2026/2026-01-02.ipuz': crossword(),
    'puzzles/notes.txt': 'hi', 'puzzles/crossword/2026/2026-01-03.ipuz': '{',
  });
  const { puzzles, errors } = readPuzzles(root, NOW);
  assert.equal(puzzles.length, 0);
  assert.equal(errors.filter((e) => /should be puzzles\//.test(e)).length, 5);
  assert.equal(errors.filter((e) => /not JSON/.test(e)).length, 1);
});

test('check wants an index that matches the puzzles', (t) => {
  const root = repo(t, { [puzzlePath('2026-01-02', 'crossword')]: crossword() });
  assert.match(checkAll(root, NOW).errors[0], /out of date/);
  writeFileSync(path.join(root, 'index.json'), indexText(readPuzzles(root, NOW).puzzles));
  assert.deepEqual(checkAll(root, NOW), { count: 1, errors: [] });
});

test('an empty repository is fine', (t) => {
  const root = repo(t, { 'index.json': indexText([]) });
  assert.deepEqual(checkAll(root, NOW), { count: 0, errors: [] });
});

test('an acrostic passes, and a broken one says how without quoting it', () => {
  const wrong = (change) => checkPuzzle(acrostic(change), '2026-01-02', NOW);
  assert.equal(kindOf(acrostic()), 'acrostic');
  assert.equal(kindOf(crossword()), 'crossword');
  assert.deepEqual(wrong(), []);
  assert.match(wrong((p) => { p.origin = 'crossword-constructor'; })[0], /origin is not acrostic-constructor/);
  assert.match(wrong((p) => { p.difficulty = undefined; })[0], /difficulty/);
  assert.match(wrong((p) => { p.clues.Clues[0].clue = ' '; })[0], /A has an empty clue/);
  assert.match(wrong((p) => { p.clues.Clues[1].label = 'A'; })[0], /label of its own/);
  assert.match(wrong((p) => { p.clues.Clues[0].cells.pop(); })[0], /1 squares are in no answer/);
  assert.match(wrong((p) => { p.clues.Clues[0].cells[2] = [0, 2]; })[0], /another answer has/);
  assert.match(wrong((p) => { p.clues.Clues[0].cells[2] = [2, 0]; })[0], /isn't in the grid/);
  assert.match(wrong((p) => { p.solution[0][0] = 'ON'; })[0], /bad letter/);
  assert.match(wrong((p) => { delete p.clues; })[0], /no clues/);
  assert.deepEqual(wrong((p) => { p['org.libipuz:quote'] = 'On a cat.'; }), ["the grid doesn't spell org.libipuz:quote"]);
  assert.deepEqual(wrong((p) => { delete p['org.libipuz:source']; }), ["the answers' first letters don't spell org.libipuz:source"]);
});

test('a day can have one of each kind, the crossword listed first', (t) => {
  const day = '2026-01-02', next = '2026-01-03';
  const root = repo(t, {
    [puzzlePath(day, 'acrostic')]: acrostic(), [puzzlePath(day, 'crossword')]: crossword(),
    [puzzlePath(next, 'acrostic')]: acrostic((p) => { p.date = '01/03/2026'; }),
  });
  const { puzzles, errors } = readPuzzles(root, NOW);
  assert.deepEqual(errors, []);
  const index = JSON.parse(indexText(puzzles));
  assert.equal(index.schema_version, 2);
  assert.deepEqual(index.puzzles.map((p) => `${p.date} ${p.kind}`), [`${next} acrostic`, `${day} crossword`, `${day} acrostic`]);
  assert.deepEqual(index.puzzles[2], {
    kind: 'acrostic', date: day, path: 'puzzles/acrostic/2026/2026-01-02.ipuz', title: 'Small Boat', author: 'Crossbot', difficulty: 'Friday',
    width: 3, height: 3, blocks: '..#.#...#',
  });
  assert.doesNotMatch(JSON.stringify(index), /\brat\b|T\. O/i);
  writeFileSync(path.join(root, 'index.json'), indexText(puzzles));
  assert.deepEqual(checkAll(root, NOW), { count: 3, errors: [] });
});

test('a puzzle in the other kind’s folder is refused', (t) => {
  const root = repo(t, { [puzzlePath('2026-01-02', 'crossword')]: acrostic(), [puzzlePath('2026-01-02', 'acrostic')]: crossword() });
  const { errors } = readPuzzles(root, NOW);
  assert.ok(errors.includes('puzzles/crossword/2026/2026-01-02.ipuz: kind is not an ipuz crossword'));
  assert.ok(errors.includes('puzzles/acrostic/2026/2026-01-02.ipuz: kind is not an ipuz acrostic'));
});
