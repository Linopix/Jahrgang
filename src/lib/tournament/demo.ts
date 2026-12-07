import {
  applyBye,
  completeMatch,
  createTournament,
  liveMatches,
  skipByes,
  startBatch,
  type MatchScore,
} from "./engine.ts";
import { CUP_MAX, DEMO_FILL } from "./flags.ts";
import type { CupGroupSize, CupPlayer, CupQualify, Tournament } from "./types.ts";

/** Bot-Namen für fehlende Plätze im Demo. */
const BOT_NAMES = [
  "Alex",
  "Blake",
  "Casey",
  "Dana",
  "Elliot",
  "Finley",
  "Gray",
  "Harper",
  "Indigo",
  "Jordan",
  "Kai",
  "Logan",
  "Morgan",
  "Noa",
  "Oakley",
  "Parker",
  "Quinn",
  "Reese",
  "Sage",
  "Taylor",
  "Unity",
  "Val",
  "Wren",
  "Xen",
  "Yuri",
  "Zion",
  "Ash",
  "Bay",
  "Cy",
  "Drew",
  "Eden",
  "Fox",
];

/**
 * Echte Sitze um Bots aufstocken, bis `fill` (max CUP_MAX) erreicht ist.
 * Bereits vorhandene IDs werden nicht verdoppelt.
 */
export function padDemoPlayers(real: CupPlayer[], fill = DEMO_FILL): CupPlayer[] {
  const target = Math.min(CUP_MAX, Math.max(fill, real.length));
  const out = real.map((row) => ({ id: row.id, name: row.name }));
  const seen = new Set(out.map((row) => row.id));
  let i = 0;
  while (out.length < target && i < BOT_NAMES.length + 64) {
    const id = `demo-${i}`;
    if (!seen.has(id)) {
      seen.add(id);
      out.push({ id, name: BOT_NAMES[i % BOT_NAMES.length] ?? `Bot ${i + 1}` });
    }
    i += 1;
  }
  return out;
}

/** Zufalls-Ranking ohne Gleichstand (keine Stechen-Schleife im Demo). */
export function demoRanking(playerIds: string[], names: Map<string, string>): MatchScore[] {
  const n = playerIds.length;
  const cards = Array.from({ length: n }, (_, i) => n + 2 - i);
  // leichte Streuung, Reihenfolge bleibt eindeutig
  for (let i = cards.length - 1; i > 0; i -= 1) {
    if (Math.random() < 0.35) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = cards[i]!;
      cards[i] = cards[j]!;
      cards[j] = tmp;
    }
  }
  // Eindeutigkeit erzwingen: cards absteigend unique machen
  const sortedIdx = cards
    .map((c, i) => ({ c, i }))
    .sort((a, b) => b.c - a.c || a.i - b.i);
  const unique = new Array<number>(n);
  sortedIdx.forEach((row, rank) => {
    unique[row.i] = n + 5 - rank;
  });
  return playerIds.map((id, i) => ({
    id,
    name: names.get(id) ?? id,
    cards: unique[i] ?? n - i,
    quiz: Math.floor(Math.random() * 5),
    misses: Math.floor(Math.random() * 3),
  }));
}

export type DemoStep = {
  tournament: Tournament;
  /** true wenn gerade eine Begegnung abgeschlossen wurde */
  advanced: boolean;
};

/**
 * Ein Schritt: offene Byes, Batch starten, alle live-Matches mit Demo-Ranking beenden.
 * Solange status !== done und es noch Arbeit gibt, advanced = true.
 */
export function stepDemoTournament(t: Tournament, parallel: boolean): DemoStep {
  let next = skipByes(t);
  if (next.status === "done") return { tournament: next, advanced: false };

  next = startBatch(next, parallel);
  next = skipByes(next);
  if (next.status === "done") return { tournament: next, advanced: true };

  const live = liveMatches(next).filter((row) => !row.bye);
  if (!live.length) {
    // nur Byes / nichts zu spielen – nochmal Byes, sonst stecken
    const after = skipByes(next);
    return { tournament: after, advanced: after.rev !== next.rev || after.status !== next.status };
  }

  const names = new Map(next.players.map((row) => [row.id, row.name]));
  for (const match of live) {
    if (match.playerIds.length < 2) {
      next = applyBye(next, match.id);
      continue;
    }
    const ranking = demoRanking(match.playerIds, names);
    next = completeMatch(next, match.id, ranking);
  }
  next = skipByes(next);
  return { tournament: next, advanced: true };
}

/**
 * Kompletten Turnierablauf simulieren (Gruppen + K.o. bis championId).
 * Guard gegen Endlosschleifen.
 */
export function simulateFullTournament(
  players: CupPlayer[],
  opts: { groupPref?: CupGroupSize; qualify?: CupQualify; parallel?: boolean } = {},
): Tournament {
  let t = createTournament(players, {
    groupPref: opts.groupPref,
    qualify: opts.qualify,
  });
  const parallel = Boolean(opts.parallel);
  for (let guard = 0; guard < 256; guard += 1) {
    if (t.status === "done") return t;
    const step = stepDemoTournament(t, parallel);
    t = step.tournament;
    if (!step.advanced) break;
  }
  return t;
}
