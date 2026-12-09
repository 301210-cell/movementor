import { go } from '../router';

const INFO: Record<string, [string, string, number]> = {
  stats: ['Stats', 'Rating graphs, results against each bot, and your Weak-Spot Report.', 5],
};

export function Soon({ page }: { page: string }) {
  const [title, text, phase] = INFO[page] ?? ['Coming soon', '', 0];
  return (
    <div className="page narrow">
      <h1>{title}</h1>
      <div className="card">
        <span className="phase">Phase {phase}</span>
        <p>{text}</p>
        <p className="muted">Your games are already being saved, so this will have your history when it arrives.</p>
        <button className="btn btn-primary" onClick={() => go('/play')}>Play a bot meanwhile</button>
      </div>
    </div>
  );
}
