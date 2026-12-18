import { useRef, useState } from 'react';
import { replaceAllWords, saveWords } from './db';
import { backupFileName, makeBackup, mergeBackup, readBackup } from './backupFile';
import { countMessage, type Word } from './types';

interface Props {
  words: Word[];
  onChange: () => void;
}

const LAST_KEY = 'ec.lastBackup';
const isPhone = () => window.matchMedia('(pointer: coarse)').matches;

export default function Backup({ words, onChange }: Props) {
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [pending, setPending] = useState<Word[] | null>(null); // words read from a file, waiting for a choice
  const [last, setLast] = useState(() => localStorage.getItem(LAST_KEY));
  const fileInput = useRef<HTMLInputElement>(null);

  function remember() {
    const now = new Date().toISOString();
    localStorage.setItem(LAST_KEY, now);
    setLast(now);
  }

  async function save() {
    setMessage(null);
    const name = backupFileName();
    const file = new File([makeBackup(words)], name, { type: 'application/json' });

    // On the phone: the share sheet ("Save to Files", WhatsApp, mail...).
    if (isPhone() && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'גיבוי English cards' });
        remember();
        setMessage({ text: 'הגיבוי נשמר.', ok: true });
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setMessage({ text: 'לא הצלחתי לשתף את הקובץ.', ok: false });
      }
      return;
    }

    // On the computer: a normal download.
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    remember();
    setMessage({ text: `הקובץ ${name} ירד לתיקיית ההורדות.`, ok: true });
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    setMessage(null);
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const backup = readBackup(await f.text());
      if (backup.length === 0) throw new Error('אין מילים בקובץ הזה.');
      if (words.length === 0) await restore(backup, 'replace');
      else setPending(backup);
    } catch (err) {
      setMessage({ text: (err as Error).message, ok: false });
    }
  }

  async function restore(backup: Word[], how: 'merge' | 'replace') {
    setPending(null);
    if (how === 'replace') {
      await replaceAllWords(backup);
      setMessage({ text: `שוחזרו ${backup.length} מילים מהגיבוי.`, ok: true });
    } else {
      const { toSave, added, updated } = mergeBackup(words, backup);
      await saveWords(toSave);
      setMessage({
        text: countMessage(added, updated),
        ok: true,
      });
    }
    onChange();
  }

  return (
    <div className="backup">
      <h2>גיבוי ושחזור</h2>
      <p className="muted">
        המילים שמורות רק במכשיר הזה. כדאי לשמור גיבוי מדי פעם, כדי שלא יאבדו אם מחליפים טלפון או מוחקים את האפליקציה.
        אפשר גם להעביר מילים כך בין הטלפון למחשב.
      </p>

      <section className="setup-block">
        <h3>שמירת גיבוי</h3>
        <p>
          {words.length} מילים בספרייה.{' '}
          <span className="muted">
            {last ? `גיבוי אחרון: ${new Date(last).toLocaleDateString('he-IL')}` : 'עוד לא נשמר גיבוי במכשיר הזה.'}
          </span>
        </p>
        <button className="btn primary" disabled={words.length === 0} onClick={save}>💾 שמירת גיבוי לקובץ</button>
        <p className="muted small">
          באייפון ייפתח חלון שיתוף: בוחרים <b>"שמירה בקבצים"</b> (Save to Files), או שולחים לעצמך בוואטסאפ או במייל.
        </p>
      </section>

      <section className="setup-block">
        <h3>שחזור מגיבוי</h3>
        <button className="btn" onClick={() => fileInput.current?.click()}>📂 בחירת קובץ גיבוי</button>
        <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={onFile} />
        <p className="muted small">בוחרים את הקובץ ששמרת קודם (שמו מתחיל ב-english-cards-backup).</p>
      </section>

      {message && <p className={message.ok ? 'success' : 'error'}>{message.text}</p>}

      {pending && (
        <div className="overlay" onClick={() => setPending(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2>נמצאו {pending.length} מילים בגיבוי</h2>
            <p>בספרייה כבר יש {words.length} מילים. מה לעשות?</p>
            <div className="restore-choices">
              <button className="btn primary" onClick={() => restore(pending, 'merge')}>
                להוסיף לספרייה
                <span className="choice-note">מילים קיימות נשארות, ומילים חדשות מתווספות</span>
              </button>
              <button
                className="btn danger"
                onClick={() => {
                  if (confirm(`כל ${words.length} המילים שבספרייה יימחקו ויוחלפו במילים מהגיבוי. להמשיך?`)) {
                    restore(pending, 'replace');
                  }
                }}
              >
                להחליף את כל הספרייה
                <span className="choice-note">הספרייה תהיה בדיוק כמו בגיבוי</span>
              </button>
              <button className="btn" onClick={() => setPending(null)}>ביטול</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
