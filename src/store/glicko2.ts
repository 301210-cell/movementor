// Glicko-2 rating system (Glickman, "Example of the Glicko-2 system").
export interface Rating {
  r: number; // rating
  rd: number; // rating deviation (uncertainty)
  vol: number; // volatility
}

export interface GameScore {
  r: number;
  rd: number;
  score: 0 | 0.5 | 1;
}

const SCALE = 173.7178;
const TAU = 0.5;
const EPS = 0.000001;

const g = (phi: number) => 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
const E = (mu: number, muj: number, phij: number) => 1 / (1 + Math.exp(-g(phij) * (mu - muj)));

export function updateRating(player: Rating, games: GameScore[]): Rating {
  const mu = (player.r - 1500) / SCALE;
  const phi = player.rd / SCALE;
  if (games.length === 0) {
    const phiStar = Math.sqrt(phi * phi + player.vol * player.vol);
    return { ...player, rd: Math.min(350, phiStar * SCALE) };
  }
  let vInv = 0;
  let deltaSum = 0;
  for (const gm of games) {
    const muj = (gm.r - 1500) / SCALE;
    const phij = gm.rd / SCALE;
    const e = E(mu, muj, phij);
    vInv += g(phij) ** 2 * e * (1 - e);
    deltaSum += g(phij) * (gm.score - e);
  }
  const v = 1 / vInv;
  const delta = v * deltaSum;

  // New volatility (Illinois algorithm)
  const a = Math.log(player.vol ** 2);
  const f = (x: number) =>
    (Math.exp(x) * (delta * delta - phi * phi - v - Math.exp(x))) / (2 * (phi * phi + v + Math.exp(x)) ** 2) - (x - a) / (TAU * TAU);
  let A = a;
  let B: number;
  if (delta * delta > phi * phi + v) B = Math.log(delta * delta - phi * phi - v);
  else {
    let k = 1;
    while (f(a - k * TAU) < 0) k++;
    B = a - k * TAU;
  }
  let fA = f(A);
  let fB = f(B);
  while (Math.abs(B - A) > EPS) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else fA /= 2;
    B = C;
    fB = fC;
  }
  const vol = Math.exp(A / 2);
  const phiStar = Math.sqrt(phi * phi + vol * vol);
  const phiNew = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const muNew = mu + phiNew * phiNew * deltaSum;
  return { r: muNew * SCALE + 1500, rd: Math.min(350, phiNew * SCALE), vol };
}

/** Ratings stay "provisional" (shown with a ?) while the uncertainty is high. */
export const isProvisional = (rating: Rating) => rating.rd > 110;
