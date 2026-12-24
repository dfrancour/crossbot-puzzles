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

// The kinds of puzzle, and the folder each has: a day has at most one of each.
// index.json lists each kind apart, under its folder's name.
const FOLDERS = { crossword: 'puzzles', acrostic: 'acrostics' };
export const KINDS = Object.keys(FOLDERS);

// What kind of puzzle an ipuz says it is, or null if it's neither.
export function kindOf(p) {
  const has = (re) => Array.isArray(p?.kind) && p.kind.some((k) => re.test(k));
  if (has(/^https?:\/\/ipuz\.org\/acrostic(#|$)/)) return 'acrostic';
  return has(/^https?:\/\/ipuz\.org\/crossword(#|$)/) ? 'crossword' : null;
}

// Where a date's puzzle lives, relative to the repository. Readers work this
// out from the date, so it can't change.
export const puzzlePath = (date, kind = 'crossword') => `${FOLDERS[kind]}/${date.slice(0, 4)}/${date}.ipuz`;

// Puzzles are dated, and published, by the date in New York.
export const today = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now);

const isDate = (s) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
};

// Every crossword (puzzles) and acrostic (acrostics) under root, each oldest
// first, as { date, ipuz }, with what's wrong with each file as "path: problem".
export function readPuzzles(root, now = new Date()) {
  const crosswords = readKind(root, 'crossword', now), acrostics = readKind(root, 'acrostic', now);
  return { puzzles: crosswords.puzzles, acrostics: acrostics.puzzles, errors: [...crosswords.errors, ...acrostics.errors] };
}

function readKind(root, kind, now) {
  const puzzles = [];
  const errors = [];
  const dir = path.join(root, FOLDERS[kind]);
  const files = existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => !e.isDirectory()) : [];
  for (const e of files) {
    if (e.name === '.gitkeep') continue;
    const file = path.relative(root, path.join(e.parentPath, e.name)).split(path.sep).join('/');
    const date = file.match(/(\d{4}-\d{2}-\d{2})\.ipuz$/)?.[1];
    if (!date || !isDate(date) || file !== puzzlePath(date, kind)) {
      errors.push(`${file}: should be ${FOLDERS[kind]}/YYYY/YYYY-MM-DD.ipuz`);
      continue;
    }
    let ipuz;
    try {
      ipuz = JSON.parse(readFileSync(path.join(root, file), 'utf8'));
    } catch (err) {
      errors.push(`${file}: not JSON (${err.message})`);
      continue;
    }
    const problems = checkPuzzle(ipuz, date, now, kind);
    errors.push(...problems.map((p) => `${file}: ${p}`));
    if (!problems.length) puzzles.push({ date, ipuz });
  }
  puzzles.sort((a, b) => a.date.localeCompare(b.date));
  return { puzzles, errors };
}

// What's wrong with a puzzle published on a date; nothing if it's fine. kind:
// what it has to be (default: what it says it is, or else a crossword).
export function checkPuzzle(p, date, now = new Date(), kind = kindOf(p) ?? 'crossword') {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return ['not an ipuz object'];
  const errors = [];
  if (date > today(now)) errors.push(`dated after today (${today(now)} in New York); publish a puzzle on its day`);
  if (p.version !== 'http://ipuz.org/v2') errors.push('version is not http://ipuz.org/v2');
  if (kindOf(p) !== kind) errors.push(`kind is not an ipuz ${kind}`);
  const [y, m, d] = date.split('-');
  if (p.date !== `${m}/${d}/${y}`) errors.push(`date is ${JSON.stringify(p.date)}, expected "${m}/${d}/${y}"`);
  // Only Crossbot's own puzzles belong here. Downloaded ones have another
  // author and origin.
  if (p.author !== 'Crossbot') errors.push(`author is ${JSON.stringify(p.author)}, expected "Crossbot"`);
  if (!String(p.origin ?? '').startsWith(`${kind}-constructor`)) errors.push(`origin is not ${kind}-constructor`);
  errors.push(...checkTitle(p.title, date));
  if (!DAYS.includes(p.difficulty)) errors.push(`difficulty is ${JSON.stringify(p.difficulty)}, expected a day of the week`);
  return [...errors, ...(kind === 'acrostic' ? checkAcrostic(p) : checkGrid(p))];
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

// The size, and that puzzle and solution have it.
function checkSize(p) {
  const w = p.dimensions?.width, h = p.dimensions?.height;
  const size = (n) => Number.isInteger(n) && n >= 3 && n <= MAX_SIZE;
  if (!size(w) || !size(h)) return [`dimensions must be 3 to ${MAX_SIZE}`];
  const fits = (g) => Array.isArray(g) && g.length === h && g.every((row) => Array.isArray(row) && row.length === w);
  return fits(p.puzzle) && fits(p.solution) ? [] : [`puzzle and solution must be ${w}x${h}`];
}

// An acrostic's quotation, and its answers: each has a clue, every square of
// the grid is in one of them, the grid reads as the quotation, and their first
// letters spell the source. The format is in crossword-player's docs/acrostics.md.
// Problems don't quote the quotation: they end up in logs.
const letters = (s) => String(s ?? '').replace(/[æÆ]/g, 'ae').replace(/[œŒ]/g, 'oe').normalize('NFD').toUpperCase().replace(/[^A-Z]/g, '');
function checkAcrostic(p) {
  const errors = checkSize(p);
  if (errors.length) return errors;
  const block = String(p.block ?? '#');
  const open = new Map(); // "column,row" -> its letter, in reading order
  p.solution.forEach((row, r) => row.forEach((v, c) => {
    const isBlock = value(v) === block;
    if (isBlock !== (value(p.puzzle[r][c]) === block)) errors.push(`r${r}c${c}: a block in only one of puzzle and solution`);
    if (isBlock) return;
    if (!/^[A-Z]$/.test(value(v))) errors.push(`r${r}c${c}: bad letter ${JSON.stringify(v)}`);
    open.set(`${c},${r}`, value(v));
  }));
  if (errors.length) return errors;

  const clues = Array.isArray(p.clues?.Clues) ? p.clues.Clues : [];
  if (!clues.length) errors.push('no clues');
  const labels = new Set(), used = new Set();
  let initials = '';
  clues.forEach((c, i) => {
    const name = String(c?.label ?? '');
    if (!name || labels.has(name)) errors.push(`clue ${i + 1} needs a label of its own`);
    labels.add(name);
    if (typeof c?.clue !== 'string' || !c.clue.trim()) errors.push(`${name} has an empty clue`);
    const cells = Array.isArray(c?.cells) ? c.cells.map(String) : [];
    if (!cells.length) errors.push(`${name} has no squares`);
    for (const at of cells) {
      if (!open.has(at)) errors.push(`${name} has a square that isn't in the grid: ${at}`);
      else if (used.has(at)) errors.push(`${name} has a square another answer has: ${at}`);
      used.add(at);
    }
    initials += open.get(cells[0]) ?? '?';
  });
  const left = [...open.keys()].filter((at) => !used.has(at)).length;
  if (left) errors.push(`${left} squares are in no answer`);
  const quote = letters(p['org.libipuz:quote']), source = letters(p['org.libipuz:source']);
  if (!quote || quote !== [...open.values()].join('')) errors.push("the grid doesn't spell org.libipuz:quote");
  if (!source || source !== initials) errors.push("the answers' first letters don't spell org.libipuz:source");
  return errors;
}

// The grid, its numbering, and that every answer has exactly one clue.
function checkGrid(p) {
  const wrong = checkSize(p);
  if (wrong.length) return wrong;
  const { width: w, height: h } = p.dimensions;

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
// a puzzle. Acrostics have a list of their own, left out while there are none,
// so that a reader who only knows crosswords never meets one.
export function indexText(puzzles, acrostics = []) {
  const list = (name, all) => {
    const lines = [...all].sort((a, b) => b.date.localeCompare(a.date)).map(({ date, ipuz }) => `    ${JSON.stringify({
      date, title: ipuz.title, author: ipuz.author, difficulty: ipuz.difficulty,
      width: ipuz.dimensions.width, height: ipuz.dimensions.height, blocks: blocks(ipuz),
    })}`);
    return `  "${name}": [${lines.length ? `\n${lines.join(',\n')}\n  ` : ''}]`;
  };
  return `{\n  "schema_version": 1,\n${[list('puzzles', puzzles), ...(acrostics.length ? [list('acrostics', acrostics)] : [])].join(',\n')}\n}\n`;
}

// Everything wrong with the repository's data.
export function checkAll(root, now = new Date()) {
  const { puzzles, acrostics, errors } = readPuzzles(root, now);
  const file = path.join(root, 'index.json');
  const have = existsSync(file) ? readFileSync(file, 'utf8') : null;
  if (!errors.length && have !== indexText(puzzles, acrostics)) errors.push('index.json is out of date; run npm run index');
  return { count: puzzles.length + acrostics.length, errors };
}
