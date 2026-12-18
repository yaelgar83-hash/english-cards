// Builds quiz questions. The English word is shown; the answer is always
// the translation she chose (the one learned at school).
import { shuffled } from './RoundSummary';
import { chosenTranslation, type Word } from './types';

export type QuizKind = 'mc' | 'tf' | 'mixed';

export type Question =
  | { kind: 'mc'; word: Word; options: string[]; answer: string }
  | { kind: 'tf'; word: Word; shown: string; isTrue: boolean };

/** Other translations from the library, words of the same group first. */
function wrongAnswers(word: Word, library: Word[], count: number): string[] {
  const correct = chosenTranslation(word);
  const seen = new Set([correct]);
  const others = shuffled(library.filter((w) => w.id !== word.id));
  others.sort((a, b) => Number(b.group === word.group) - Number(a.group === word.group));
  const result: string[] = [];
  for (const w of others) {
    const t = chosenTranslation(w);
    if (!t || seen.has(t)) continue;
    seen.add(t);
    result.push(t);
    if (result.length === count) break;
  }
  return result;
}

/** How many different translations the library has; multiple choice needs 4, true/false 2. */
export function distinctTranslations(library: Word[]): number {
  return new Set(library.map(chosenTranslation).filter(Boolean)).size;
}

export function buildQuestions(words: Word[], library: Word[], kind: QuizKind, count: number): Question[] {
  const canMc = distinctTranslations(library) >= 4;
  return shuffled(words)
    .slice(0, count)
    .map((word): Question => {
      const k = kind === 'mixed' ? (canMc && Math.random() < 0.5 ? 'mc' : 'tf') : kind;
      const answer = chosenTranslation(word);
      if (k === 'mc' && canMc) {
        return { kind: 'mc', word, answer, options: shuffled([answer, ...wrongAnswers(word, library, 3)]) };
      }
      const isTrue = Math.random() < 0.5;
      const shown = isTrue ? answer : (wrongAnswers(word, library, 1)[0] ?? answer);
      return { kind: 'tf', word, shown, isTrue: shown === answer };
    });
}
