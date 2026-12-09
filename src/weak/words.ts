// Remy's words for the weak-spot tags.
import type { Tag } from './tags';

export const ALLOWED_TEXT: Record<Tag, string> = {
  backRankMate: 'It allowed a back-rank mate.',
  mate: 'It allowed checkmate.',
  fork: 'It allowed a fork.',
  pin: 'It allowed a pin.',
  skewer: 'It allowed a skewer.',
  discoveredAttack: 'It allowed a discovered attack.',
  doubleCheck: 'It allowed a double check.',
  hangingPiece: 'It left a piece for your opponent to win.',
  promotion: 'It let a pawn promote.',
};

export const MISSED_TEXT: Record<Tag, string> = {
  backRankMate: 'You had a back-rank mate.',
  mate: 'You had a forced checkmate.',
  fork: 'You had a fork: one piece attacking two.',
  pin: 'You could have pinned a piece.',
  skewer: 'You had a skewer.',
  discoveredAttack: 'You had a discovered attack.',
  doubleCheck: 'You had a double check.',
  hangingPiece: 'You could have won a free piece.',
  promotion: 'You could have promoted a pawn.',
};

/** "Forks", "Loose pieces" as a short chip label. */
export const TAG_NAME: Record<Tag, string> = {
  backRankMate: 'Back-rank mate',
  mate: 'Checkmate',
  fork: 'Fork',
  pin: 'Pin',
  skewer: 'Skewer',
  discoveredAttack: 'Discovered attack',
  doubleCheck: 'Double check',
  hangingPiece: 'Loose piece',
  promotion: 'Promotion',
};

export const LABEL_WORD: Record<'mistake' | 'miss' | 'blunder', string> = { mistake: 'a mistake', miss: 'a miss', blunder: 'a blunder' };
