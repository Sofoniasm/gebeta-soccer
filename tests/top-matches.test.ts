import { test } from "node:test";
import assert from "node:assert/strict";
import { matchWeight, pickTopMatches } from "@/lib/top-matches";

const m = (home: string, away: string, competition: string, kickoff: string) => ({ home_team: home, away_team: away, competition, kickoff_at: kickoff });

test("a Champions League giant outweighs a small Brazilian game", () => {
  assert.ok(
    matchWeight(m("Real Madrid", "Bayern", "UEFA Champions League", "")) >
      matchWeight(m("Santos", "Internacional", "Campeonato Brasileiro Série A", "")),
  );
  assert.ok(matchWeight(m("Parma", "Lecce", "Serie A", "")) > matchWeight(m("Santos", "Gremio", "Campeonato Brasileiro Série A", "")));
});

test("the heaviest matches are picked and shown in kickoff order", () => {
  const list = [
    m("Santos", "Gremio", "Campeonato Brasileiro Série A", "2026-12-01T01:00:00Z"),
    m("Liverpool", "Arsenal", "Premier League", "2026-12-03T15:00:00Z"),
    m("Parma", "Lecce", "Serie A", "2026-12-02T15:00:00Z"),
  ];
  assert.deepEqual(pickTopMatches(list, 2).map((x) => x.home_team), ["Parma", "Liverpool"]);
});
