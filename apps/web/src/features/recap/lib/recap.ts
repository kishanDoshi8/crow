import { findNemesis } from "@/features/profile";
import type { MissedWeek, MyWeeklyRecap, RecapMilestone, RecapOption, RecapResult, Rival, TopCrow, TopUp, WeekAwards } from "@/shared/lib/api";
import { ordinal } from "@/shared/lib/utils";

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

// "Maya", "Maya and Jon", "Maya, Jon and 3 others".
function names(list: string[], max = 2) {
	if (list.length <= max) return list.join(" and ");
	const rest = list.length - max;
	return `${list.slice(0, max).join(", ")} and ${rest} ${rest === 1 ? "other" : "others"}`;
}

// The player to chase in each series, from the recap's standings.
export type RivalBySeries = Map<string, { username: string; ahead: boolean }>;

// One short line under a result that tells its story, the most telling one
// that applies. Friends by name beat counts; never names who else missed.
// `countsShown`: the card already shows how many picked what (the split), so
// leave counts out and stick to names.
export function storyLine(result: RecapResult, rivals?: RivalBySeries, countsShown = false): string | null {
	const others = result.others ?? [];
	if (result.status !== "revealed") return null;

	if (isCalled(result)) {
		if (others.length === 0) return null;
		const withMe = others.filter((other) => other.same).map((other) => other.username);
		if (withMe.length === 0 && others.length >= 2) return "Nobody else saw it coming.";
		if (withMe.length === others.length && others.length >= 2) return "Everyone called it.";
		// The player you're chasing (or who's chasing you) went the other way.
		const rival = result.series_id ? rivals?.get(result.series_id) : undefined;
		if (rival && others.some((other) => other.username === rival.username && !other.same)) {
			return `${rival.username} went the other way.`;
		}
		if (withMe.length > 0) return `You and ${names(withMe)} called it.`;
		return null;
	}

	const sawIt = others.filter((other) => other.called).map((other) => other.username);
	const alsoMissed = others.filter((other) => other.same).length;
	if (sawIt.length === 1) return `${sawIt[0]} saw it coming.`;
	if (!countsShown && alsoMissed >= 2 && alsoMissed >= sawIt.length) {
		return `You and ${alsoMissed} others picked ${result.my_pick}.`;
	}
	if (sawIt.length > 0) return `${names(sawIt)} saw it coming.`;
	return null;
}

// The playful line under the points. A few of each, so a run of cards
// doesn't say the same thing twice. Puns only from VOICE.md's lexicon.
const FLAVOUR: Record<Exclude<RecapOutcome, "neutral">, string[]> = {
	bigWin: [
		"Bold pick. Crow about it.",
		"Against the crowd, and right.",
		"Nobody's forgetting that one.",
		"That one's going in the group chat.",
	],
	win: ["Spot on.", "Nailed it.", "Read it perfectly.", "You knew it.", "Smart pick."],
	loss: ["Time to eat crow.", "Not this time.", "Didn't go your way.", "Happens to the best of them."],
};

// `variant` counts up through the recap's wins and its misses separately, so
// neighbouring cards pick different lines.
export function flavourLine(outcome: RecapOutcome, variant: number): string | null {
	if (outcome === "neutral") return null;
	const pool = FLAVOUR[outcome];
	return pool[variant % pool.length];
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

// How many results the recap that opens by itself shows; the rest share one
// card. A replay of the week shows them all.
export const QUICK_CAP = 6;

// Your week in one series, for the card that closes Monday's recap.
export type WeekRecap = MyWeeklyRecap & { series_id: string; series_title: string };

// Last week's awards in one series, for the card before the top crow.
export type AwardsRecap = WeekAwards & { series_title: string };

// Last week in one series, for a player who sat it out.
export type MissedRecap = MissedWeek & { series_title: string; room_name: string };

// One step of the recap, before the summary.
export type RecapItem =
	| { kind: "result"; key: string; result: RecapResult; index: number; variant: number }
	| { kind: "rest"; key: string; results: RecapResult[] }
	| { kind: "topCrow"; key: string; crow: TopCrow }
	| { kind: "topUp"; key: string; topUps: TopUp[] }
	| { kind: "week"; key: string; week: WeekRecap }
	| { kind: "missed"; key: string; missed: MissedRecap }
	| { kind: "awards"; key: string; awards: AwardsRecap }
	| { kind: "calledOff"; key: string; results: RecapResult[] }
	| { kind: "streak"; key: string; roomName: string; streak: number }
	| { kind: "milestone"; key: string; milestone: RecapMilestone };

// How much a result is worth a card of its own: rare calls first, then the
// biggest swings either way.
function drama(result: RecapResult) {
	const called = isCalled(result);
	return (called && isRareCall(result) ? 100_000 : 0) + Math.abs(result.net) + (called ? 1 : 0);
}

// The `cap` most telling results, still in the order they were settled, and
// the ones left over.
export function pickTelling(settled: RecapResult[], cap: number) {
	if (settled.length <= cap) return { shown: settled, rest: [] as RecapResult[] };
	const keep = new Set(
		[...settled]
			.sort((a, b) => drama(b) - drama(a))
			.slice(0, cap)
			.map((result) => result.prediction_id),
	);
	return {
		shown: settled.filter((result) => keep.has(result.prediction_id)),
		rest: settled.filter((result) => !keep.has(result.prediction_id)),
	};
}

// The recap's running order, the same every time: the week's top-ups, the
// results (oldest first; past `cap`, only the most telling, the rest on one
// card), every called-off question together on one quiet card, a streak card
// where the run grew, milestones, then your week and the top crow.
// `seed` shifts which sub-lines come up, so each recap reads a bit different.
export function recapItems(
	results: RecapResult[],
	milestones: RecapMilestone[],
	seed = 0,
	topCrows: TopCrow[] = [],
	topUps: TopUp[] = [],
	{
		cap = Infinity,
		weeks = [],
		missed = [],
		awards = [],
	}: { cap?: number; weeks?: WeekRecap[]; missed?: MissedRecap[]; awards?: AwardsRecap[] } = {},
): RecapItem[] {
	const settled = results.filter((result) => result.status === "revealed");
	const calledOff = results.filter((result) => result.status !== "revealed");
	const { shown, rest } = pickTelling(settled, cap);
	let wins = seed;
	let misses = seed;
	const items: RecapItem[] = [];
	// The week's top-ups open the recap, all on one card.
	if (topUps.length > 0) items.push({ kind: "topUp", key: "topUp", topUps });
	shown.forEach((result, index) =>
		items.push({
			kind: "result",
			key: `r:${result.prediction_id}`,
			result,
			index,
			variant: isCalled(result) ? wins++ : misses++,
		}),
	);
	if (rest.length > 0) items.push({ kind: "rest", key: "rest", results: rest });
	if (calledOff.length > 0) {
		items.push({ kind: "calledOff", key: "calledOff", results: calledOff });
	}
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
	// Your week (or, if you sat it out, what you missed), last week's awards
	// and the top crow close the recap.
	const satOut = new Set(missed.map((entry) => entry.series_id));
	for (const entry of missed) {
		items.push({ kind: "missed", key: `x:${entry.series_id}:${entry.week_key}`, missed: entry });
	}
	for (const week of weeks) {
		if (satOut.has(week.series_id)) continue;
		items.push({ kind: "week", key: `w:${week.series_id}:${week.week_key}`, week });
	}
	// Last week's awards, then the top crow to finish.
	for (const entry of awards) {
		if (entry.awards.length === 0) continue;
		items.push({ kind: "awards", key: `a:${entry.series_id}:${entry.week_key}`, awards: entry });
	}
	for (const crow of topCrows) {
		items.push({ kind: "topCrow", key: topCrowKey(crow), crow });
	}
	return items;
}

// What's waiting in one room: results and milestones not seen yet, and this
// week's top-ups and top crow not celebrated on this device.
export type RoomRecap = {
	roomId: string;
	roomCode: string;
	roomName: string;
	results: RecapResult[];
	milestones: RecapMilestone[];
	topCrows: TopCrow[];
	topUps: TopUp[];
	// When the newest thing in it happened, to pick between rooms.
	latest: string;
};

export function recapCount(recap: Pick<RoomRecap, "results" | "milestones" | "topCrows" | "topUps">) {
	return recap.results.length + recap.milestones.length + recap.topCrows.length + recap.topUps.length;
}

// Everything waiting, one recap per room, the busiest room first.
export function groupByRoom(
	results: RecapResult[],
	milestones: RecapMilestone[],
	topCrows: TopCrow[],
	topUps: TopUp[],
): RoomRecap[] {
	const rooms = new Map<string, RoomRecap>();
	const room = (code: string, id: string, name: string) => {
		let entry = rooms.get(code);
		if (!entry) {
			entry = { roomId: id, roomCode: code, roomName: name, results: [], milestones: [], topCrows: [], topUps: [], latest: "" };
			rooms.set(code, entry);
		}
		if (!entry.roomId && id) entry.roomId = id;
		return entry;
	};
	const touch = (entry: RoomRecap, at: string | null | undefined) => {
		if (at && at > entry.latest) entry.latest = at;
	};
	for (const row of results) {
		const entry = room(row.room_code, row.room_id, row.room_name);
		entry.results.push(row);
		touch(entry, row.resolved_at);
	}
	for (const row of milestones) {
		const entry = room(row.room_code, row.room_id, row.room_name);
		entry.milestones.push(row);
		touch(entry, row.achieved_at);
	}
	for (const row of topUps) {
		const entry = room(row.room_code, "", row.room_name);
		entry.topUps.push(row);
		touch(entry, row.paid_at);
	}
	for (const row of topCrows) {
		room(row.room_code, row.room_id, row.room_name).topCrows.push(row);
	}
	return [...rooms.values()].sort(
		(a, b) => b.results.length - a.results.length || recapCount(b) - recapCount(a) || b.latest.localeCompare(a.latest),
	);
}

// A top-up is celebrated once per series and week, on this device.
function topUpKey(topUp: TopUp) {
	return `topUpSeen:${topUp.series_id}:${topUp.week_key}`;
}

export function isTopUpSeen(topUp: TopUp) {
	try {
		return localStorage.getItem(topUpKey(topUp)) !== null;
	} catch {
		return false;
	}
}

export function markTopUpsSeen(topUps: TopUp[]) {
	try {
		for (const topUp of topUps) localStorage.setItem(topUpKey(topUp), "1");
	} catch {
		// Storage full or blocked: it shows again next time, no harm.
	}
}

// A top crow is celebrated once per series and week, on this device.
function topCrowKey(crow: TopCrow) {
	return `topCrowSeen:${crow.series_id}:${crow.week_key}`;
}

export function isTopCrowSeen(crow: TopCrow) {
	try {
		return localStorage.getItem(topCrowKey(crow)) !== null;
	} catch {
		return false;
	}
}

export function markTopCrowsSeen(crows: TopCrow[]) {
	try {
		for (const crow of crows) localStorage.setItem(topCrowKey(crow), "1");
	} catch {
		// Storage full or blocked: it shows again next time, no harm.
	}
}

// "Up to 2nd", "Down to 4th", "Now ranked 3rd": how your place in a series
// moved across the recap. Null when it didn't move.
export type PlaceMove = { from: number | null; to: number; seriesTitle: string };

export function placeMoveLine(move: PlaceMove) {
	if (move.from === null) return `Now ranked ${ordinal(move.to)}`;
	return `${move.to < move.from ? "Up" : "Down"} to ${ordinal(move.to)}`;
}

// The most options a recap card lists; past that the rest share one "Other
// options" row. Your pick and the winner always get their own row.
const SPLIT_MAX = 4;

export type SplitRow = RecapOption & { key: string; share: number };

// The options to show under a result, in the question's order, with each
// one's share of the picks. Null when there's nothing to split (no options,
// or nobody else picked: a bar at 100% says nothing).
export function splitRows(result: RecapResult): SplitRow[] | null {
	const split = result.split ?? [];
	const total = split.reduce((sum, option) => sum + option.picks, 0);
	if (split.length < 2 || total < 2) return null;
	const rows = split.map((option, index) => ({ ...option, key: `o:${index}`, share: option.picks / total }));
	if (rows.length <= SPLIT_MAX) return rows;

	// Keep your pick, the winner, then the most picked, up to SPLIT_MAX - 1.
	const keep = new Set(rows.filter((row) => row.mine || row.won).map((row) => row.key));
	for (const row of [...rows].sort((a, b) => b.picks - a.picks)) {
		if (keep.size >= SPLIT_MAX - 1) break;
		keep.add(row.key);
	}
	const rest = rows.filter((row) => !keep.has(row.key));
	const picks = rest.reduce((sum, row) => sum + row.picks, 0);
	return [
		...rows.filter((row) => keep.has(row.key)),
		{ key: "other", label: "Other options", picks, mine: false, won: false, share: picks / total },
	];
}

// "62%", or a count in a small group, where percentages look odd ("2 of 3").
export function shareLabel(row: SplitRow, total: number) {
	return total <= 3 ? `${row.picks} of ${total}` : `${Math.round(row.share * 100)}%`;
}

// At most this many head-to-head lines in one recap.
const RIVALRY_LINES = 2;

// Where a result changed a head to head (one of you called it, the other
// didn't), a line with the record as it stands now: "That's 5–4 to you
// against Maya". Your nemesis first, then the player you're chasing in each
// series; each on the last card in the recap where you split, by step.
export function rivalryLines(
	items: readonly RecapItem[],
	records: readonly Rival[],
	chase?: RivalBySeries,
): Map<number, string> {
	const lines = new Map<number, string>();
	if (records.length === 0) return lines;
	const nemesis = findNemesis(records);
	const names = [
		...(nemesis ? [nemesis.username] : []),
		...[...(chase?.values() ?? [])].map((rival) => rival.username),
	];
	const seen = new Set<string>();
	for (const username of names) {
		if (lines.size >= RIVALRY_LINES || seen.has(username)) continue;
		seen.add(username);
		const record = records.find((row) => row.username === username);
		if (!record) continue;
		let step = -1;
		let youTook = false;
		items.forEach((entry, index) => {
			if (entry.kind !== "result" || entry.result.status !== "revealed") return;
			const other = entry.result.others?.find((row) => row.username === username);
			const called = isCalled(entry.result);
			if (other && other.called !== called && !lines.has(index)) {
				step = index;
				youTook = called;
			}
		});
		if (step < 0) continue;
		lines.set(step, rivalryLine(record, record.player_id === nemesis?.player_id, youTook));
	}
	return lines;
}

function rivalryLine(record: Rival, isNemesis: boolean, youTook: boolean) {
	const { username, you, them } = record;
	if (isNemesis) {
		return youTook
			? `One back on your nemesis. ${username} leads ${them}–${you}.`
			: `Your nemesis ${username} is up ${them}–${you}.`;
	}
	if (you > them) return `That's ${you}–${them} to you against ${username}.`;
	if (you < them) return `${username}'s up ${them}–${you} on you.`;
	return `All square with ${username} at ${you}–${them}.`;
}
