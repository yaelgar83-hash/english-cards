import { useMemo, useState } from 'react';
import type { Word } from './types';
import Flashcards from './Flashcards';
import Spelling from './Spelling';
import Quiz from './Quiz';
import Game, { canPlayGame } from './Game';
import Match from './Match';

export type Direction = 'en-he' | 'he-en';
type Mode = 'cards' | 'spelling' | 'quiz' | 'game' | 'match';

interface Selection {
  groups: string[]; // empty = every group
  starredOnly: boolean;
  hardOnly: boolean;
  direction: Direction;
  shuffle: boolean;
}

const NO_GROUP = '__none__';
const STORE_KEY = 'ec.selection';

function loadSelection(): Selection {
  const base: Selection = { groups: [], starredOnly: false, hardOnly: false, direction: 'en-he', shuffle: true };
  try {
    return { ...base, ...JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') };
  } catch {
    return base;
  }
}

/** A word she has got wrong and does not know well yet. */
export function isHard(w: Word): boolean {
  const total = w.stats.correct + w.stats.wrong;
  return w.stats.wrong > 0 && w.stats.correct / total < 0.8;
}

interface Props {
  words: Word[];
  onChange: () => void;
  onGoLibrary: () => void;
}

export default function Study({ words, onChange, onGoLibrary }: Props) {
  const [sel, setSel] = useState<Selection>(loadSelection);
  const [session, setSession] = useState<{ mode: Mode; words: Word[] } | null>(null);

  const groups = useMemo(() => {
    const named = [...new Set(words.map((w) => w.group).filter((g): g is string => !!g))].sort();
    return words.some((w) => !w.group) && named.length ? [...named, NO_GROUP] : named;
  }, [words]);

  // Forget groups that no longer exist.
  const activeGroups = sel.groups.filter((g) => groups.includes(g));

  const chosen = useMemo(
    () =>
      words
        .filter((w) => activeGroups.length === 0 || activeGroups.includes(w.group ?? NO_GROUP))
        .filter((w) => !sel.starredOnly || w.starred)
        .filter((w) => !sel.hardOnly || isHard(w)),
    [words, activeGroups, sel.starredOnly, sel.hardOnly],
  );

  function update(patch: Partial<Selection>) {
    const next = { ...sel, ...patch };
    setSel(next);
    localStorage.setItem(STORE_KEY, JSON.stringify(next));
  }

  function toggleGroup(g: string) {
    update({ groups: activeGroups.includes(g) ? activeGroups.filter((x) => x !== g) : [...activeGroups, g] });
  }

  if (session) {
    const exit = () => {
      setSession(null);
      onChange();
    };
    if (session.mode === 'match') return <Match words={session.words} library={words} onExit={exit} />;
    if (session.mode === 'game') return <Game words={session.words} library={words} onExit={exit} />;
    if (session.mode === 'quiz') {
      return (
        <Quiz
          words={session.words}
          library={words}
          onExit={exit}
          onPractice={(ws) => setSession({ mode: 'cards', words: ws })}
        />
      );
    }
    return session.mode === 'cards' ? (
      <Flashcards words={session.words} direction={sel.direction} shuffle={sel.shuffle} onExit={exit} />
    ) : (
      <Spelling words={session.words} shuffle={sel.shuffle} onExit={exit} />
    );
  }

  if (words.length === 0) {
    return (
      <div className="empty">
        <div className="empty-icon">🃏</div>
        <h2>עוד אין מילים ללמוד</h2>
        <p className="muted">קודם מוסיפים מילים לספרייה.</p>
        <button className="btn primary" onClick={onGoLibrary}>לספריית המילים</button>
      </div>
    );
  }

  return (
    <div className="study-setup">
      <h2>על אילו מילים נתאמן?</h2>

      {groups.length > 0 && (
        <section className="setup-block">
          <h3>קבוצות</h3>
          <div className="filters">
            <button className={`chip ${activeGroups.length === 0 ? 'on' : ''}`} onClick={() => update({ groups: [] })}>
              כל הקבוצות
            </button>
            {groups.map((g) => (
              <button key={g} className={`chip ${activeGroups.includes(g) ? 'on' : ''}`} onClick={() => toggleGroup(g)}>
                {g === NO_GROUP ? 'בלי קבוצה' : g}
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="setup-block">
        <h3>סינון</h3>
        <label className="switch-row">
          <input type="checkbox" checked={sel.starredOnly} onChange={(e) => update({ starredOnly: e.target.checked })} />
          <span>★ רק מילים שסימנתי בכוכבית</span>
        </label>
        <label className="switch-row">
          <input type="checkbox" checked={sel.hardOnly} onChange={(e) => update({ hardOnly: e.target.checked })} />
          <span>רק מילים שעוד קשות לי (טעיתי בהן)</span>
        </label>
      </section>

      <section className="setup-block">
        <h3>בכרטיסיות: מה יופיע קודם על הקלף?</h3>
        <div className="segmented">
          <button className={sel.direction === 'en-he' ? 'on' : ''} onClick={() => update({ direction: 'en-he' })}>
            אנגלית ← לתרגם לעברית
          </button>
          <button className={sel.direction === 'he-en' ? 'on' : ''} onClick={() => update({ direction: 'he-en' })}>
            עברית ← לתרגם לאנגלית
          </button>
        </div>
        <label className="switch-row">
          <input type="checkbox" checked={sel.shuffle} onChange={(e) => update({ shuffle: e.target.checked })} />
          <span>לערבב את סדר המילים</span>
        </label>
      </section>

      <div className="start-bar">
        <span className="start-count">{chosen.length === 0 ? 'אין מילים שמתאימות לבחירה' : `נבחרו ${chosen.length} מילים`}</span>
        <div className="mode-buttons">
          <button className="btn primary big" disabled={chosen.length === 0} onClick={() => setSession({ mode: 'cards', words: chosen })}>
            🃏 כרטיסיות
          </button>
          <button className="btn primary big" disabled={chosen.length === 0} onClick={() => setSession({ mode: 'spelling', words: chosen })}>
            ✍️ איות
          </button>
          <button className="btn primary big" disabled={chosen.length === 0} onClick={() => setSession({ mode: 'quiz', words: chosen })}>
            📝 בוחן
          </button>
          <button
            className="btn primary big"
            disabled={chosen.length === 0 || !canPlayGame(words)}
            onClick={() => setSession({ mode: 'game', words: chosen })}
          >
            🎯 משחק
          </button>
          <button
            className="btn primary big mode-wide"
            disabled={chosen.length === 0}
            onClick={() => setSession({ mode: 'match', words: chosen })}
          >
            🧩 התאמה (כמו במבחן)
          </button>
        </div>
      </div>
    </div>
  );
}
