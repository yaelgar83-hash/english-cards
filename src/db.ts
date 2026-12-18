import { openDB, type IDBPDatabase } from 'idb';
import type { Word } from './types';

// All data lives in the browser (IndexedDB), separately on every device.
let dbPromise: Promise<IDBPDatabase> | null = null;

function db() {
  if (!dbPromise) {
    dbPromise = openDB('english-cards', 1, {
      upgrade(d) {
        d.createObjectStore('words', { keyPath: 'id' });
      },
    });
  }
  return dbPromise;
}

export async function getAllWords(): Promise<Word[]> {
  return (await db()).getAll('words');
}

export async function saveWord(word: Word): Promise<void> {
  await (await db()).put('words', word);
}

export async function saveWords(words: Word[]): Promise<void> {
  const tx = (await db()).transaction('words', 'readwrite');
  await Promise.all([...words.map((w) => tx.store.put(w)), tx.done]);
}

/** Replaces the whole library with these words, in one step. */
export async function replaceAllWords(words: Word[]): Promise<void> {
  const tx = (await db()).transaction('words', 'readwrite');
  await tx.store.clear();
  await Promise.all([...words.map((w) => tx.store.put(w)), tx.done]);
}

export async function deleteWord(id: string): Promise<void> {
  await (await db()).delete('words', id);
}

/** Ask the browser not to clear our data when space runs low. */
export function requestPersistentStorage() {
  navigator.storage?.persist?.().catch(() => {});
}
