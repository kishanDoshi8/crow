import { useEffect, useMemo, useState } from "react";
import { localStorageKeys } from "@/shared/constants/queryKeys";
import { haptic } from "@/shared/lib/effects";
import type { RankedEntry } from "@/features/leaderboard/lib/standings";

type SeenRow = { id: string; rank: number; net: number };

// Your place moving: from and to (1 is top).
export type RankMove = { from: number; to: number };

// How long the old order shows before everyone slides to their new place.
const REPLAY_MS = 700;

// Series already replayed this app session (module-level so a remount, or
// React's dev double effects, doesn't replay it again).
const replayedThisSession = new Set<string>();

function storageKey(seriesId: string) {
	return `${localStorageKeys.userPreference.standingsSeen}:${seriesId}`;
}

function readSeen(seriesId: string): SeenRow[] | null {
	try {
		const raw = localStorage.getItem(storageKey(seriesId));
		return raw ? (JSON.parse(raw) as SeenRow[]) : null;
	} catch {
		return null;
	}
}

function saveSeen(seriesId: string, rows: SeenRow[]) {
	try {
		localStorage.setItem(storageKey(seriesId), JSON.stringify(rows));
	} catch {
		// Storage full or private mode: next visit just won't replay.
	}
}

// Replays how the standings moved since this player last looked. The table
// first shows the order they saw last time (with those places and points),
// then every row slides to where it is now. Also reports their own move,
// for a line above the table, and buzzes. Changes while the page is open
// (a result lands) slide straight away and report the move the same way.
export type RankReplay = ReturnType<typeof useRankReplay>;

export function useRankReplay(
	seriesId: string | null | undefined,
	ranked: RankedEntry[],
	currentPlayerId: string,
) {
	const [replay, setReplay] = useState<SeenRow[] | null>(null);
	const [move, setMove] = useState<RankMove | null>(null);

	const current = useMemo<SeenRow[]>(
		() => ranked.map((entry) => ({ id: entry.player_id, rank: entry.rank, net: entry.net_profit })),
		[ranked],
	);
	const signature = current.map((row) => `${row.id}:${row.rank}:${row.net}`).join("|");

	useEffect(() => {
		// Wait for the player too: without them their move can't be worked out.
		if (!seriesId || !currentPlayerId || current.length === 0) return;
		const previous = readSeen(seriesId);
		saveSeen(seriesId, current);
		const firstLook = !replayedThisSession.has(seriesId);
		replayedThisSession.add(seriesId);
		if (!previous) return;
		const before = previous.find((row) => row.id === currentPlayerId);
		const now = current.find((row) => row.id === currentPlayerId);
		const changed = previous.map((row) => `${row.id}:${row.rank}:${row.net}`).join("|") !== signature;

		// First look at this series this visit: replay from the saved order.
		if (firstLook && changed) setReplay(previous);
		if (before && now && before.rank !== now.rank) {
			setMove({ from: before.rank, to: now.rank });
		}
		// `current` follows `signature`, so the signature is the dependency.
	}, [seriesId, signature, currentPlayerId]);

	// End the replay: everyone slides into place, and the move is felt.
	useEffect(() => {
		if (!replay) return;
		const timer = window.setTimeout(() => setReplay(null), REPLAY_MS);
		return () => window.clearTimeout(timer);
	}, [replay]);

	useEffect(() => {
		if (!move || replay) return;
		haptic(move.to < move.from ? (move.to === 1 ? "bigWin" : "win") : "tap");
	}, [move, replay]);

	// During the replay: the rows in their old order, with their old places
	// and points. Players new to the table wait at the bottom.
	const shown = useMemo(() => {
		if (!replay) return ranked;
		const seen = new Map(replay.map((row, index) => [row.id, { ...row, index }]));
		return [...ranked]
			.map((entry) => {
				const old = seen.get(entry.player_id);
				return old ? { ...entry, rank: old.rank, net_profit: old.net, _order: old.index } : { ...entry, _order: Infinity };
			})
			.sort((a, b) => a._order - b._order);
	}, [ranked, replay]);

	return {
		shown,
		replaying: !!replay,
		move: replay ? null : move,
		dismissMove: () => setMove(null),
	};
}
