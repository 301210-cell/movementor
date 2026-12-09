// Runs bot thinking off the main thread so the board never freezes.
import { chooseMove } from './brain';
import { botById } from './roster';

export interface BotRequest {
  id: number;
  fen: string;
  botId: string;
}

export interface BotReply {
  id: number;
  lan: string;
}

self.onmessage = (e: MessageEvent<BotRequest>) => {
  const { id, fen, botId } = e.data;
  const bot = botById(botId);
  if (!bot?.brain) return;
  const choice = chooseMove(fen, bot.brain);
  (self as unknown as Worker).postMessage({ id, lan: choice.move.lan } satisfies BotReply);
};
