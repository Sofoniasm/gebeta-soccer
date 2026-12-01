/**
 * "Top ten" on the home page: the biggest upcoming matches first. Pure, so it is unit-tested.
 * The weight is the competition; a very well known club adds to it.
 */
const COMPETITION_WEIGHT: [RegExp, number][] = [
  [/champions league/i, 100],
  [/premier league/i, 80],
  [/primera division|la liga/i, 76],
  [/europa league/i, 70],
  [/serie a(?!.*brasil)/i, 68],
  [/bundesliga/i, 66],
  [/ligue 1/i, 58],
];

const BIG_CLUBS =
  /arsenal|chelsea|liverpool|manchester|man united|man city|tottenham|real madrid|barcelona|atl[eé]tico|bayern|dortmund|juventus|inter(?!nacional)|ac milan|^milan|napoli|roma|paris saint|psg/i;

export interface TopMatch {
  home_team: string;
  away_team: string;
  kickoff_at: string;
  competition: string | null;
}

export function matchWeight(m: TopMatch): number {
  const name = m.competition ?? "";
  // "Campeonato Brasileiro Série A" is not the Italian Serie A
  const league = /brasil/i.test(name) ? 30 : (COMPETITION_WEIGHT.find(([re]) => re.test(name))?.[1] ?? 40);
  return league + (BIG_CLUBS.test(m.home_team) ? 15 : 0) + (BIG_CLUBS.test(m.away_team) ? 15 : 0);
}

/** The `n` heaviest matches, shown in kickoff order. */
export function pickTopMatches<T extends TopMatch>(list: T[], n = 10): T[] {
  return [...list]
    .sort((a, b) => matchWeight(b) - matchWeight(a) || a.kickoff_at.localeCompare(b.kickoff_at))
    .slice(0, n)
    .sort((a, b) => a.kickoff_at.localeCompare(b.kickoff_at));
}
