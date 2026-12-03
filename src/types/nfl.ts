export type GameState = "pre" | "in" | "post" | string;

export interface TeamInfo {
  id: string;
  name: string;
  shortName: string;
  abbr: string;
  logo?: string;
  score: number;
  records: string;
  isFavored: boolean;
  defaultSpread: number;
}

export interface GameSituation {
  possessionTeamId?: string;
  downDistanceText?: string;
  isRedZone?: boolean;
  lastPlay?: string;
}

export interface Game {
  id: string;
  date: string;
  shortName: string;
  broadcast: string;
  state: GameState;
  statusDetail: string;
  isLive: boolean;
  isFinal: boolean;
  home: TeamInfo;
  away: TeamInfo;
  situation: GameSituation | null;
}

export type PicksMap = Record<string, string | null>;
export type SpreadsMap = Record<string, number>;

export interface PickemStorageData {
  picks: PicksMap;
  spreads: SpreadsMap;
  atsMode: boolean;
}

export interface RecordEvaluation {
  won: number;
  loss: number;
  winning: number;
  losing: number;
  unplayed: number;
}

export type PickOutcome =
  | "none"
  | "locked"
  | "won"
  | "lost"
  | "push"
  | "covering"
  | "losing"
  | "tied_ats";

export type GameFilter =
  | "all"
  | "live"
  | "won_winning"
  | "loss_losing"
  | "my_picks";

export interface FilterCounts {
  all: number;
  live: number;
  won_winning: number;
  loss_losing: number;
  my_picks: number;
}
