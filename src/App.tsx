import { useCallback, useEffect, useState } from 'react';
import { getAllWords } from './db';
import type { Word } from './types';
import Library from './Library';
import ImportScreen from './ImportScreen';
import Study from './Study';
import Backup from './Backup';

type Screen = 'library' | 'study' | 'import' | 'backup';

const TABS: { id: Screen; icon: string; label: string }[] = [
  { id: 'library', icon: '📚', label: 'ספריית מילים' },
  { id: 'study', icon: '🃏', label: 'לימוד' },
  { id: 'import', icon: '➕', label: 'הוספה' },
  { id: 'backup', icon: '💾', label: 'גיבוי' },
];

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
        ) : screen === 'study' ? (
          <Study words={words} onChange={reload} onGoLibrary={() => setScreen('library')} />
        ) : screen === 'backup' ? (
          <Backup words={words} onChange={reload} />
        ) : (
          <ImportScreen
            words={words}
            onChange={reload}
            onDone={async () => {
              await reload();
              setScreen('library');
            }}
          />
        )}
      </main>

      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.id} className={screen === t.id ? 'active' : ''} onClick={() => setScreen(t.id)}>
            <span className="tab-icon">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
