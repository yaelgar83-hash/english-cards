import { useCallback, useEffect, useRef, useState } from 'react';
import { saveWord } from './db';
import { canSpeak, speak } from './speech';
import { bareWord, hintChars, isCorrectSpelling, wordNotes } from './spellCheck';
import { chosenTranslation, type Word } from './types';
import RoundSummary, { shuffled, withAnswer } from './RoundSummary';

interface Props {
  words: Word[];
  shuffle: boolean;
  onExit: () => void;
}

const MAX_TRIES = 3;

type Status = 'asking' | 'correct' | 'failed';

export default function Spelling({ words, shuffle, onExit }: Props) {
  const order = (list: Word[]) => (shuffle ? shuffled(list) : list);

  const [round, setRound] = useState(1);
  const [queue, setQueue] = useState<Word[]>(() => order(words));
  const [index, setIndex] = useState(0);
  const [wrong, setWrong] = useState<Word[]>([]);
  const [firstTry, setFirstTry] = useState(0);
  const [input, setInput] = useState('');
  const [mistakes, setMistakes] = useState(0);
  const [status, setStatus] = useState<Status>('asking');
  const [shaking, setShaking] = useState(false);
  const [live, setLive] = useState<Map<string, Word>>(() => new Map(words.map((w) => [w.id, w])));
  const inputRef = useRef<HTMLInputElement>(null);

  const done = index >= queue.length;
  const word = done ? null : live.get(queue[index].id)!;

  const persist = useCallback((w: Word) => {
    setLive((m) => new Map(m).set(w.id, w));
    saveWord(w);
  }, []);

  const next = useCallback(() => {
    setIndex((i) => i + 1);
    setInput('');
    setMistakes(0);
    setStatus('asking');
    inputRef.current?.focus();
  }, []);

  // After a right answer, move on by itself (Enter moves on sooner).
  useEffect(() => {
    if (status !== 'correct') return;
    const t = setTimeout(next, 1300);
    return () => clearTimeout(t);
  }, [status, next]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!word) return;
    if (status !== 'asking') return next();
    if (!input.trim()) return;

    if (isCorrectSpelling(input, word.english)) {
      setStatus('correct');
      if (mistakes === 0) setFirstTry((n) => n + 1);
      persist(withAnswer(word, true));
      return;
    }

    const m = mistakes + 1;
    setMistakes(m);
    setShaking(true);
    if (m >= MAX_TRIES) {
      setStatus('failed');
      persist(withAnswer(word, false));
      setWrong((ws) => [...ws, word]);
    } else {
      inputRef.current?.select();
    }
  }

  function nextRound() {
    setQueue(order(wrong));
    setWrong([]);
    setFirstTry(0);
    setIndex(0);
    setRound((r) => r + 1);
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  if (done) {
    return (
      <RoundSummary
        round={round}
        sessionSize={words.length}
        roundSize={queue.length}
        wrong={wrong}
        extra={round === 1 ? `בניסיון הראשון: ${firstTry} מתוך ${queue.length}` : undefined}
        onNextRound={nextRound}
        onExit={onExit}
      />
    );
  }

  const w = word!;
  const notes = wordNotes(w.english);
  const triesLeft = MAX_TRIES - mistakes;

  return (
    <div className="spelling">
      <div className="fc-top">
        <button className="btn small" onClick={onExit}>✕ יציאה</button>
        <span className="fc-count">
          {round > 1 && <span className="round-tag">סיבוב {round}</span>}
          <span dir="ltr">{index + 1} / {queue.length}</span>
        </span>
      </div>
      <div className="fc-progress"><div style={{ width: `${(index / queue.length) * 100}%` }} /></div>

      <div className={`sp-card ${status}`}>
        <div className="fc-face-top">
          <button className={`star ${w.starred ? 'on' : ''}`} onClick={() => persist({ ...w, starred: !w.starred })} aria-label="כוכבית">
            {w.starred ? '★' : '☆'}
          </button>
          <span className="fc-lang">איך כותבים באנגלית?</span>
        </div>
        <div className="sp-prompt">
          {chosenTranslation(w)}
          {notes && <span className="sp-notes" dir="ltr">{notes}</span>}
        </div>
        {canSpeak() && (
          <button className="speak inline" onClick={() => speak(chosenTranslation(w), 'he')} aria-label="הקראה בעברית">🔊</button>
        )}
      </div>

      {status === 'asking' && mistakes > 0 && (
        <div className="sp-hint">
          <div className="sp-feedback bad">לא נכון. {triesLeft === 1 ? 'נשאר ניסיון אחד' : `נשארו ${triesLeft} ניסיונות`}</div>
          <div className="hint-boxes" dir="ltr" aria-label="רמז">
            {hintChars(w.english, mistakes).map((c, i) =>
              c.kind === 'space' ? <span key={i} className="hint-gap" /> :
              c.kind === 'mark' ? <span key={i} className="hint-mark">{c.char}</span> :
              <span key={i} className="hint-box">{c.char}</span>,
            )}
          </div>
        </div>
      )}

      {status === 'correct' && <div className="sp-feedback good big">✓ נכון! {mistakes === 0 ? 'כל הכבוד' : ''}</div>}

      {status === 'failed' && (
        <div className="sp-answer">
          <div className="muted">התשובה הנכונה:</div>
          <div className="sp-correct" dir="ltr" lang="en">
            {bareWord(w.english)}
            {canSpeak() && <button className="speak inline small" onClick={() => speak(bareWord(w.english), 'en')} aria-label="הקראה">🔊</button>}
          </div>
          <div className="sp-yours">כתבת: <s dir="ltr">{input}</s></div>
        </div>
      )}

      <form className="sp-form" onSubmit={submit}>
        <input
          ref={inputRef}
          className={`sp-input ${shaking ? 'shake' : ''}`}
          onAnimationEnd={() => setShaking(false)}
          dir="ltr"
          lang="en"
          autoFocus
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          placeholder="type in English"
          readOnly={status !== 'asking'}
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button className="btn primary big" type="submit">
          {status === 'asking' ? 'בדיקה' : 'הבאה ←'}
        </button>
      </form>
    </div>
  );
}
