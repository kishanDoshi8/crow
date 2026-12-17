import type { RecapMilestone, RecapResult } from "@/shared/lib/api";

export type RecapOutcome = "bigWin" | "win" | "loss" | "neutral";

// A call few others made: at least 3 picked and no more than a third agreed,
// or it paid back three times what went in.
function isRareCall(result: RecapResult) {
	const lonely = result.pickers >= 3 && result.same_pick / result.pickers <= 1 / 3;
	const big = result.amount > 0 && result.payout >= result.amount * 3;
	return lonely || big;
}

// Whether your pick was the winner. Decided from the pick, not the points:
// when everyone called it, a right pick can come back with +0.
export function isCalled(result: RecapResult) {
	return result.status === "revealed" && result.winning_label === result.my_pick;
}

export function outcomeOf(result: RecapResult): RecapOutcome {
	if (result.status === "no_result") return "neutral";
	if (!isCalled(result)) return "loss";
	return result.net > 0 && isRareCall(result) ? "bigWin" : "win";
}

// "Only you called it, out of 9", "4 of 9 called it", "Everyone called
// it". Null when there's nobody to compare with.
export function calledLine(result: RecapResult) {
	if (result.pickers < 2) return null;
	if (result.same_pick >= result.pickers) return "Everyone called it.";
	if (result.same_pick === 1) return `Only you called it, out of ${result.pickers}`;
	return `${result.same_pick} of ${result.pickers} called it`;
}

export type RecapSummary = {
	net: number;
	called: number;
	settled: number;
	best: RecapResult | null;
	rooms: Array<{ id: string; code: string; name: string; net: number; called: number; settled: number }>;
};

export function summarize(results: RecapResult[]): RecapSummary {
	const rooms = new Map<string, RecapSummary["rooms"][number]>();
	let best: RecapResult | null = null;
	let net = 0;
	let called = 0;
	let settled = 0;

	for (const result of results) {
		const room = rooms.get(result.room_id) ?? {
			id: result.room_id,
			code: result.room_code,
			name: result.room_name,
			net: 0,
			called: 0,
			settled: 0,
		};
		room.net += result.net;
		net += result.net;
		if (result.status === "revealed") {
			room.settled += 1;
			settled += 1;
			if (isCalled(result)) {
				room.called += 1;
				called += 1;
				if (result.net > 0 && (!best || result.net > best.net)) best = result;
			}
		}
		rooms.set(result.room_id, room);
	}

	return { net, called, settled, best, rooms: [...rooms.values()] };
}

// A run worth calling out: 3 or more called in a row.
export const STREAK_MIN = 3;

// One step of the recap, before the summary.
export type RecapItem =
	| { kind: "result"; key: string; result: RecapResult }
	| { kind: "streak"; key: string; roomName: string; streak: number }
	| { kind: "milestone"; key: string; milestone: RecapMilestone };

// Results first (oldest first), then a streak card for each room where the
// run grew in these results, then milestones.
export function recapItems(results: RecapResult[], milestones: RecapMilestone[]): RecapItem[] {
	const items: RecapItem[] = results.map((result) => ({
		kind: "result",
		key: `r:${result.prediction_id}`,
		result,
	}));
	const streaks = new Map<string, { roomName: string; streak: number }>();
	for (const result of results) {
		if (result.room_streak >= STREAK_MIN && isCalled(result)) {
			streaks.set(result.room_id, { roomName: result.room_name, streak: result.room_streak });
		}
	}
	for (const [roomId, streak] of streaks) {
		items.push({ kind: "streak", key: `s:${roomId}`, ...streak });
	}
	for (const milestone of milestones) {
		items.push({ kind: "milestone", key: `m:${milestone.id}`, milestone });
	}
	return items;
}
