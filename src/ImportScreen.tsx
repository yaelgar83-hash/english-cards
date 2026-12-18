import { useMemo, useRef, useState } from 'react';
import { saveWords } from './db';
import { parseWordList, type ParsedRow } from './parse';
import { countMessage, makeWord, type Word } from './types';

interface Props {
  words: Word[];
  onChange: () => void; // words were saved; reload them
  onDone: () => void; // a pasted list was added; go to the library
}

type Mode = 'paste' | 'manual';

const AI_REQUEST =
  'תכין לי רשימה של המילים באנגלית עם התרגום שלהן לעברית והסבר קצר באנגלית. ' +
  'כל מילה בשורה נפרדת, בצורה הזאת: מילה באנגלית - תרגום בעברית - הסבר קצר באנגלית. ' +
  'לדוגמה: temporary - זמני - not permanent. בלי מספור ובלי שום טקסט נוסף.';

/**
 * Adds rows to the library. A word she already has keeps its chosen translation;
 * a new translation is only added as another option.
 */
function addRows(words: Word[], rows: ParsedRow[], group: string) {
  const byEnglish = new Map(words.map((w) => [w.english.toLowerCase(), { ...w }]));
  const changed = new Map<string, Word>();
  let added = 0;
  let updated = 0;
  for (const r of rows) {
    const existing = byEnglish.get(r.english.toLowerCase());
    if (existing) {
      if (!existing.translations.includes(r.hebrew)) {
        existing.translations = [...existing.translations, r.hebrew];
        if (!changed.has(existing.id)) updated++;
        changed.set(existing.id, existing);
      }
      if (r.definition && !existing.definition) {
        existing.definition = r.definition;
        if (!changed.has(existing.id)) updated++;
        changed.set(existing.id, existing);
      }
      if (group.trim() && !existing.group) {
        existing.group = group.trim();
        changed.set(existing.id, existing);
      }
    } else {
      const w = makeWord(r.english, [r.hebrew], group, r.definition);
      byEnglish.set(r.english.toLowerCase(), w);
      changed.set(w.id, w);
      added++;
    }
  }
  return { toSave: [...changed.values()], added, updated };
}

export default function ImportScreen({ words, onChange, onDone }: Props) {
  const [mode, setMode] = useState<Mode>('paste');
  const [group, setGroup] = useState('');
  const [message, setMessage] = useState('');

  const groups = useMemo(
    () => [...new Set(words.map((w) => w.group).filter((g): g is string => !!g))].sort(),
    [words],
  );

  return (
    <div className="import">
      <h2>הוספת מילים</h2>

      <div className="segmented">
        <button className={mode === 'paste' ? 'on' : ''} onClick={() => { setMode('paste'); setMessage(''); }}>
          📋 הדבקת רשימה
        </button>
        <button className={mode === 'manual' ? 'on' : ''} onClick={() => { setMode('manual'); setMessage(''); }}>
          ✏️ הקלדה ידנית
        </button>
      </div>

      <label className="field">
        <span>לאיזו קבוצה? (לא חובה, למשל "עמוד 41")</span>
        <input list="import-groups" value={group} onChange={(e) => setGroup(e.target.value)} />
        <datalist id="import-groups">
          {groups.map((g) => <option key={g} value={g} />)}
        </datalist>
      </label>

      {mode === 'manual' && message && <p className="success">{message}</p>}

      {mode === 'paste' ? (
        <PasteList words={words} group={group} setMessage={setMessage} onDone={onDone} />
      ) : (
        <ManualEntry words={words} group={group} setMessage={setMessage} onChange={onChange} />
      )}

      {mode === 'paste' && message && <p className="success">{message}</p>}
    </div>
  );
}

interface PartProps {
  words: Word[];
  group: string;
  setMessage: (m: string) => void;
}

function PasteList({ words, group, setMessage, onDone }: PartProps & { onDone: () => void }) {
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);
  const rows = useMemo(() => parseWordList(text), [text]);

  async function doImport() {
    const { toSave, added, updated } = addRows(words, rows, group);
    await saveWords(toSave);
    setMessage(countMessage(added, updated));
    setText('');
    setTimeout(onDone, 1800);
  }

  async function copyRequest() {
    try {
      await navigator.clipboard.writeText(AI_REQUEST);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* clipboard blocked: she can still select the text by hand */
    }
  }

  return (
    <>
      <p className="muted small paste-help">
        מעתיקים את רשימת המילים שהבינה המלאכותית הכינה (כמו שמכינים ל-Quizlet) ומדביקים כאן.
        כל מילה בשורה עם התרגום שלה. לא משנה אם ביניהן יש מקף, נקודתיים או טבלה, ואם יש מספור.
        אם אחרי התרגום כתוב גם הסבר קצר באנגלית, הוא יישמר לתרגיל ההתאמה.
      </p>

      <textarea
        className="paste"
        dir="auto"
        placeholder={'הדביקי כאן את הרשימה, למשל:\naccent - מבטא\naccompany - ללוות'}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setMessage('');
        }}
      />

      {rows.length > 0 && (
        <>
          <div className="preview-head">
            <b>{rows.length === 1 ? 'נמצאה מילה אחת' : `נמצאו ${rows.length} מילים`}</b>
            <button className="btn primary" onClick={doImport}>הוספה לספרייה</button>
          </div>
          <ul className="preview">
            {rows.slice(0, 100).map((r, i) => (
              <li key={i} className={r.definition ? 'with-def' : ''}>
                <span className="en" dir="ltr" lang="en">{r.english}</span>
                <span className="he">{r.hebrew}</span>
                {r.definition && <span className="def" dir="ltr" lang="en">{r.definition}</span>}
              </li>
            ))}
          </ul>
          {rows.length > 100 && <p className="muted small">ועוד {rows.length - 100}…</p>}
          <p className="muted small">בדקי שהמילים והתרגומים נכונים. אחר כך אפשר לתקן כל מילה בספרייה.</p>
        </>
      )}

      {text.trim() && rows.length === 0 && (
        <p className="error">לא מצאתי מילים בטקסט. צריך שבכל שורה תהיה מילה באנגלית והתרגום שלה בעברית.</p>
      )}

      <details className="howto">
        <summary>בקשה מוכנה לבינה המלאכותית</summary>
        <p className="small">אפשר לבקש מהבינה המלאכותית לסדר את הרשימה כך (כולל הסבר באנגלית לתרגיל ההתאמה):</p>
        <blockquote className="ai-request">{AI_REQUEST}</blockquote>
        <button className="btn small" onClick={copyRequest}>{copied ? '✓ הועתק' : 'העתקת הבקשה'}</button>
      </details>
    </>
  );
}

function ManualEntry({ words, group, setMessage, onChange }: PartProps & { onChange: () => void }) {
  const [english, setEnglish] = useState('');
  const [hebrew, setHebrew] = useState('');
  const [definition, setDefinition] = useState('');
  const [recent, setRecent] = useState<ParsedRow[]>([]);
  const [error, setError] = useState('');
  const enRef = useRef<HTMLInputElement>(null);
  const heRef = useRef<HTMLInputElement>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const row: ParsedRow = { english: english.trim(), hebrew: hebrew.trim(), definition: definition.trim() || undefined };
    if (!row.english) return enRef.current?.focus();
    if (!row.hebrew) return heRef.current?.focus();
    setError('');
    const { toSave, added } = addRows(words, [row], group);
    await saveWords(toSave);
    onChange();
    setMessage(
      added
        ? `"${row.english}" נוספה לספרייה.`
        : toSave.length
          ? `"${row.english}" כבר הייתה בספרייה. התרגום נוסף לה כאפשרות נוספת.`
          : `"${row.english}" כבר בספרייה עם התרגום הזה.`,
    );
    setRecent((r) => [row, ...r].slice(0, 20));
    setEnglish('');
    setHebrew('');
    setDefinition('');
    enRef.current?.focus();
  }

  return (
    <form className="manual" onSubmit={add}>
      <label className="field">
        <span>המילה באנגלית</span>
        <input
          ref={enRef}
          dir="ltr"
          lang="en"
          autoFocus
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          value={english}
          onChange={(e) => setEnglish(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              heRef.current?.focus();
            }
          }}
        />
      </label>
      <label className="field">
        <span>התרגום בעברית (כמו שנלמד בבית הספר)</span>
        <input ref={heRef} enterKeyHint="done" value={hebrew} onChange={(e) => setHebrew(e.target.value)} />
      </label>
      <label className="field">
        <span>הסבר קצר באנגלית (לא חובה, לתרגיל ההתאמה)</span>
        <input
          dir="ltr"
          lang="en"
          enterKeyHint="done"
          placeholder="e.g. not permanent"
          value={definition}
          onChange={(e) => setDefinition(e.target.value)}
        />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="btn primary big manual-add" type="submit">+ הוספה</button>

      {recent.length > 0 && (
        <>
          <h3 className="recent-title">נוספו עכשיו</h3>
          <ul className="preview">
            {recent.map((r, i) => (
              <li key={i}>
                <span className="en" dir="ltr" lang="en">{r.english}</span>
                <span className="he">{r.hebrew}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </form>
  );
}
