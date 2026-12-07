// Reads the puzzle files, checks them, and builds the index from them. The
// puzzle files are the data; index.json only repeats what's in them.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MAX_SIZE = 50; // the crossword player's limit
const MAX_TITLE = 40;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// The old form, which put the date before the title: Mon, Dec 7, 2026 - "...".
const DATED = new RegExp(`^(${DAYS.map((d) => d.slice(0, 3)).join('|')}), (${MONTHS.join('|')}) \\d{1,2}, \\d{4}\\b`);

// Where a date's puzzle lives, relative to the repository. Readers work this
// out from the date, so it can't change.
export const puzzlePath = (date) => `puzzles/${date.slice(0, 4)}/${date}.ipuz`;

// Puzzles are dated, and published, by the date in New York.
export const today = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now);

const isDate = (s) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
};

// Every puzzle under root, oldest first, as { date, ipuz }, with what's wrong
// with each file as "path: problem".
export function readPuzzles(root, now = new Date()) {
  const puzzles = [];
  const errors = [];
  const dir = path.join(root, 'puzzles');
  const files = existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => !e.isDirectory()) : [];
  for (const e of files) {
    if (e.name === '.gitkeep') continue;
    const file = path.relative(root, path.join(e.parentPath, e.name)).split(path.sep).join('/');
    const date = file.match(/(\d{4}-\d{2}-\d{2})\.ipuz$/)?.[1];
    if (!date || !isDate(date) || file !== puzzlePath(date)) {
      errors.push(`${file}: should be puzzles/YYYY/YYYY-MM-DD.ipuz`);
      continue;
    }
    let ipuz;
    try {
      ipuz = JSON.parse(readFileSync(path.join(root, file), 'utf8'));
    } catch (err) {
      errors.push(`${file}: not JSON (${err.message})`);
      continue;
    }
    const problems = checkPuzzle(ipuz, date, now);
    errors.push(...problems.map((p) => `${file}: ${p}`));
    if (!problems.length) puzzles.push({ date, ipuz });
  }
  puzzles.sort((a, b) => a.date.localeCompare(b.date));
  return { puzzles, errors };
}

// What's wrong with a puzzle published on a date; nothing if it's fine.
export function checkPuzzle(p, date, now = new Date()) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return ['not an ipuz object'];
  const errors = [];
  if (date > today(now)) errors.push(`dated after today (${today(now)} in New York); publish a puzzle on its day`);
  if (p.version !== 'http://ipuz.org/v2') errors.push('version is not http://ipuz.org/v2');
  if (!Array.isArray(p.kind) || !p.kind.some((k) => /^https?:\/\/ipuz\.org\/crossword(#|$)/.test(k))) errors.push('kind is not an ipuz crossword');
  const [y, m, d] = date.split('-');
  if (p.date !== `${m}/${d}/${y}`) errors.push(`date is ${JSON.stringify(p.date)}, expected "${m}/${d}/${y}"`);
  // Only Crossbot's own puzzles belong here. Downloaded ones have another
  // author and origin.
  if (p.author !== 'Crossbot') errors.push(`author is ${JSON.stringify(p.author)}, expected "Crossbot"`);
  if (!String(p.origin ?? '').startsWith('crossword-constructor')) errors.push('origin is not crossword-constructor');
  errors.push(...checkTitle(p.title, date));
  if (!DAYS.includes(p.difficulty)) errors.push(`difficulty is ${JSON.stringify(p.difficulty)}, expected a day of the week`);
  return [...errors, ...checkGrid(p)];
}

// A title names the puzzle: plain text with curly quotes, and never its date,
// which readers show from date.
function checkTitle(t, date) {
  if (typeof t !== 'string' || !t.trim()) return ['no title'];
  const [y, m, d] = date.split('-');
  const errors = [];
  if (/[<>]|&#?\w+;/.test(t)) errors.push('title is not plain text');
  if (/['"]/.test(t)) errors.push('title has straight quotes; use ’ ‘ “ ”');
  if (DATED.test(t) || t.includes(date) || t.includes(`${m}/${d}/${y}`)) errors.push('title repeats the date; readers show date themselves');
  if (t !== t.trim() || /[\r\n]/.test(t)) errors.push('title has spaces at its ends, or a line break');
  if (t.length > MAX_TITLE) errors.push(`title is longer than ${MAX_TITLE} characters`);
  return errors;
}

// The grid's shape, row by row: # for a block, . for a square. It gives
// nothing away, so the index carries it for readers to draw.
export function blocks(p) {
  const block = String(p.block ?? '#');
  return p.solution.map((row) => row.map((v) => (value(v) === block ? '#' : '.')).join('')).join('');
}

const value = (v) => String(v && typeof v === 'object' ? v.cell ?? v.value : v);

// The grid, its numbering, and that every answer has exactly one clue.
function checkGrid(p) {
  const w = p.dimensions?.width, h = p.dimensions?.height;
  const size = (n) => Number.isInteger(n) && n >= 3 && n <= MAX_SIZE;
  if (!size(w) || !size(h)) return [`dimensions must be 3 to ${MAX_SIZE}`];
  const fits = (g) => Array.isArray(g) && g.length === h && g.every((row) => Array.isArray(row) && row.length === w);
  if (!fits(p.puzzle) || !fits(p.solution)) return [`puzzle and solution must be ${w}x${h}`];

  const block = String(p.block ?? '#'), empty = String(p.empty ?? 0);
  const open = p.solution.map((row) => row.map((v) => value(v) !== block));
  const errors = [];
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    if (open[r][c] !== (value(p.puzzle[r][c]) !== block)) errors.push(`r${r}c${c}: a block in only one of puzzle and solution`);
    else if (open[r][c] && !/^[A-Z0-9]{1,8}$/.test(value(p.solution[r][c]))) errors.push(`r${r}c${c}: bad answer ${JSON.stringify(p.solution[r][c])}`);
  }
  if (errors.length) return errors;

  const at = (r, c) => Boolean(open[r]?.[c]);
  const expected = { Across: [], Down: [] };
  let n = 0;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    if (!open[r][c]) continue;
    const across = !at(r, c - 1) && at(r, c + 1), down = !at(r - 1, c) && at(r + 1, c);
    if (across || down) n++;
    if (across) expected.Across.push(n);
    if (down) expected.Down.push(n);
    const want = across || down ? String(n) : empty;
    if (value(p.puzzle[r][c]) !== want) errors.push(`r${r}c${c}: numbered ${value(p.puzzle[r][c])}, expected ${want}`);
  }
  for (const [dir, numbers] of Object.entries(expected)) {
    const clues = Array.isArray(p.clues?.[dir]) ? p.clues[dir] : [];
    const got = clues.map((c) => Number(c?.number));
    for (const k of numbers) if (got.filter((x) => x === k).length !== 1) errors.push(`${k}-${dir} needs exactly one clue`);
    for (const c of clues) {
      if (!numbers.includes(Number(c?.number))) errors.push(`${c?.number}-${dir} has a clue but no answer`);
      else if (typeof c.clue !== 'string' || !c.clue.trim()) errors.push(`${c.number}-${dir} has an empty clue`);
    }
  }
  return errors;
}

// index.json's text: newest first, one puzzle to a line, nothing that spoils
// a puzzle.
export function indexText(puzzles) {
  const lines = [...puzzles].sort((a, b) => b.date.localeCompare(a.date)).map(({ date, ipuz }) => `    ${JSON.stringify({
    date, title: ipuz.title, author: ipuz.author, difficulty: ipuz.difficulty,
    width: ipuz.dimensions.width, height: ipuz.dimensions.height, blocks: blocks(ipuz),
  })}`);
  return `{\n  "schema_version": 1,\n  "puzzles": [${lines.length ? `\n${lines.join(',\n')}\n  ` : ''}]\n}\n`;
}

// Everything wrong with the repository's data.
export function checkAll(root, now = new Date()) {
  const { puzzles, errors } = readPuzzles(root, now);
  const file = path.join(root, 'index.json');
  const have = existsSync(file) ? readFileSync(file, 'utf8') : null;
  if (!errors.length && have !== indexText(puzzles)) errors.push('index.json is out of date; run npm run index');
  return { count: puzzles.length, errors };
}
