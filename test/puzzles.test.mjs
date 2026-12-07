import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { blocks, checkAll, checkPuzzle, indexText, puzzlePath, readPuzzles, today } from '../src/puzzles.mjs';

const EXAMPLE = readFileSync(new URL('fixtures/example.ipuz', import.meta.url), 'utf8');
const NOW = new Date('2026-01-10T17:00:00Z');
const example = (change = () => {}) => { const p = JSON.parse(EXAMPLE); change(p); return p; };
const check = (change, date = '2026-01-02') => checkPuzzle(example(change), date, NOW);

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
  const later = example((p) => { p.date = '01/05/2026'; p.title = 'Later'; });
  const root = repo(t, { [puzzlePath('2026-01-02')]: example(), [puzzlePath('2026-01-05')]: later });
  const { puzzles, errors } = readPuzzles(root, NOW);
  assert.deepEqual(errors, []);
  const index = JSON.parse(indexText(puzzles));
  assert.deepEqual(index.puzzles.map((p) => p.date), ['2026-01-05', '2026-01-02']);
  assert.deepEqual(index.puzzles[1], {
    date: '2026-01-02', title: 'Example Mini', author: 'Crossbot', difficulty: 'Friday', width: 5, height: 5,
    blocks: blocks(example()),
  });
  const shape = blocks(example());
  assert.equal(shape.length, 25);
  assert.match(shape, /^[#.]+$/);
  assert.equal(shape, example().solution.flat().map((v) => (v === '#' ? '#' : '.')).join(''));
});

test('files in the wrong place, or that are not JSON, are reported', (t) => {
  const root = repo(t, {
    'puzzles/2025/2026-01-02.ipuz': example(), 'puzzles/2026/2026-02-30.ipuz': example(),
    'puzzles/notes.txt': 'hi', 'puzzles/2026/2026-01-03.ipuz': '{',
  });
  const { puzzles, errors } = readPuzzles(root, NOW);
  assert.equal(puzzles.length, 0);
  assert.equal(errors.filter((e) => /should be puzzles\//.test(e)).length, 3);
  assert.equal(errors.filter((e) => /not JSON/.test(e)).length, 1);
});

test('check wants an index that matches the puzzles', (t) => {
  const root = repo(t, { [puzzlePath('2026-01-02')]: example() });
  assert.match(checkAll(root, NOW).errors[0], /out of date/);
  writeFileSync(path.join(root, 'index.json'), indexText(readPuzzles(root, NOW).puzzles));
  assert.deepEqual(checkAll(root, NOW), { count: 1, errors: [] });
});

test('an empty repository is fine', (t) => {
  const root = repo(t, { 'index.json': indexText([]) });
  assert.deepEqual(checkAll(root, NOW), { count: 0, errors: [] });
});
