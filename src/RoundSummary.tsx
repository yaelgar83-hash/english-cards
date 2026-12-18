import { chosenTranslation, type Word } from './types';

interface Props {
  round: number;
  sessionSize: number; // words in the whole session
  roundSize: number; // words in this round
  wrong: Word[];
  extra?: string; // an extra line, e.g. how many were right on the first try
  onNextRound: () => void;
  onExit: () => void;
}

/** The screen at the end of a round: score, the words she missed, and a round on just those. */
export default function RoundSummary({ round, sessionSize, roundSize, wrong, extra, onNextRound, onExit }: Props) {
  if (wrong.length === 0) {
    return (
      <div className="round-summary">
        <div className="big-emoji">🎉</div>
        <h2>{round === 1 ? 'כל הכבוד! ידעת את כל המילים' : 'כל הכבוד! עכשיו את יודעת את כולן'}</h2>
        <p className="muted">
          {sessionSize} מילים{round > 1 ? ` · ${round} סיבובים` : ''}
        </p>
        {extra && <p className="muted">{extra}</p>}
        <div className="row-buttons">
          <button className="btn primary" onClick={onExit}>סיום</button>
        </div>
      </div>
    );
  }

  return (
    <div className="round-summary">
      <div className="big-emoji">💪</div>
      <h2>סוף סיבוב {round}</h2>
      <div className="score">
        <span className="good">✓ ידעתי: {roundSize - wrong.length}</span>
        <span className="bad">✗ לא ידעתי: {wrong.length}</span>
      </div>
      {extra && <p className="muted">{extra}</p>}
      <ul className="wrong-list">
        {wrong.map((w) => (
          <li key={w.id}>
            <span className="en" dir="ltr" lang="en">{w.english}</span>
            <span className="he">{chosenTranslation(w)}</span>
          </li>
        ))}
      </ul>
      <div className="row-buttons">
        <button className="btn primary" onClick={onNextRound}>{wrong.length === 1 ? 'סיבוב נוסף על המילה הזאת' : `סיבוב נוסף על ${wrong.length} המילים האלה`}</button>
        <button className="btn" onClick={onExit}>סיום</button>
      </div>
    </div>
  );
}

export function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function withAnswer(w: Word, knew: boolean): Word {
  return {
    ...w,
    stats: {
      correct: w.stats.correct + (knew ? 1 : 0),
      wrong: w.stats.wrong + (knew ? 0 : 1),
      lastPracticed: Date.now(),
    },
  };
}
