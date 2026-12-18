import { useMemo, useState } from 'react';
import { saveWord } from './db';
import { chosenTranslation, makeWord, type Word } from './types';
import WordEditor from './WordEditor';

interface Props {
  words: Word[];
  onChange: () => void;
  onGoImport: () => void;
}

const ALL = '__all__';

export default function Library({ words, onChange, onGoImport }: Props) {
  const [query, setQuery] = useState('');
  const [starredOnly, setStarredOnly] = useState(false);
  const [group, setGroup] = useState(ALL);
  const [editing, setEditing] = useState<Word | null>(null);

  const groups = useMemo(
    () => [...new Set(words.map((w) => w.group).filter((g): g is string => !!g))].sort(),
    [words],
  );

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return words
      .filter((w) => !starredOnly || w.starred)
      .filter((w) => group === ALL || w.group === group)
      .filter(
        (w) =>
          !q ||
          w.english.toLowerCase().includes(q) ||
          w.translations.some((t) => t.toLowerCase().includes(q)),
      )
      .sort((a, b) => a.english.localeCompare(b.english, 'en', { sensitivity: 'base' }));
  }, [words, query, starredOnly, group]);

  const starredCount = words.filter((w) => w.starred).length;

  async function toggleStar(w: Word) {
    await saveWord({ ...w, starred: !w.starred });
    onChange();
  }

  if (words.length === 0) {
    return (
      <div className="empty">
        <div className="empty-icon">🃏</div>
        <h2>הספרייה עדיין ריקה</h2>
        <p className="muted">אפשר להוסיף מילים אחת־אחת, או לייבא סט שלם מ-Quizlet.</p>
        <div className="row-buttons">
          <button className="btn primary" onClick={onGoImport}>ייבוא מ-Quizlet</button>
          <button className="btn" onClick={() => setEditing(makeWord('', ['']))}>+ מילה חדשה</button>
        </div>
        {editing && (
          <WordEditor
            word={editing}
            isNew
            groups={groups}
            onClose={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              onChange();
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="library">
      <div className="search">
        <span className="search-icon">🔍</span>
        <input
          type="search"
          placeholder="חיפוש באנגלית או בעברית"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="filters">
        <button className={`chip ${!starredOnly ? 'on' : ''}`} onClick={() => setStarredOnly(false)}>
          כל המילים ({words.length})
        </button>
        <button className={`chip ${starredOnly ? 'on' : ''}`} onClick={() => setStarredOnly(true)}>
          ★ מסומנות ({starredCount})
        </button>
        {groups.length > 0 && (
          <select className="chip select" value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value={ALL}>כל הקבוצות</option>
            {groups.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="muted center">לא נמצאו מילים מתאימות.</p>
      ) : (
        <ul className="word-list">
          {shown.map((w) => (
            <li key={w.id} className="word-row" onClick={() => setEditing(w)}>
              <button
                className={`star ${w.starred ? 'on' : ''}`}
                aria-label={w.starred ? 'הסרת כוכבית' : 'סימון בכוכבית'}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleStar(w);
                }}
              >
                {w.starred ? '★' : '☆'}
              </button>
              <div className="word-text">
                <span className="en" dir="ltr" lang="en">{w.english}</span>
                <span className="he">
                  {chosenTranslation(w)}
                  {w.translations.length > 1 && (
                    <span className="badge">+{w.translations.length - 1}</span>
                  )}
                </span>
              </div>
              <Progress w={w} />
            </li>
          ))}
        </ul>
      )}

      <button className="fab" onClick={() => setEditing(makeWord('', ['']))} aria-label="מילה חדשה">+</button>

      {editing && (
        <WordEditor
          word={editing}
          isNew={!words.some((w) => w.id === editing.id)}
          groups={groups}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onChange();
          }}
        />
      )}
    </div>
  );
}

/** Small dot showing how well the word is known (filled in by the practice modes later). */
function Progress({ w }: { w: Word }) {
  const total = w.stats.correct + w.stats.wrong;
  if (total === 0) return <span className="dot new" title="עוד לא תורגלה" />;
  const ratio = w.stats.correct / total;
  const cls = ratio >= 0.8 ? 'good' : ratio >= 0.5 ? 'mid' : 'bad';
  return <span className={`dot ${cls}`} title={`${w.stats.correct} נכון, ${w.stats.wrong} טעויות`} />;
}
