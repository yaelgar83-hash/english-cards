import { useCallback, useEffect, useRef, useState } from 'react';
import { saveWord } from './db';
import { canSpeak, speak } from './speech';
import { buildQuestions, distinctTranslations, type Question, type QuizKind } from './quizQuestions';
import { withAnswer } from './RoundSummary';
import { chosenTranslation, type Word } from './types';

interface Props {
  words: Word[]; // the words picked for this session
  library: Word[]; // every word, for the wrong answers
  onExit: () => void;
}

type Count = 5 | 10 | 20 | 'all';
interface Settings {
  kind: QuizKind;
  count: Count;
}
interface Result {
  question: Question;
  correct: boolean;
}

const STORE_KEY = 'ec.quiz';

function loadSettings(): Settings {
  const base: Settings = { kind: 'mc', count: 10 };
  try {
    return { ...base, ...JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') };
  } catch {
    return base;
  }
}

export default function Quiz({ words, library, onExit }: Props) {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | boolean | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  // Latest copy of each word, so stats from earlier questions are never overwritten.
  const live = useRef(new Map(library.map((w) => [w.id, w])));

  const variety = distinctTranslations(library);
  const canMc = variety >= 4;
  const canTf = variety >= 2;
  const kind: QuizKind = !canMc && settings.kind !== 'tf' ? 'tf' : settings.kind;

  function update(patch: Partial<Settings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    localStorage.setItem(STORE_KEY, JSON.stringify(next));
  }

  function start(fromWords: Word[], count: number) {
    setQuestions(buildQuestions(fromWords, library, kind, count));
    setIndex(0);
    setPicked(null);
    setResults([]);
  }

  const q = questions && index < questions.length ? questions[index] : null;

  const next = useCallback(() => {
    setPicked(null);
    setIndex((i) => i + 1);
  }, []);

  function choose(value: string | boolean) {
    if (!q || picked !== null) return;
    const correct = q.kind === 'mc' ? value === q.answer : value === q.isTrue;
    setPicked(value);
    setResults((r) => [...r, { question: q, correct }]);
    const updated = withAnswer(live.current.get(q.word.id) ?? q.word, correct);
    live.current.set(updated.id, updated);
    saveWord(updated);
  }

  const lastCorrect = picked !== null && results[results.length - 1]?.correct;

  // A right answer moves on by itself; after a wrong one she reads the correction first.
  useEffect(() => {
    if (!lastCorrect) return;
    const t = setTimeout(next, 1000);
    return () => clearTimeout(t);
  }, [lastCorrect, next]);

  // Keyboard on the computer: 1-4 picks an answer, Enter moves on.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!q) return;
      if (e.key === 'Enter' && picked !== null) return next();
      const n = Number(e.key);
      if (q.kind === 'mc' && n >= 1 && n <= q.options.length) choose(q.options[n - 1]);
      if (q.kind === 'tf' && (n === 1 || n === 2)) choose(n === 1);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ---- Settings ----
  if (!questions) {
    const counts: Count[] = [5, 10, 20, 'all'];
    const total = settings.count === 'all' ? words.length : Math.min(settings.count, words.length);
    return (
      <div className="study-setup">
        <div className="fc-top">
          <h2>בוחן</h2>
          <button className="btn small" onClick={onExit}>חזרה</button>
        </div>

        <section className="setup-block">
          <h3>סוג הבוחן</h3>
          <div className="segmented">
            <button className={kind === 'mc' ? 'on' : ''} disabled={!canMc} onClick={() => update({ kind: 'mc' })}>
              אמריקאי (4 תשובות)
            </button>
            <button className={kind === 'tf' ? 'on' : ''} onClick={() => update({ kind: 'tf' })}>
              נכון / לא נכון
            </button>
            <button className={kind === 'mixed' ? 'on' : ''} disabled={!canMc} onClick={() => update({ kind: 'mixed' })}>
              משולב
            </button>
          </div>
          {!canMc && <p className="muted small">לבוחן אמריקאי צריך לפחות 4 מילים עם תרגומים שונים בספרייה.</p>}
        </section>

        <section className="setup-block">
          <h3>מספר שאלות</h3>
          <div className="filters">
            {counts.map((c) => (
              <button key={c} className={`chip ${settings.count === c ? 'on' : ''}`} onClick={() => update({ count: c })}>
                {c === 'all' ? `כל המילים (${words.length})` : c}
              </button>
            ))}
          </div>
        </section>

        <div className="start-bar">
          <span className="start-count">
            {!canTf ? 'צריך לפחות 2 מילים עם תרגומים שונים בספרייה' : `${total} שאלות · מוצגת מילה באנגלית, בוחרים את התרגום`}
          </span>
          <button className="btn primary big" disabled={!canTf} onClick={() => start(words, total)}>
            📝 התחלת הבוחן
          </button>
        </div>
      </div>
    );
  }

  // ---- Summary ----
  if (!q) {
    const right = results.filter((r) => r.correct).length;
    const mistakes = results.filter((r) => !r.correct).map((r) => r.question.word);
    const percent = Math.round((right / results.length) * 100);
    return (
      <div className="round-summary">
        <div className="big-emoji">{percent === 100 ? '🏆' : percent >= 80 ? '🎉' : percent >= 55 ? '👍' : '💪'}</div>
        <div className="quiz-grade">{percent}</div>
        <p className="muted">{right} תשובות נכונות מתוך {results.length}</p>
        {mistakes.length > 0 && (
          <>
            <h3>כדאי לחזור על:</h3>
            <ul className="wrong-list">
              {mistakes.map((w) => (
                <li key={w.id}>
                  <span className="en" dir="ltr" lang="en">{w.english}</span>
                  <span className="he">{chosenTranslation(w)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="row-buttons">
          {mistakes.length > 0 && (
            <button className="btn primary" onClick={() => start(mistakes, mistakes.length)}>
              בוחן על הטעויות ({mistakes.length})
            </button>
          )}
          <button className="btn" onClick={() => setQuestions(null)}>בוחן חדש</button>
          <button className="btn" onClick={onExit}>סיום</button>
        </div>
      </div>
    );
  }

  // ---- A question ----
  const correctText = q.kind === 'mc' ? q.answer : chosenTranslation(q.word);
  return (
    <div className="quiz">
      <div className="fc-top">
        <button className="btn small" onClick={onExit}>✕ יציאה</button>
        <span className="fc-count">
          <span className="quiz-score">✓ {results.filter((r) => r.correct).length}</span>
          <span dir="ltr">{index + 1} / {questions.length}</span>
        </span>
      </div>
      <div className="fc-progress"><div style={{ width: `${(index / questions.length) * 100}%` }} /></div>

      <div className="quiz-card">
        <span className="fc-lang">{q.kind === 'mc' ? 'מה התרגום?' : 'האם התרגום נכון?'}</span>
        <div className="quiz-word" dir="ltr" lang="en">{q.word.english}</div>
        {canSpeak() && (
          <button className="speak inline" onClick={() => speak(q.word.english, 'en')} aria-label="הקראה">🔊</button>
        )}
        {q.kind === 'tf' && <div className="quiz-shown">= {q.shown}</div>}
      </div>

      {q.kind === 'mc' ? (
        <div className="quiz-options">
          {q.options.map((opt, i) => {
            const state = picked === null ? '' : opt === q.answer ? 'right' : opt === picked ? 'wrong' : 'dim';
            return (
              <button key={opt} className={`quiz-option ${state}`} onClick={() => choose(opt)}>
                <span className="opt-num">{i + 1}</span>
                {opt}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="quiz-tf">
          {[true, false].map((v) => {
            const state = picked === null ? '' : v === q.isTrue ? 'right' : v === picked ? 'wrong' : 'dim';
            return (
              <button key={String(v)} className={`quiz-option ${state}`} onClick={() => choose(v)}>
                {v ? '✓ נכון' : '✗ לא נכון'}
              </button>
            );
          })}
        </div>
      )}

      {picked !== null && (
        lastCorrect ? (
          <div className="sp-feedback good big">✓ נכון!</div>
        ) : (
          <div className="quiz-correction">
            <div className="sp-feedback bad">לא נכון.</div>
            <div>
              <span dir="ltr" lang="en"><b>{q.word.english}</b></span> = <b>{correctText}</b>
            </div>
            <button className="btn primary big" onClick={next}>הבאה ←</button>
          </div>
        )
      )}
    </div>
  );
}
