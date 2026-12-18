// Reads the text Quizlet's "Export" button gives: one card per line,
// term and definition separated by a tab (other separators are accepted too).

export interface ParsedRow {
  english: string;
  hebrew: string;
}

const HEBREW = /[\u0590-\u05FF]/;

function splitPair(line: string): [string, string] | null {
  const seps: (string | RegExp)[] = ['\t', /\s[-–—]\s/, ',', ':', '='];
  for (const sep of seps) {
    const idx = typeof sep === 'string' ? line.indexOf(sep) : line.search(sep);
    if (idx > 0) {
      const len = typeof sep === 'string' ? sep.length : (line.match(sep)?.[0].length ?? 1);
      return [line.slice(0, idx), line.slice(idx + len)];
    }
  }
  return null;
}

export function parseQuizlet(text: string): ParsedRow[] {
  let lines = text.split(/\r?\n/);
  // Quizlet can also export cards separated by ";" instead of new lines.
  if (lines.filter((l) => l.trim()).length <= 1 && text.includes(';')) lines = text.split(';');

  const rows: ParsedRow[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const pair = splitPair(line);
    if (!pair) continue;
    let [a, b] = pair.map((s) => s.trim());
    if (!a || !b) continue;
    // The English word always goes first, whichever way the set was built.
    if (HEBREW.test(a) && !HEBREW.test(b)) [a, b] = [b, a];
    rows.push({ english: a, hebrew: b });
  }
  return rows;
}
