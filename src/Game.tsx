import { useCallback, useEffect, useRef, useState } from 'react';
import { saveWord } from './db';
import { shuffled, withAnswer } from './RoundSummary';
import { isMuted, setMuted, sound, unlockSound } from './sounds';
import { canSpeak, speak } from './speech';
import { chosenTranslation, type Word } from './types';

// "Word shooter": a Hebrew word is shown, English words fall from the top,
// and she shoots (taps) the right translation before it lands.

interface Props {
  words: Word[]; // the words picked for this session
  library: Word[]; // every word, for the wrong targets
  onExit: () => void;
}

type TargetState = 'alive' | 'hit' | 'wrong' | 'fade';

interface Target {
  id: number;
  text: string;
  correct: boolean;
  x: number; // 0..1 across the arena
  y: number; // 0..1 down the arena (negative = still above it)
  state: TargetState;
}

interface GameState {
  queue: Word[];
  index: number;
  targets: Target[];
  lives: number;
  score: number;
  streak: number;
  bestStreak: number;
  hits: number;
  fallMs: number; // time for a word to fall the whole arena
  missed: Word[];
  wordFailed: boolean; // the current word was already counted as a mistake
  busy: boolean; // between words: nothing moves or can be shot
  paused: boolean;
  laser: { x: number; y: number; at: number } | null;
  aim: number; // cannon angle in degrees
  reveal: string | null; // the right answer, shown after it landed
}

const LIVES = 3;
const START_FALL_MS = 9000;
const MIN_FALL_MS = 3800;
const LANES = [0.14, 0.38, 0.62, 0.86];
let nextTargetId = 1;

function newGame(words: Word[]): GameState {
  return {
    queue: shuffled(words),
    index: -1,
    targets: [],
    lives: LIVES,
    score: 0,
    streak: 0,
    bestStreak: 0,
    hits: 0,
    fallMs: START_FALL_MS,
    missed: [],
    wordFailed: false,
    busy: true,
    paused: false,
    laser: null,
    aim: 0,
    reveal: null,
  };
}

/** Other English words, from the same group first. */
function decoys(word: Word, library: Word[], count: number): string[] {
  const seen = new Set([word.english.toLowerCase()]);
  const others = shuffled(library.filter((w) => w.id !== word.id));
  others.sort((a, b) => Number(b.group === word.group) - Number(a.group === word.group));
  const result: string[] = [];
  for (const w of others) {
    if (seen.has(w.english.toLowerCase())) continue;
    seen.add(w.english.toLowerCase());
    result.push(w.english);
    if (result.length === count) break;
  }
  return result;
}

export function canPlayGame(library: Word[]): boolean {
  return new Set(library.map((w) => w.english.toLowerCase())).size >= 2;
}

export default function Game({ words, library, onExit }: Props) {
  const [phase, setPhase] = useState<'ready' | 'playing' | 'over'>('ready');
  const [, setFrame] = useState(0);
  const [muted, setMutedState] = useState(isMuted);
  const g = useRef<GameState>(newGame(words));
  const live = useRef(new Map(library.map((w) => [w.id, w])));
  const timers = useRef<number[]>([]);
  const arena = useRef<HTMLDivElement>(null);

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const record = useCallback((word: Word, knew: boolean) => {
    const updated = withAnswer(live.current.get(word.id) ?? word, knew);
    live.current.set(updated.id, updated);
    saveWord(updated);
  }, []);

  const finish = useCallback(() => {
    setPhase('over');
  }, []);

  const nextWord = useCallback(() => {
    const s = g.current;
    s.index++;
    s.reveal = null;
    if (s.index >= s.queue.length || s.lives <= 0) return finish();
    const word = s.queue[s.index];
    const texts = shuffled([word.english, ...decoys(word, library, 3)]);
    const lanes = shuffled(LANES);
    s.targets = texts.map((text, i) => ({
      id: nextTargetId++,
      text,
      correct: text === word.english,
      x: lanes[i],
      y: -0.06 - i * 0.13 - Math.random() * 0.04,
      state: 'alive',
    }));
    s.wordFailed = false;
    s.busy = false;
  }, [library, finish]);

  function start() {
    unlockSound();
    timers.current.forEach(clearTimeout);
    g.current = newGame(words);
    setPhase('playing');
    nextWord();
  }

  // The game loop: move the words down, about 60 times a second.
  useEffect(() => {
    if (phase !== 'playing') return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      const s = g.current;
      if (!s.paused && !s.busy) {
        for (const t of s.targets) {
          if (t.state !== 'alive') continue;
          t.y += dt / s.fallMs;
          if (t.y > 1.02) {
            t.state = 'fade';
            if (t.correct) landed();
          }
        }
      }
      if (s.laser && now - s.laser.at > 160) s.laser = null;
      setFrame((f) => f + 1);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Pause when the app goes to the background.
  useEffect(() => {
    const onHide = () => {
      if (document.hidden && phase === 'playing') g.current.paused = true;
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [phase]);

  function loseLife(word: Word) {
    const s = g.current;
    s.lives--;
    s.streak = 0;
    if (!s.wordFailed) {
      s.wordFailed = true;
      record(word, false);
      s.missed.push(word);
    }
  }

  /** The right word reached the bottom without being shot. */
  function landed() {
    const s = g.current;
    const word = s.queue[s.index];
    sound.lost();
    loseLife(word);
    s.targets.forEach((t) => t.state !== 'hit' && (t.state = 'fade'));
    s.reveal = word.english;
    s.busy = true;
    later(() => (s.lives <= 0 ? finish() : nextWord()), 1500);
  }

  function shoot(t: Target) {
    const s = g.current;
    if (s.busy || s.paused || t.state !== 'alive') return;
    s.laser = { x: t.x, y: Math.max(0.02, t.y), at: performance.now() };
    const w = arena.current?.clientWidth ?? 1;
    const h = arena.current?.clientHeight ?? 1;
    s.aim = (Math.atan2((t.x - 0.5) * w, (1 - s.laser.y) * h) * 180) / Math.PI;
    sound.shoot();
    const word = s.queue[s.index];

    if (t.correct) {
      t.state = 'hit';
      s.targets.forEach((o) => o !== t && (o.state = 'fade'));
      s.streak++;
      s.bestStreak = Math.max(s.bestStreak, s.streak);
      s.hits++;
      // Faster shots and longer streaks score more.
      const speedBonus = Math.round((1 - Math.min(1, Math.max(0, t.y))) * 50);
      s.score += Math.round((100 + speedBonus) * (1 + Math.min(s.streak - 1, 10) * 0.1));
      if (!s.wordFailed) record(word, true);
      s.fallMs = Math.max(MIN_FALL_MS, s.fallMs * 0.95);
      s.busy = true;
      later(() => sound.hit(), 60);
      later(nextWord, 650);
    } else {
      t.state = 'wrong';
      later(() => sound.wrong(), 60);
      loseLife(word);
      if (s.lives <= 0) {
        s.busy = true;
        later(finish, 900);
      }
    }
  }

  function toggleMute() {
    setMuted(!muted);
    setMutedState(!muted);
  }

  // ---- Start screen ----
  if (phase === 'ready') {
    return (
      <div className="game-intro">
        <div className="fc-top">
          <h2>🎯 צליפת מילים</h2>
          <button className="btn small" onClick={onExit}>חזרה</button>
        </div>
        <div className="setup-block game-rules">
          <p>למעלה מופיעה מילה <b>בעברית</b>, ומהשמיים יורדות כמה מילים <b>באנגלית</b>.</p>
          <p>יורים בתרגום הנכון בלחיצה עליו, לפני שהוא נוחת למטה.</p>
          <p>❤️❤️❤️ יש 3 לבבות. ירייה במילה הלא נכונה, או מילה נכונה שנחתה, מורידות לב.</p>
          <p>כל פגיעה מהירה ורצף פגיעות נותנים יותר נקודות, והמילים יורדות קצת יותר מהר.</p>
        </div>
        <div className="start-bar">
          <span className="start-count">{words.length} מילים במשחק</span>
          <button className="btn primary big" onClick={start}>▶ להתחיל לשחק</button>
        </div>
      </div>
    );
  }

  const s = g.current;

  // ---- Game over ----
  if (phase === 'over') {
    const won = s.lives > 0;
    const total = Math.min(s.queue.length, s.index + 1);
    return (
      <div className="round-summary">
        <div className="big-emoji">{won ? (s.missed.length === 0 ? '🏆' : '🎉') : '💥'}</div>
        <h2>{won ? 'עברת את כל המילים!' : 'נגמרו הלבבות'}</h2>
        <div className="quiz-grade">{s.score}</div>
        <p className="muted">
          נקודות · פגעת ב-{s.hits} מתוך {total} מילים{s.bestStreak > 1 ? ` · הרצף הכי ארוך: ${s.bestStreak}` : ''}
        </p>
        {s.missed.length > 0 && (
          <>
            <h3>כדאי לחזור על:</h3>
            <ul className="wrong-list">
              {s.missed.map((w) => (
                <li key={w.id}>
                  <span className="en" dir="ltr" lang="en">{w.english}</span>
                  <span className="he">{chosenTranslation(w)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="row-buttons">
          <button className="btn primary" onClick={start}>▶ לשחק שוב</button>
          <button className="btn" onClick={onExit}>סיום</button>
        </div>
      </div>
    );
  }

  // ---- Playing ----
  const word = s.queue[Math.max(0, s.index)];
  return (
    <div className="game">
      <div className="game-hud">
        <button className="btn small" onClick={onExit} aria-label="יציאה">✕</button>
        <span className="hearts" aria-label={`${s.lives} לבבות`}>
          {'❤️'.repeat(Math.max(0, s.lives))}
          <span className="lost-hearts">{'🤍'.repeat(LIVES - Math.max(0, s.lives))}</span>
        </span>
        <span className="game-score">{s.score}</span>
        <span className="muted small" dir="ltr">{Math.min(s.index + 1, s.queue.length)} / {s.queue.length}</span>
        <button className="icon-btn" onClick={toggleMute} aria-label={muted ? 'הפעלת צלילים' : 'השתקה'}>{muted ? '🔇' : '🔊'}</button>
        <button className="icon-btn" onClick={() => (g.current.paused = true)} aria-label="הפסקה">⏸</button>
      </div>

      <div className="game-prompt">
        {chosenTranslation(word)}
        {canSpeak() && (
          <button className="prompt-speak" onClick={() => speak(chosenTranslation(word), 'he')} aria-label="הקראה">🔊</button>
        )}
        {s.streak > 1 && <span className="streak">🔥 {s.streak}</span>}
      </div>
      <div className="arena" ref={arena}>

        {s.targets.map((t) => (
          <button
            key={t.id}
            className={`target ${t.state}`}
            // Shifting by x% of its own width keeps long words inside the arena.
            style={{
              left: `${t.x * 100}%`,
              top: `${t.y * 100}%`,
              transform: `translate(-${t.x * 100}%, -50%) scale(${t.state === 'hit' ? 1.5 : 1})`,
            }}
            onPointerDown={(e) => {
              e.preventDefault();
              shoot(t);
            }}
            dir="ltr"
            lang="en"
          >
            {t.text}
          </button>
        ))}

        <svg className="laser" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {s.laser && (
            <line x1="50" y1="100" x2={s.laser.x * 100} y2={s.laser.y * 100} vectorEffect="non-scaling-stroke" />
          )}
        </svg>

        <div
          className="cannon"
          style={{
            transform: `translateX(-50%) rotate(${s.aim}deg)`,
          }}
        />

        {s.reveal && (
          <div className="reveal">
            התשובה: <b dir="ltr" lang="en">{s.reveal}</b>
          </div>
        )}

        {s.paused && (
          <div className="pause-cover">
            <div>⏸ הפסקה</div>
            <button className="btn primary big" onClick={() => (g.current.paused = false)}>▶ להמשיך</button>
          </div>
        )}
      </div>
    </div>
  );
}
