import { useState } from 'react';
import { deleteWord, saveWord } from './db';
import type { Word } from './types';

interface Props {
  word: Word;
  isNew: boolean;
  groups: string[];
  onClose: () => void;
  onSaved: () => void;
}

export default function WordEditor({ word, isNew, groups, onClose, onSaved }: Props) {
  const [english, setEnglish] = useState(word.english);
  const [translations, setTranslations] = useState<string[]>(
    word.translations.length ? word.translations : [''],
  );
  const [chosen, setChosen] = useState(word.chosen);
  const [group, setGroup] = useState(word.group ?? '');
  const [definition, setDefinition] = useState(word.definition ?? '');
  const [starred, setStarred] = useState(word.starred);
  const [error, setError] = useState('');

  function updateTranslation(i: number, value: string) {
    setTranslations((ts) => ts.map((t, j) => (j === i ? value : t)));
  }

  function addTranslation() {
    setTranslations((ts) => [...ts, '']);
    setChosen(translations.length); // a translation she adds herself becomes the chosen one
  }

  function removeTranslation(i: number) {
    setTranslations((ts) => ts.filter((_, j) => j !== i));
    setChosen((c) => (c === i ? 0 : c > i ? c - 1 : c));
  }

  async function save() {
    const clean = translations.map((t) => t.trim());
    const kept = clean.map((t, i) => ({ t, i })).filter((x) => x.t);
    if (!english.trim()) return setError('צריך לכתוב את המילה באנגלית');
    if (kept.length === 0) return setError('צריך לפחות תרגום אחד');
    const newChosen = Math.max(0, kept.findIndex((x) => x.i === chosen));
    await saveWord({
      ...word,
      english: english.trim(),
      translations: kept.map((x) => x.t),
      chosen: newChosen,
      group: group.trim() || undefined,
      definition: definition.trim() || undefined,
      starred,
    });
    onSaved();
  }

  async function remove() {
    if (!confirm(`למחוק את המילה "${word.english}"? אי אפשר לבטל.`)) return;
    await deleteWord(word.id);
    onSaved();
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{isNew ? 'מילה חדשה' : 'עריכת מילה'}</h2>
          <button className={`star big ${starred ? 'on' : ''}`} onClick={() => setStarred(!starred)}>
            {starred ? '★' : '☆'}
          </button>
        </div>

        <label className="field">
          <span>המילה באנגלית</span>
          <input
            dir="ltr"
            lang="en"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={english}
            onChange={(e) => setEnglish(e.target.value)}
            autoFocus={isNew}
          />
        </label>

        <div className="field">
          <span>תרגומים – סמני את התרגום שנלמד בבית הספר</span>
          <ul className="translations">
            {translations.map((t, i) => (
              <li key={i} className={i === chosen ? 'chosen' : ''}>
                <input
                  type="radio"
                  name="chosen"
                  checked={i === chosen}
                  onChange={() => setChosen(i)}
                  aria-label="התרגום הנבחר"
                />
                <input
                  className="tr-input"
                  value={t}
                  placeholder="תרגום לעברית"
                  onChange={(e) => updateTranslation(i, e.target.value)}
                />
                {translations.length > 1 && (
                  <button className="icon-btn" onClick={() => removeTranslation(i)} aria-label="מחיקת תרגום">✕</button>
                )}
              </li>
            ))}
          </ul>
          <button className="btn small" onClick={addTranslation}>+ תרגום משלי</button>
        </div>

        <label className="field">
          <span>הסבר קצר באנגלית (לתרגיל ההתאמה, לא חובה)</span>
          <input
            dir="ltr"
            lang="en"
            placeholder="e.g. not permanent"
            value={definition}
            onChange={(e) => setDefinition(e.target.value)}
          />
        </label>

        <label className="field">
          <span>קבוצה (לא חובה, למשל "עמוד 41")</span>
          <input list="groups" value={group} onChange={(e) => setGroup(e.target.value)} />
          <datalist id="groups">
            {groups.map((g) => <option key={g} value={g} />)}
          </datalist>
        </label>

        {error && <p className="error">{error}</p>}

        <div className="sheet-actions">
          <button className="btn primary" onClick={save}>שמירה</button>
          <button className="btn" onClick={onClose}>ביטול</button>
          {!isNew && <button className="btn danger" onClick={remove}>מחיקה</button>}
        </div>
      </div>
    </div>
  );
}
