// The play log, read back (#1786): for each place, each version's slowest 1% of frames and long frames a minute, and a place that got worse
// between the last two versions by more than the noise, with the commonest cause there. The record is the game's own (src/core/playLog.ts):
//
//   node tools/playLog.mjs .scratch/play-log.jsonl     what the dev server wrote as Jamie played
//   node tools/playLog.mjs <file>                      a record copied with `playlog copy` in the console (lines round it are ignored)
import { readFileSync } from 'node:fs';
import { parseNotes, summarise, summaryText } from '../src/core/playLog.ts';

const file = process.argv[2];
if (!file) {
  console.error('usage: node tools/playLog.mjs <file>   (the dev server keeps .scratch/play-log.jsonl; `playlog copy` in the console gives the rest)');
  process.exit(1);
}
let text;
try {
  text = readFileSync(file, 'utf8');
} catch (e) {
  console.error(`can't read ${file}: ${e.message}`);
  process.exit(1);
}
const notes = parseNotes(text);
console.log(`${notes.length} minute${notes.length === 1 ? '' : 's'} of play in ${file}`);
console.log(summaryText(summarise(notes)));
