import { useCallback, useEffect, useRef, useState } from 'react';
import { saveWord } from './db';
import { speak, canSpeak, type Lang } from './speech';
import { chosenTranslation, type Word } from './types';
import type { Direction } from './Study';

interface Props {
  words: Word[];
  direction: Direction;
  shuffle: boolean;
  onExit: () => void;
}

const SWIPE_DISTANCE = 90; // pixels the card must travel to count as a swipe

function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function Flashcards({ words, direction, shuffle, onExit }: Props) {
  const order = (list: Word[]) => (shuffle ? shuffled(list) : list);

  const [round, setRound] = useState(1);
  const [queue, setQueue] = useState<Word[]>(() => order(words));
  const [index, setIndex] = useState(0);
  const [wrong, setWrong] = useState<Word[]>([]);
  const [flipped, setFlipped] = useState(false);
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState<'right' | 'left' | null>(null);
  const [noVoice, setNoVoice] = useState<Lang | null>(null);
  // Local copies, so stars and stats stay current during the session.
  const [live, setLive] = useState<Map<string, Word>>(() => new Map(words.map((w) => [w.id, w])));

  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const done = index >= queue.length;
  const word = done ? null : live.get(queue[index].id)!;

  const persist = useCallback((w: Word) => {
    setLive((m) => new Map(m).set(w.id, w));
    saveWord(w);
  }, []);

  const answer = useCallback(
    (knew: boolean) => {
      if (!word || leaving) return;
      setLeaving(knew ? 'right' : 'left');
      persist({
        ...word,
        stats: {
          correct: word.stats.correct + (knew ? 1 : 0),
          wrong: word.stats.wrong + (knew ? 0 : 1),
          lastPracticed: Date.now(),
        },
      });
      if (!knew) setWrong((ws) => [...ws, word]);
      // Let the card fly off before showing the next one.
      setTimeout(() => {
        setLeaving(null);
        setDx(0);
        setFlipped(false);
        setIndex((i) => i + 1);
      }, 220);
    },
    [word, leaving, persist],
  );

  const flip = useCallback(() => setFlipped((f) => !f), []);

  // Keyboard on the computer: → knew it, ← didn't, space flips.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (done) return;
      if (e.key === 'ArrowRight') answer(true);
      else if (e.key === 'ArrowLeft') answer(false);
      else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        flip();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answer, flip, done]);

  function nextRound() {
    setQueue(order(wrong));
    setWrong([]);
    setIndex(0);
    setRound((r) => r + 1);
  }

  function say(text: string, lang: Lang) {
    const ok = speak(text, lang);
    setNoVoice(ok ? null : lang);
  }

  // ---- End of round ----
  if (done) {
    const total = queue.length;
    const knew = total - wrong.length;
    return (
      <div className="round-summary">
        {wrong.length === 0 ? (
          <>
            <div className="big-emoji">🎉</div>
            <h2>{round === 1 ? 'כל הכבוד! ידעת את כל המילים' : 'כל הכבוד! עכשיו את יודעת את כולן'}</h2>
            <p className="muted">{words.length} מילים{round > 1 ? ` · ${round} סיבובים` : ''}</p>
            <div className="row-buttons">
              <button className="btn primary" onClick={onExit}>סיום</button>
            </div>
          </>
        ) : (
          <>
            <div className="big-emoji">💪</div>
            <h2>סוף סיבוב {round}</h2>
            <div className="score">
              <span className="good">✓ ידעתי: {knew}</span>
              <span className="bad">✗ לא ידעתי: {wrong.length}</span>
            </div>
            <ul className="wrong-list">
              {wrong.map((w) => (
                <li key={w.id}>
                  <span className="en" dir="ltr" lang="en">{w.english}</span>
                  <span className="he">{chosenTranslation(w)}</span>
                </li>
              ))}
            </ul>
            <div className="row-buttons">
              <button className="btn primary" onClick={nextRound}>סיבוב נוסף על {wrong.length} המילים האלה</button>
              <button className="btn" onClick={onExit}>סיום</button>
            </div>
          </>
        )}
      </div>
    );
  }

  // ---- A card ----
  const en = { text: word!.english, lang: 'en' as Lang };
  const he = { text: chosenTranslation(word!), lang: 'he' as Lang };
  const [front, back] = direction === 'en-he' ? [en, he] : [he, en];

  const offset = leaving === 'right' ? 600 : leaving === 'left' ? -600 : dx;
  const hint = offset > 30 ? 'right' : offset < -30 ? 'left' : null;

  return (
    <div className="flashcards">
      <div className="fc-top">
        <button className="btn small" onClick={onExit}>✕ יציאה</button>
        <span className="fc-count">
          {round > 1 && <span className="round-tag">סיבוב {round}</span>}
          <span dir="ltr">{index + 1} / {queue.length}</span>
        </span>
      </div>
      <div className="fc-progress"><div style={{ width: `${(index / queue.length) * 100}%` }} /></div>

      <div className="fc-stage">
        <div
          key={`${round}-${index}`}
          className={`fc-card ${flipped ? 'flipped' : ''} ${dx !== 0 && !leaving ? 'dragging' : ''}`}
          style={{ transform: `translateX(${offset}px) rotate(${offset / 20}deg)` }}
          onPointerDown={(e) => {
            drag.current = { x: e.clientX, y: e.clientY, moved: false };
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            const moveX = e.clientX - drag.current.x;
            if (Math.abs(moveX) > 6) drag.current.moved = true;
            setDx(moveX);
          }}
          onPointerUp={(e) => {
            const d = drag.current;
            drag.current = null;
            if (!d) return;
            const moveX = e.clientX - d.x;
            if (moveX > SWIPE_DISTANCE) answer(true);
            else if (moveX < -SWIPE_DISTANCE) answer(false);
            else {
              setDx(0);
              if (!d.moved) flip();
            }
          }}
          onPointerCancel={() => {
            drag.current = null;
            setDx(0);
          }}
        >
          <div className="fc-inner">
            <Face side={front} word={word!} onSay={say} onStar={() => persist({ ...word!, starred: !word!.starred })} />
            <Face side={back} word={word!} back onSay={say} onStar={() => persist({ ...word!, starred: !word!.starred })} />
          </div>
          {hint && <div className={`fc-stamp ${hint}`}>{hint === 'right' ? '✓ ידעתי' : '✗ לא ידעתי'}</div>}
        </div>
      </div>

      {noVoice && (
        <p className="muted small center">
          {noVoice === 'he' ? 'אין במכשיר הזה קול שמקריא עברית.' : 'אין במכשיר הזה קול שמקריא אנגלית.'}
        </p>
      )}

      <div className="fc-actions">
        <button className="answer bad" onClick={() => answer(false)}>✗ לא ידעתי</button>
        <button className="answer flip" onClick={flip}>↻ הפיכה</button>
        <button className="answer good" onClick={() => answer(true)}>✓ ידעתי</button>
      </div>
      <p className="muted small center fc-help">
        נגיעה בקלף הופכת אותו · החלקה ימינה = ידעתי · החלקה שמאלה = לא ידעתי
      </p>
    </div>
  );
}

interface FaceProps {
  side: { text: string; lang: Lang };
  word: Word;
  back?: boolean;
  onSay: (text: string, lang: Lang) => void;
  onStar: () => void;
}

function Face({ side, word, back, onSay, onStar }: FaceProps) {
  const isEn = side.lang === 'en';
  const size = side.text.length > 28 ? 'small' : side.text.length > 14 ? 'medium' : '';
  // Buttons on the card must not start a flip or a swipe.
  const stop = (e: React.PointerEvent) => e.stopPropagation();
  return (
    <div className={`fc-face ${back ? 'back' : 'front'}`}>
      <div className="fc-face-top">
        <button className={`star ${word.starred ? 'on' : ''}`} onPointerDown={stop} onClick={onStar} aria-label="כוכבית">
          {word.starred ? '★' : '☆'}
        </button>
        <span className="fc-lang">{isEn ? 'English' : 'עברית'}</span>
      </div>
      <div className={`fc-text ${size}`} dir={isEn ? 'ltr' : 'rtl'} lang={side.lang}>
        {side.text}
      </div>
      {canSpeak() && (
        <button className="speak" onPointerDown={stop} onClick={() => onSay(side.text, side.lang)} aria-label="הקראה">
          🔊
        </button>
      )}
    </div>
  );
}
