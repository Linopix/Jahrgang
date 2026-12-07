import assert from "node:assert/strict";
import { test } from "node:test";
import { padDemoPlayers, simulateFullTournament, stepDemoTournament } from "./demo.ts";
import { createTournament, liveMatches } from "./engine.ts";

function people(n: number) {
  return Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `S${i}` }));
}

test("padDemoPlayers fills to DEMO_FILL without duplicating real ids", () => {
  const real = people(3);
  const padded = padDemoPlayers(real, 16);
  assert.equal(padded.length, 16);
  assert.equal(padded[0]?.id, "p0");
  assert.ok(padded.some((row) => row.id.startsWith("demo-")));
  const ids = new Set(padded.map((row) => row.id));
  assert.equal(ids.size, 16);
});

test("simulateFullTournament with 20 players reaches done with champion", () => {
  const t = simulateFullTournament(people(20), { parallel: true });
  assert.equal(t.status, "done");
  assert.ok(t.championId);
  assert.ok(t.players.some((row) => row.id === t.championId));
  assert.ok(t.matches.every((row) => row.status === "done" || row.bye));
});

test("simulateFullTournament sequential with 8 players", () => {
  const t = simulateFullTournament(people(8), { parallel: false });
  assert.equal(t.status, "done");
  assert.ok(t.championId);
});

test("stepDemoTournament advances at least once from fresh groups", () => {
  let t = createTournament(people(8), { shuffle: (items) => items.slice() });
  const step = stepDemoTournament(t, true);
  assert.ok(step.advanced);
  assert.ok(step.tournament.rev > t.rev);
  const groupDone = step.tournament.matches.filter((row) => row.kind === "group" && row.status === "done");
  assert.ok(groupDone.length >= 1);
});

test("liveMatches empty after full simulate", () => {
  const t = simulateFullTournament(people(6), { parallel: true });
  assert.deepEqual(liveMatches(t), []);
});
