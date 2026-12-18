export interface WordStats {
  correct: number;
  wrong: number;
  lastPracticed?: number;
}

export interface Word {
  id: string;
  /** The English word: the base of every card. */
  english: string;
  /** All known Hebrew translations of the word. */
  translations: string[];
  /** Index in `translations` of the one learned at school; the only one counted as correct. */
  chosen: number;
  starred: boolean;
  /** Optional group name, e.g. "עמוד 41"; used later to pick words for a session. */
  group?: string;
  /** A short explanation in English, e.g. "not permanent"; used by the matching exercise. */
  definition?: string;
  createdAt: number;
  stats: WordStats;
}

export function chosenTranslation(w: Word): string {
  return w.translations[w.chosen] ?? w.translations[0] ?? '';
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

export function makeWord(english: string, translations: string[], group?: string, definition?: string): Word {
  return {
    id: newId(),
    english: english.trim(),
    translations: translations.map((t) => t.trim()).filter(Boolean),
    chosen: 0,
    starred: false,
    group: group?.trim() || undefined,
    definition: definition?.trim() || undefined,
    createdAt: Date.now(),
    stats: { correct: 0, wrong: 0 },
  };
}

/** "Added 3 new words, and 1 existing word was updated", in correct Hebrew for 1 or many. */
export function countMessage(added: number, updated: number): string {
  const a = added === 1 ? 'נוספה מילה חדשה אחת' : `נוספו ${added} מילים חדשות`;
  const u = !updated ? '' : updated === 1 ? ', ומילה קיימת אחת עודכנה' : `, ו-${updated} מילים קיימות עודכנו`;
  return a + u + '.';
}
