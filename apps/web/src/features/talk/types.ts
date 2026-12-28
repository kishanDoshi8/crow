import type { ReactionKey } from "./reactions";

export type TalkStage = "open" | "locked" | "result" | "void";

export type TalkPost = {
	id: string;
	player_id: string;
	username: string;
	kind: "phrase";
	text: string;
	created_at: string;
	// Once the result is in, a squawk from before it: did it age well (the
	// poster called it) or badly? Null otherwise, and for people without a pick.
	receipt: "aged_well" | "aged_badly" | null;
};

// Who a phrase is for: everyone; once picks lock, those alone on their pick,
// with the crowd, or without a pick; once revealed, those who called it,
// called it alone, or missed it.
export type TalkAudience = "any" | "winner" | "loser" | "alone" | "crowd" | "sideline" | "called_alone";

export type TalkPhrase = {
	id: number;
	text: string;
	audience: TalkAudience;
	// The caller has already posted it on this prediction.
	posted: boolean;
};

// Everything the Room talk section shows for one prediction.
export type PredictionTalk = {
	stage: TalkStage;
	audience: "winner" | "loser" | null;
	// Every audience the caller is in right now ("any" included).
	audiences: TalkAudience[];
	// Squawks per person per stage.
	post_limit: number;
	my_reaction: ReactionKey | null;
	reactions: Array<{ reaction: ReactionKey; count: number }>;
	// The caller's squawks at this stage.
	my_post_count: number;
	posts: TalkPost[];
	phrases: TalkPhrase[];
};
