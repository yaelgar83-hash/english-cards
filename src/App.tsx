import { useCallback, useEffect, useState } from 'react';
import { getAllWords } from './db';
import type { Word } from './types';
import Library from './Library';
import ImportScreen from './ImportScreen';

type Screen = 'library' | 'import';

export default function App() {
  const [screen, setScreen] = useState<Screen>('library');
  const [words, setWords] = useState<Word[] | null>(null);

  const reload = useCallback(async () => {
    setWords(await getAllWords());
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return (
    <div className="app">
      <header className="topbar">
        <h1 lang="en" dir="ltr">English cards</h1>
      </header>

      <main className="content">
        {words === null ? (
          <p className="muted center">טוען…</p>
        ) : screen === 'library' ? (
          <Library words={words} onChange={reload} onGoImport={() => setScreen('import')} />
        ) : (
          <ImportScreen
            words={words}
            onDone={async () => {
              await reload();
              setScreen('library');
            }}
          />
        )}
      </main>

      <nav className="tabbar">
        <button className={screen === 'library' ? 'active' : ''} onClick={() => setScreen('library')}>
          <span className="tab-icon">📚</span>
          ספריית מילים
        </button>
        <button className={screen === 'import' ? 'active' : ''} onClick={() => setScreen('import')}>
          <span className="tab-icon">📥</span>
          ייבוא מ-Quizlet
        </button>
      </nav>
    </div>
  );
}
