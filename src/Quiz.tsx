import { useCallback, useEffect, useRef, useState } from 'react';
import { saveWord, saveWords } from './db';
import { canSpeak, speak } from './speech';
import { buildQuestions, distinctTranslations, type Question, type QuizKind } from './quizQuestions';
import { withAnswer } from './RoundSummary';
import { chosenTranslation, type Word } from './types';

interface Props {
  words: Word[]; // the words picked for this session
  library: Word[]; // every word, for the wrong answers
  onExit: () => void;
  onPractice: (words: Word[]) => void; // practice these words in flashcards
}

type Count = 5 | 10 | 20 | 'all';
interface Settings {
  kind: QuizKind;
  count: Count;
}
interface Result {
  question: Question;
  correct: boolean;
  picked: string | boolean; // what she answered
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

export default function Quiz({ words, library, onExit, onPractice }: Props) {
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
    setResults((r) => [...r, { question: q, correct, picked: value }]);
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
    return (
      <QuizReview
        results={results}
        live={live.current}
        onRetry={(ws) => start(ws, ws.length)}
        onPractice={onPractice}
        onNew={() => setQuestions(null)}
        onExit={onExit}
      />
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

interface ReviewProps {
  results: Result[];
  live: Map<string, Word>;
  onRetry: (words: Word[]) => void;
  onPractice: (words: Word[]) => void;
  onNew: () => void;
  onExit: () => void;
}

/** End of a quiz: the score, then a summary of what to go over again. */
function QuizReview({ results, live, onRetry, onPractice, onNew, onExit }: ReviewProps) {
  const right = results.filter((r) => r.correct).length;
  const mistakes = results.filter((r) => !r.correct);
  const mistakeWords = mistakes.map((r) => live.get(r.question.word.id) ?? r.question.word);
  const percent = Math.round((right / results.length) * 100);
  const [starred, setStarred] = useState(false);

  async function starAll() {
    const updated = mistakeWords.map((w) => ({ ...w, starred: true }));
    updated.forEach((w) => live.set(w.id, w));
    await saveWords(updated);
    setStarred(true);
  }

  /** What she answered, in words. */
  function yourAnswer(r: Result): string {
    const q = r.question;
    if (q.kind === 'mc') return String(r.picked);
    return `${q.shown} – ${r.picked ? 'סימנת "נכון"' : 'סימנת "לא נכון"'}`;
  }

  return (
    <div className="round-summary quiz-review">
      <div className="big-emoji">{percent === 100 ? '🏆' : percent >= 80 ? '🎉' : percent >= 55 ? '👍' : '💪'}</div>
      <div className="quiz-grade">{percent}</div>
      <p className="muted">{right} תשובות נכונות מתוך {results.length}</p>

      <section className="review-box">
        <h3>📋 סיכום: מה צריך לחזור עליו</h3>
        {mistakes.length === 0 ? (
          <p>אין טעויות, אין על מה לחזור. כל הכבוד! 🌟</p>
        ) : (
          <>
            <p className="muted small">
              {mistakes.length === 1 ? 'מילה אחת' : `${mistakes.length} מילים`} שכדאי לחזור עליהן:
            </p>
            <ul className="review-list">
              {mistakes.map((r) => {
                const w = r.question.word;
                return (
                  <li key={w.id}>
                    <div className="review-word">
                      <span className="en" dir="ltr" lang="en">{w.english}</span>
                      {canSpeak() && (
                        <button className="icon-btn" onClick={() => speak(w.english, 'en')} aria-label="הקראה">🔊</button>
                      )}
                    </div>
                    <div className="review-right">✓ התרגום הנכון: <b>{chosenTranslation(w)}</b></div>
                    <div className="review-yours">✗ ענית: {yourAnswer(r)}</div>
                  </li>
                );
              })}
            </ul>

            <div className="review-actions">
              <button className="btn primary" onClick={() => onPractice(mistakeWords)}>🃏 לתרגל אותן בכרטיסיות</button>
              <button className="btn primary" onClick={() => onRetry(mistakeWords)}>📝 בוחן רק עליהן</button>
              <button className="btn" disabled={starred} onClick={starAll}>
                {starred ? '✓ סומנו בכוכבית' : mistakes.length === 1 ? '★ לסמן אותה בכוכבית' : '★ לסמן אותן בכוכבית'}
              </button>
            </div>
            <p className="muted small">
              מילים שסומנו בכוכבית אפשר לתרגל גם אחר כך: בלשונית "לימוד" בוחרים "רק מילים שסימנתי בכוכבית".
            </p>
          </>
        )}
      </section>

      <details className="howto all-answers">
        <summary>כל השאלות בבוחן ({results.length})</summary>
        <ul className="answers-list">
          {results.map((r, i) => (
            <li key={i} className={r.correct ? 'ok' : 'no'}>
              <span>{r.correct ? '✓' : '✗'}</span>
              <span className="en" dir="ltr" lang="en">{r.question.word.english}</span>
              <span className="he">{chosenTranslation(r.question.word)}</span>
            </li>
          ))}
        </ul>
      </details>

      <div className="row-buttons">
        <button className="btn" onClick={onNew}>בוחן חדש</button>
        <button className="btn" onClick={onExit}>סיום</button>
      </div>
    </div>
  );
}
