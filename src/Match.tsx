import { useMemo, useRef, useState } from 'react';
import { saveWord, saveWords } from './db';
import { shuffled, withAnswer } from './RoundSummary';
import { chosenTranslation, type Word } from './types';

// Matching exercise, like in school exams: 6 English words and 3 English
// explanations; each explanation gets the number of the matching word.

interface Props {
  words: Word[]; // the words picked for this session
  library: Word[]; // every word, for the extra (wrong) words
  onExit: () => void;
}

interface MatchSet {
  targets: Word[]; // the 3 words whose explanation is shown, in display order
  options: Word[]; // the 6 numbered words (targets + extras), shuffled
}

interface Outcome {
  word: Word;
  chosen: Word | null;
  correct: boolean;
}

const PER_SET = 3;
const OPTIONS = 6;
const STORE_KEY = 'ec.matchSets';

export const hasDefinition = (w: Word) => !!w.definition?.trim();

function buildSets(words: Word[], library: Word[], setCount: number): MatchSet[] {
  const pool = shuffled(words.filter(hasDefinition));
  const sets: MatchSet[] = [];
  for (let i = 0; i + PER_SET <= pool.length && sets.length < setCount; i += PER_SET) {
    const targets = pool.slice(i, i + PER_SET);
    const ids = new Set(targets.map((w) => w.id));
    const names = new Set(targets.map((w) => w.english.toLowerCase()));
    // Extra words: from the same group first.
    const groups = new Set(targets.map((w) => w.group));
    const extras = shuffled(library.filter((w) => !ids.has(w.id)));
    extras.sort((a, b) => Number(groups.has(b.group)) - Number(groups.has(a.group)));
    const chosenExtras: Word[] = [];
    for (const w of extras) {
      if (chosenExtras.length === OPTIONS - PER_SET) break;
      if (names.has(w.english.toLowerCase())) continue;
      names.add(w.english.toLowerCase());
      chosenExtras.push(w);
    }
    sets.push({ targets, options: shuffled([...targets, ...chosenExtras]) });
  }
  return sets;
}

export default function Match({ words, library, onExit }: Props) {
  const available = words.filter(hasDefinition).length;
  const maxSets = Math.floor(available / PER_SET);
  const [setCount, setSetCount] = useState(() => Number(localStorage.getItem(STORE_KEY)) || 5);
  const [sets, setSets] = useState<MatchSet[] | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<(Word | null)[]>([null, null, null]);
  const [active, setActive] = useState(0);
  const [checked, setChecked] = useState(false);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const live = useRef(new Map(library.map((w) => [w.id, w])));

  function start(fromWords: Word[], count: number) {
    setSets(buildSets(fromWords, library, count));
    setIndex(0);
    resetSet();
    setOutcomes([]);
  }

  function resetSet() {
    setAnswers([null, null, null]);
    setActive(0);
    setChecked(false);
  }

  const set = sets && index < sets.length ? sets[index] : null;

  function pickWord(w: Word) {
    if (checked) return;
    const next = answers.map((a) => (a?.id === w.id ? null : a)); // a word matches only one explanation
    next[active] = w;
    setAnswers(next);
    const empty = next.findIndex((a, i) => !a && i !== active);
    if (empty >= 0) setActive(empty);
  }

  function check() {
    if (!set) return;
    const results = set.targets.map((t, i) => ({ word: t, chosen: answers[i], correct: answers[i]?.id === t.id }));
    results.forEach((r) => {
      const updated = withAnswer(live.current.get(r.word.id) ?? r.word, r.correct);
      live.current.set(updated.id, updated);
      saveWord(updated);
    });
    setOutcomes((o) => [...o, ...results]);
    setChecked(true);
  }

  function next() {
    setIndex((i) => i + 1);
    resetSet();
  }

  // ---- Settings ----
  if (!sets) {
    const counts = [3, 5, 10].filter((c) => c < maxSets);
    return (
      <div className="study-setup">
        <div className="fc-top">
          <h2>🧩 תרגיל התאמה</h2>
          <button className="btn small" onClick={onExit}>חזרה</button>
        </div>
        <div className="setup-block game-rules">
          <p>כמו במבחן: מופיעות 6 מילים באנגלית ו-3 הסברים באנגלית. לכל הסבר בוחרים את המילה המתאימה.</p>
          <p className="muted small">לוחצים על הסבר, ואז על המילה שמתאימה לו.</p>
        </div>

        {maxSets === 0 ? (
          <div className="setup-block">
            <p><b>צריך לפחות 3 מילים עם הסבר באנגלית.</b> {available > 0 ? `כרגע יש ${available === 1 ? 'מילה אחת' : `${available} מילים`} עם הסבר.` : 'עדיין אין מילים עם הסבר.'}</p>
            <p className="small">איך מוסיפים הסברים:</p>
            <ul className="small">
              <li>בלשונית "הוספה" מדביקים רשימה בצורה: <span dir="ltr">temporary - זמני - not permanent</span></li>
              <li>או בספרייה: לוחצים על מילה וממלאים "הסבר קצר באנגלית"</li>
            </ul>
          </div>
        ) : (
          <>
            <section className="setup-block">
              <h3>כמה תרגילים?</h3>
              <div className="filters">
                {counts.map((c) => (
                  <button key={c} className={`chip ${setCount === c ? 'on' : ''}`} onClick={() => { setSetCount(c); localStorage.setItem(STORE_KEY, String(c)); }}>
                    {c}
                  </button>
                ))}
                <button
                  className={`chip ${!counts.includes(setCount) ? 'on' : ''}`}
                  onClick={() => { setSetCount(maxSets); localStorage.setItem(STORE_KEY, String(maxSets)); }}
                >
                  כל המילים ({maxSets})
                </button>
              </div>
            </section>
            <div className="start-bar">
              <span className="start-count">
                {available} מילים עם הסבר · כל תרגיל: 3 הסברים
              </span>
              <button className="btn primary big" onClick={() => start(words, Math.min(setCount, maxSets))}>▶ להתחיל</button>
            </div>
          </>
        )}
      </div>
    );
  }

  // ---- Summary ----
  if (!set) {
    return <MatchSummary outcomes={outcomes} live={live.current} onAgain={() => setSets(null)} onExit={onExit} />;
  }

  // ---- One exercise ----
  const numberOf = (w: Word) => set.options.findIndex((o) => o.id === w.id) + 1;
  const used = new Set(answers.filter(Boolean).map((a) => a!.id));
  const allFilled = answers.every(Boolean);

  return (
    <div className="match">
      <div className="fc-top">
        <button className="btn small" onClick={onExit}>✕ יציאה</button>
        <span className="fc-count"><span dir="ltr">{index + 1} / {sets.length}</span></span>
      </div>
      <div className="fc-progress"><div style={{ width: `${(index / sets.length) * 100}%` }} /></div>

      <ol className="match-words" dir="ltr">
        {set.options.map((w, i) => {
          const isUsed = used.has(w.id);
          const wasRight = checked && set.targets.some((t) => t.id === w.id);
          return (
            <li key={w.id}>
              <button
                className={`match-word ${isUsed ? 'used' : ''} ${wasRight ? 'answer' : ''}`}
                onClick={() => pickWord(w)}
                disabled={checked}
                lang="en"
              >
                <span className="mw-num">{i + 1}.</span> {w.english}
              </button>
            </li>
          );
        })}
      </ol>

      <p className="muted small center">{checked ? '' : 'לוחצים על הסבר, ואז על המילה שמתאימה לו'}</p>

      <ul className="match-defs">
        {set.targets.map((t, i) => {
          const a = answers[i];
          const state = !checked ? (i === active ? 'active' : '') : a?.id === t.id ? 'right' : 'wrong';
          return (
            <li key={t.id} className={state} onClick={() => !checked && setActive(i)} dir="ltr">
              <span className="slot">{a ? numberOf(a) : ''}</span>
              <span className="def-text" lang="en">{t.definition}</span>
              {checked && a?.id !== t.id && (
                <span className="def-fix" dir="rtl">
                  התשובה: <b dir="ltr">{numberOf(t)}. {t.english}</b>
                </span>
              )}
            </li>
          );
        })}
      </ul>

      {!checked ? (
        <button className="btn primary big" disabled={!allFilled} onClick={check}>בדיקה</button>
      ) : (
        <button className="btn primary big" onClick={next}>{index + 1 < sets.length ? 'לתרגיל הבא ←' : 'לסיכום ←'}</button>
      )}
    </div>
  );
}

function MatchSummary({ outcomes, live, onAgain, onExit }: { outcomes: Outcome[]; live: Map<string, Word>; onAgain: () => void; onExit: () => void }) {
  const right = outcomes.filter((o) => o.correct).length;
  const missed = outcomes.filter((o) => !o.correct);
  const percent = outcomes.length ? Math.round((right / outcomes.length) * 100) : 0;
  const missedWords = useMemo(() => missed.map((o) => live.get(o.word.id) ?? o.word), [missed, live]);
  const [starred, setStarred] = useState(false);

  async function starAll() {
    const updated = missedWords.map((w) => ({ ...w, starred: true }));
    updated.forEach((w) => live.set(w.id, w));
    await saveWords(updated);
    setStarred(true);
  }

  return (
    <div className="round-summary quiz-review">
      <div className="big-emoji">{percent === 100 ? '🏆' : percent >= 80 ? '🎉' : percent >= 55 ? '👍' : '💪'}</div>
      <div className="quiz-grade">{percent}</div>
      <p className="muted">{right} התאמות נכונות מתוך {outcomes.length}</p>

      <section className="review-box">
        <h3>📋 סיכום: מה צריך לחזור עליו</h3>
        {missed.length === 0 ? (
          <p>כל ההתאמות נכונות. כל הכבוד! 🌟</p>
        ) : (
          <>
            <ul className="review-list">
              {missed.map((o) => (
                <li key={o.word.id}>
                  <div className="review-word"><span className="en" dir="ltr" lang="en">{o.word.english}</span></div>
                  <div className="review-def" dir="ltr" lang="en">{o.word.definition}</div>
                  <div className="review-right">✓ בעברית: <b>{chosenTranslation(o.word)}</b></div>
                  {o.chosen && <div className="review-yours">✗ בחרת: <span dir="ltr">{o.chosen.english}</span></div>}
                </li>
              ))}
            </ul>
            <div className="review-actions">
              <button className="btn" disabled={starred} onClick={starAll}>
                {starred ? '✓ סומנו בכוכבית' : missed.length === 1 ? '★ לסמן אותה בכוכבית' : '★ לסמן אותן בכוכבית'}
              </button>
            </div>
          </>
        )}
      </section>

      <div className="row-buttons">
        <button className="btn primary" onClick={onAgain}>▶ עוד תרגילים</button>
        <button className="btn" onClick={onExit}>סיום</button>
      </div>
    </div>
  );
}
