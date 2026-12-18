// Backup file: every word with its translations, chosen translation, star, group and progress.
import { newId, type Word } from './types';

const APP = 'english-cards';

export interface BackupFile {
  app: typeof APP;
  version: 1;
  exportedAt: string;
  words: Word[];
}

export function backupFileName(date = new Date()): string {
  return `english-cards-backup-${date.toISOString().slice(0, 10)}.json`;
}

export function makeBackup(words: Word[]): string {
  const file: BackupFile = { app: APP, version: 1, exportedAt: new Date().toISOString(), words };
  return JSON.stringify(file, null, 1);
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);

/** Reads a backup file; throws a Hebrew message when the file is not one. */
export function readBackup(text: string): Word[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('הקובץ הזה הוא לא קובץ גיבוי של English cards.');
  }
  const file = data as Partial<BackupFile>;
  if (!file || file.app !== APP || !Array.isArray(file.words)) {
    throw new Error('הקובץ הזה הוא לא קובץ גיבוי של English cards.');
  }
  const words: Word[] = [];
  for (const raw of file.words as Partial<Word>[]) {
    const english = typeof raw?.english === 'string' ? raw.english.trim() : '';
    const translations = Array.isArray(raw?.translations)
      ? raw.translations.filter((t): t is string => typeof t === 'string' && !!t.trim()).map((t) => t.trim())
      : [];
    if (!english || translations.length === 0) continue;
    const chosen = num(raw.chosen);
    words.push({
      id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
      english,
      translations,
      chosen: chosen < translations.length ? chosen : 0,
      starred: raw.starred === true,
      group: typeof raw.group === 'string' && raw.group.trim() ? raw.group.trim() : undefined,
      definition: typeof raw.definition === 'string' && raw.definition.trim() ? raw.definition.trim() : undefined,
      createdAt: num(raw.createdAt) || Date.now(),
      stats: {
        correct: num(raw.stats?.correct),
        wrong: num(raw.stats?.wrong),
        lastPracticed: num(raw.stats?.lastPracticed) || undefined,
      },
    });
  }
  return words;
}

/**
 * Adds backup words to the current library. A word she already has keeps its
 * chosen translation; it only gains translations, a star or progress it lacked.
 * Returns the words to save and how many were new.
 */
export function mergeBackup(current: Word[], backup: Word[]): { toSave: Word[]; added: number; updated: number } {
  const byEnglish = new Map(current.map((w) => [w.english.toLowerCase(), w]));
  const ids = new Set(current.map((w) => w.id));
  const toSave: Word[] = [];
  let added = 0;
  let updated = 0;

  for (const b of backup) {
    const e = byEnglish.get(b.english.toLowerCase());
    if (!e) {
      const w = ids.has(b.id) ? { ...b, id: newId() } : b;
      ids.add(w.id);
      byEnglish.set(w.english.toLowerCase(), w);
      toSave.push(w);
      added++;
      continue;
    }
    const translations = [...e.translations, ...b.translations.filter((t) => !e.translations.includes(t))];
    const moreProgress = b.stats.correct + b.stats.wrong > e.stats.correct + e.stats.wrong;
    const merged: Word = {
      ...e,
      translations,
      starred: e.starred || b.starred,
      group: e.group ?? b.group,
      definition: e.definition ?? b.definition,
      stats: moreProgress ? b.stats : e.stats,
    };
    if (JSON.stringify(merged) !== JSON.stringify(e)) {
      byEnglish.set(e.english.toLowerCase(), merged);
      toSave.push(merged);
      updated++;
    }
  }
  return { toSave, added, updated };
}
