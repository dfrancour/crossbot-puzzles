#!/usr/bin/env node
// node src/cli.mjs check   check every puzzle, and that index.json matches them
// node src/cli.mjs index   check every puzzle, then rewrite index.json from them

import { renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { checkAll, indexText, readPuzzles } from './puzzles.mjs';

const root = path.resolve(import.meta.dirname, '..');
const cmd = process.argv[2];

function fail(errors) {
  for (const e of errors) console.error(e);
  process.exitCode = 1;
}

if (cmd === 'check') {
  const { count, errors } = checkAll(root);
  if (errors.length) fail(errors);
  else console.log(`${count} ${count === 1 ? 'puzzle' : 'puzzles'}, all good`);
} else if (cmd === 'index') {
  const { puzzles, acrostics, errors } = readPuzzles(root);
  if (errors.length) fail(errors); // never index a bad puzzle
  else {
    const file = path.join(root, 'index.json');
    writeFileSync(`${file}.tmp-${process.pid}`, indexText(puzzles, acrostics));
    renameSync(`${file}.tmp-${process.pid}`, file);
    const n = puzzles.length + acrostics.length;
    console.log(`indexed ${n} ${n === 1 ? 'puzzle' : 'puzzles'}`);
  }
} else {
  fail(['usage: node src/cli.mjs check|index']);
}
