// Reads a word list pasted from anywhere: an AI chat, a document, Quizlet.
// Each line holds an English word and its Hebrew translation, separated by
// anything ( - – : = | tab , ), possibly numbered, bulleted, bold or in a table.
// A word and its translation on two lines in a row are understood too.
// Lines that are not a word pair (titles, explanations, empty lines) are skipped.

export interface ParsedRow {
  english: string;
  hebrew: string;
  definition?: string; // an English explanation written after the Hebrew: "global - עולמי - relating to the whole world"
}

const HEBREW = /[\u0590-\u05FF]/;
const LATIN = /[A-Za-z]/;
// On a Quizlet set's page the list starts after this heading; everything before it is page chrome.
const HEADER_EN = /^(english|word|words|term|terms|vocabulary)$/i;
const HEADER_HE = /^(עברית|תרגום|תרגומים|פירוש|משמעות|מילה|מילים)$/;
const LIST_START = /(Terms in this set|מונחים ב)[^\n]*\n/i;

/** Removes numbering, bullets, markdown and separators around a piece of text. */
function clean(s: string): string {
  return s
    .replace(/\*\*|__|`/g, '') // markdown bold / code
    .replace(/^[\s|>]*(\(?\d{1,3}[.):]\s*|[-*•●▪◦·–—]\s+)?/, '') // "1." "1)" "- " "• " at the start
    .replace(/^[\s\-–—:=|,;\t*•"“”']+/, '')
    .replace(/[\s\-–—:=|,;\t*•"“”']+$/, '')
    .trim();
}

/** Splits one line where English turns into Hebrew (or the other way). */
function splitLine(line: string): ParsedRow | null {
  const h = line.search(HEBREW);
  const l = line.search(LATIN);
  if (h < 0 || l < 0) return null;
  const [english, rest] = l < h ? [line.slice(0, h), line.slice(h)] : [line.slice(l), line.slice(0, l)];
  let hebrew = rest;
  let definition: string | undefined;
  if (l < h) {
    // English again after the Hebrew = an explanation. A note like "(v)" is not one.
    const d = rest.search(/[A-Za-z]/);
    const tail = d > 0 ? clean(rest.slice(d)) : '';
    if ((tail.match(/[A-Za-z]/g) ?? []).length >= 3) {
      hebrew = rest.slice(0, d);
      definition = tail;
    }
  }
  const row: ParsedRow = { english: clean(english), hebrew: clean(hebrew) };
  if (definition) row.definition = definition;
  if (!LATIN.test(row.english) || !HEBREW.test(row.hebrew)) return null;
  if (HEADER_EN.test(row.english) && HEADER_HE.test(row.hebrew)) return null; // a table's title row
  return row;
}

type Single = { lang: 'en' | 'he'; text: string };

/** A line that is only English or only Hebrew (one half of a two-line pair). */
function single(line: string): Single | null {
  const hasH = HEBREW.test(line);
  const hasL = LATIN.test(line);
  if (hasH === hasL) return null;
  const text = clean(line);
  return text ? { lang: hasL ? 'en' : 'he', text } : null;
}

export function parseWordList(input: string): ParsedRow[] {
  let text = input;
  const start = text.match(LIST_START);
  if (start?.index !== undefined) text = text.slice(start.index + start[0].length);

  let lines = text.split(/\r?\n/);
  // Some exports put every card on one line, separated by ";".
  if (lines.filter((l) => l.trim()).length <= 1 && text.includes(';')) lines = text.split(';');

  const rows: ParsedRow[] = [];
  let pending: Single | null = null; // half a pair, waiting for the next line

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    const row = splitLine(line);
    if (row) {
      rows.push(row);
      pending = null;
      continue;
    }

    const s = single(line);
    if (!s) continue; // no letters at all, e.g. a table's |---|---| line
    if (pending && pending.lang !== s.lang) {
      rows.push(pending.lang === 'en' ? { english: pending.text, hebrew: s.text } : { english: s.text, hebrew: pending.text });
      pending = null;
    } else {
      pending = s;
    }
  }
  return rows;
}
