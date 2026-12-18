// Reads words copied from Quizlet. Two formats are understood:
// 1. "Export" text: one card per line, term and definition separated by a tab (or " - ", ",", ":").
// 2. Text copied straight from a set's page: the English word on one line and its
//    Hebrew translation on the next line.
// Every row must pair an English side with a Hebrew side; anything else is skipped.

export interface ParsedRow {
  english: string;
  hebrew: string;
}

const HEBREW = /[\u0590-\u05FF]/;
// On a set's page the list starts after this heading; everything before it is page chrome.
const LIST_START = /(Terms in this set|מונחים ב)[^\n]*\n/i;

function splitPair(line: string): [string, string] | null {
  const seps: (string | RegExp)[] = ['\t', /\s[-–—]\s/, ',', ':', '='];
  for (const sep of seps) {
    const m = typeof sep === 'string' ? { index: line.indexOf(sep), len: sep.length } : (() => {
      const r = line.match(sep);
      return { index: r?.index ?? -1, len: r?.[0].length ?? 0 };
    })();
    if (m.index > 0) return [line.slice(0, m.index), line.slice(m.index + m.len)];
  }
  return null;
}

/** Puts the English side first; null unless exactly one side is Hebrew. */
function orient(a: string, b: string): ParsedRow | null {
  a = a.trim();
  b = b.trim();
  if (!a || !b) return null;
  const ha = HEBREW.test(a);
  const hb = HEBREW.test(b);
  if (ha === hb) return null;
  return ha ? { english: b, hebrew: a } : { english: a, hebrew: b };
}

export function parseQuizlet(input: string): ParsedRow[] {
  let text = input;
  const start = text.match(LIST_START);
  if (start?.index !== undefined) text = text.slice(start.index + start[0].length);

  let lines = text.split(/\r?\n/);
  // Quizlet can also export cards separated by ";" instead of new lines.
  if (lines.filter((l) => l.trim()).length <= 1 && text.includes(';')) lines = text.split(';');

  const rows: ParsedRow[] = [];
  let pending: string | null = null; // a line waiting for its partner on the next line

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    const pair = splitPair(line);
    const row = pair && orient(pair[0], pair[1]);
    if (row) {
      rows.push(row);
      pending = null;
      continue;
    }

    const joined = pending !== null ? orient(pending, line) : null;
    if (joined) {
      rows.push(joined);
      pending = null;
    } else {
      pending = line;
    }
  }
  return rows;
}
