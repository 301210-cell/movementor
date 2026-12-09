import { useState } from 'react';
import { GameScreen } from '../components/GameScreen';
import { botById } from '../bots/roster';
import { go } from '../router';
import { isUnlocked, useProgress } from '../store/progress';
import type { Color } from '../chess/game';
import { STARTER_FEN } from '../lessons/stage0';

export function PlayBot({ botId, colorParam }: { botId: string; colorParam: string | null }) {
  const p = useProgress();
  const bot = botById(botId);
  const [game, setGame] = useState(() => ({
    key: 0,
    color: (colorParam === 'b' ? 'b' : colorParam === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : 'w') as Color,
  }));
  if (!bot || !bot.brain || !isUnlocked(p, bot)) {
    return (
      <div className="page">
        <h1>That bot isn't available yet</h1>
        <button className="btn btn-primary" onClick={() => go('/play')}>Back to bots</button>
      </div>
    );
  }
  return (
    <GameScreen
      key={`${bot.id}-${game.key}`}
      mode="bot"
      bot={bot}
      userColor={game.color}
      onRematch={() => setGame((g) => ({ key: g.key + 1, color: g.color === 'w' ? 'b' : 'w' }))}
    />
  );
}

export function PlayFriend() {
  const [key, setKey] = useState(0);
  return <GameScreen key={key} mode="friend" userColor="w" onRematch={() => setKey((k) => k + 1)} />;
}

/** The first game (after lesson 5): your king, queen, rooks and bishops against Pip's king, queen and rook. */
export function PlayStarter() {
  const [key, setKey] = useState(0);
  const pip = botById('pip')!;
  return (
    <GameScreen
      key={key}
      mode="bot"
      bot={pip}
      userColor="w"
      startFen={STARTER_FEN}
      practice
      onRematch={() => setKey((k) => k + 1)}
    />
  );
}
