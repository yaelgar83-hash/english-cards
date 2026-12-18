// Answer checking for spelling practice.

const NOTES = /\([^)]*\)/g; // Quizlet notes such as "(v)" or "(n)"

function normalize(s: string): string {
  return s.toLowerCase().replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ').trim();
}

/** The word without notes: "chat (v)" → "chat". */
export function bareWord(english: string): string {
  return english.replace(NOTES, '').replace(/\s+/g, ' ').trim() || english.trim();
}

/** The notes alone: "chat (v)" → "(v)". */
export function wordNotes(english: string): string {
  return (english.match(NOTES) ?? []).join(' ');
}

/** Upper and lower case don't matter; the notes may be typed or left out. */
export function isCorrectSpelling(input: string, english: string): boolean {
  const typed = normalize(input);
  if (!typed) return false;
  return typed === normalize(english) || typed === normalize(bareWord(english));
}

export interface HintChar {
  char: string; // the letter when revealed, '' when hidden
  kind: 'letter' | 'space' | 'mark';
}

/** One box per letter, the first `revealed` letters shown. Spaces, hyphens and apostrophes always shown. */
export function hintChars(english: string, revealed: number): HintChar[] {
  let letters = 0;
  return [...bareWord(english)].map((ch) => {
    if (ch === ' ') return { char: ' ', kind: 'space' };
    if (!/[a-z]/i.test(ch)) return { char: ch, kind: 'mark' };
    letters++;
    return { char: letters <= revealed ? ch : '', kind: 'letter' };
  });
}
