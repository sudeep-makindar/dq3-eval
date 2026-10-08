export type Team = { id: string; name: string; track: string; venue: string; size: number };
export type Member = { teamId: string; name: string; role: string; reg: string; email: string; phone: string; college: string };
export type Round1 = { teamId: string; c: (number | null)[]; total: number | null; ppt: string };
export type Track = { code: string; title: string; pdf: string };
export type Criterion = { track: string; no: number; title: string; desc: string; weight: number; kind: string };
/** venue = the panel's room, e.g. "AB3 201". teams = its queue, in presenting order. */
export type Panel = { id: string; name: string; venue: string; open: boolean; teams: string[]; password: string; paused: boolean; hidden: boolean; note: string };
export type Link = { teamId: string; label: string; url: string };
export type Score = { id?: number; ts: string; panel: string; evaluator: string; teamId: string; c: number[]; total: number; remarks: string };
export type QueueEvent = { ts: string; panel: string; teamId: string; action: 'ABSENT' | 'RETURN'; by: string };

/** Everything the app reads, fetched in one go from the sheet (or the local JSON file). */
export type Snapshot = {
  teams: Team[];
  members: Member[];
  r1: Round1[];
  tracks: Track[];
  criteria: Criterion[];
  panels: Panel[];
  links: Link[];
  scores: Score[];
  events: QueueEvent[];
  roomNotes: Record<string, string>; // room → board message
};

export type TeamStatus = 'current' | 'next' | 'waiting' | 'absent' | 'noshow' | 'done';
