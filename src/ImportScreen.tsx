import { useMemo, useState } from 'react';
import { saveWords } from './db';
import { parseQuizlet } from './parse';
import { makeWord, type Word } from './types';

interface Props {
  words: Word[];
  onDone: () => void;
}

export default function ImportScreen({ words, onDone }: Props) {
  const [text, setText] = useState('');
  const [group, setGroup] = useState('');
  const [message, setMessage] = useState('');
  const rows = useMemo(() => parseQuizlet(text), [text]);

  async function doImport() {
    const byEnglish = new Map(words.map((w) => [w.english.toLowerCase(), { ...w }]));
    const changed = new Map<string, Word>();
    let added = 0;
    let updated = 0;

    for (const r of rows) {
      const key = r.english.toLowerCase();
      const existing = byEnglish.get(key);
      if (existing) {
        // Never change the chosen translation of a word she already has: only add the new option.
        if (!existing.translations.includes(r.hebrew)) {
          existing.translations = [...existing.translations, r.hebrew];
          if (!changed.has(existing.id)) updated++;
          changed.set(existing.id, existing);
        }
        if (group.trim() && !existing.group) {
          existing.group = group.trim();
          changed.set(existing.id, existing);
        }
      } else {
        const w = makeWord(r.english, [r.hebrew], group);
        byEnglish.set(key, w);
        changed.set(w.id, w);
        added++;
      }
    }

    await saveWords([...changed.values()]);
    setMessage(`נוספו ${added} מילים חדשות${updated ? `, ו-${updated} מילים קיימות קיבלו תרגום נוסף` : ''}.`);
    setText('');
    setTimeout(onDone, 1800);
  }

  return (
    <div className="import">
      <h2>ייבוא מילים מ-Quizlet</h2>

      <details className="howto" open={!text}>
        <summary>איך מעתיקים את המילים מ-Quizlet?</summary>
        <h3>במחשב</h3>
        <ol>
          <li>פותחים את הקישור של הסט ב-Quizlet.</li>
          <li>לוחצים במקום ריק בדף, ואז <b>Ctrl+A</b> (בחירת הכול) ו-<b>Ctrl+C</b> (העתקה).</li>
          <li>חוזרים לכאן, לוחצים בתיבה למטה ו-<b>Ctrl+V</b> (הדבקה).</li>
        </ol>
        <p className="muted small">
          לא צריך לנקות כלום: האפליקציה מוצאת לבד את רשימת המילים (Terms in this set) ומדלגת על שאר הדף.
        </p>
        <h3>באייפון</h3>
        <ol>
          <li>במחשב: מעתיקים את הדף כמו למעלה, ושולחים לעצמך בוואטסאפ (מדביקים בצ'אט עם עצמך ושולחים).</li>
          <li>באייפון: לחיצה ארוכה על ההודעה בוואטסאפ ← <b>העתק</b>.</li>
          <li>פותחים את English cards ממסך הבית, נכנסים ל"ייבוא", לחיצה ארוכה בתיבה ← <b>הדבק</b>.</li>
        </ol>
        <p className="muted small">
          חשוב לייבא בתוך האפליקציה שבמסך הבית: המילים נשמרות בכל מכשיר בנפרד.
        </p>
      </details>

      <textarea
        className="paste"
        placeholder={'הדביקי כאן את הטקסט, למשל:\napple\tתפוח\nhouse\tבית'}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setMessage('');
        }}
      />

      <label className="field">
        <span>שם הקבוצה (לא חובה, למשל "עמוד 41")</span>
        <input value={group} onChange={(e) => setGroup(e.target.value)} />
      </label>

      {message && <p className="success">{message}</p>}

      {rows.length > 0 && (
        <>
          <div className="preview-head">
            <b>נמצאו {rows.length} מילים</b>
            <button className="btn primary" onClick={doImport}>ייבוא לספרייה</button>
          </div>
          <ul className="preview">
            {rows.slice(0, 100).map((r, i) => (
              <li key={i}>
                <span className="en" dir="ltr" lang="en">{r.english}</span>
                <span className="he">{r.hebrew}</span>
              </li>
            ))}
          </ul>
          {rows.length > 100 && <p className="muted small">ועוד {rows.length - 100}…</p>}
        </>
      )}

      {text.trim() && rows.length === 0 && (
        <p className="error">לא הצלחתי לזהות מילים בטקסט. ודאי שכל מילה נמצאת בשורה נפרדת עם התרגום שלה.</p>
      )}
    </div>
  );
}
