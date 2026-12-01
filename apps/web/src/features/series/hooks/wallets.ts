import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { getMySeriesWallets } from "@/shared/lib/api";
import { localStorageKeys, roomKeys } from "@/shared/constants/queryKeys";
import { useSeriesSelector } from "@/features/series/hooks/series";

// ============================================================
// Series wallets
// Points live per series, so balances are read per room and
// picked by series.
// ============================================================

export const useMySeriesWallets = (roomId?: string) => {
	return useQuery({
		queryKey: roomKeys.seriesWallets(roomId ?? ""),
		queryFn: () => getMySeriesWallets(roomId ?? ""),
		enabled: !!roomId,
	});
};

export const useSeriesWallet = (roomId?: string, seriesId?: string | null) => {
	const query = useMySeriesWallets(roomId);
	const wallet =
		query.data?.find((item) => item.series_id === seriesId) ?? null;

	return { ...query, wallet };
};

// ============================================================
// useCurrentSeries
// The series a player is looking at in a room. Shared by the
// header, dashboard, leaderboard, history and activities, and
// remembered per room on this device.
// ============================================================

const currentSeriesListeners = new Set<() => void>();

const currentSeriesStorageKey = (roomId: string) =>
	`${localStorageKeys.userPreference.currentSeries}.${roomId}`;

function readCurrentSeries(roomId?: string): string | null {
	if (!roomId) return null;
	try {
		return localStorage.getItem(currentSeriesStorageKey(roomId));
	} catch {
		return null;
	}
}

function writeCurrentSeries(roomId: string, seriesId: string | null) {
	try {
		if (seriesId) {
			localStorage.setItem(currentSeriesStorageKey(roomId), seriesId);
		} else {
			localStorage.removeItem(currentSeriesStorageKey(roomId));
		}
	} catch {
		// Storage can be unavailable (private mode); the choice then lasts for this session only.
	}
	currentSeriesListeners.forEach((listener) => listener());
}

function subscribeCurrentSeries(listener: () => void) {
	currentSeriesListeners.add(listener);
	return () => currentSeriesListeners.delete(listener);
}

export function useCurrentSeries(roomId?: string) {
	const storedSeriesId = useSyncExternalStore(subscribeCurrentSeries, () =>
		readCurrentSeries(roomId),
	);
	// Every non-archived series, active ones first.
	const { data, isPending } = useSeriesSelector(roomId, "all");
	const seriesOptions = data?.series ?? [];

	const currentSeries =
		seriesOptions.find((series) => series.id === storedSeriesId) ??
		// Nothing picked yet (e.g. just joined): the series that has been
		// running longest. A newer one is offered by the new-series banner.
		oldestActive(seriesOptions) ??
		// Nothing running: the series that finished last, with its final
		// standings, rather than one that hasn't started yet or an old one.
		latestCompleted(seriesOptions) ??
		seriesOptions[0] ??
		null;

	const setCurrentSeriesId = useCallback(
		(seriesId: string | null) => {
			if (roomId) writeCurrentSeries(roomId, seriesId);
		},
		[roomId],
	);

	return {
		currentSeries,
		currentSeriesId: currentSeries?.id ?? null,
		setCurrentSeriesId,
		seriesOptions,
		hasActiveSeries: seriesOptions.some((series) => series.status === "active"),
		isPending,
	};
}

function oldestActive<T extends { status: string; started_at?: string | null; created_at?: string | null }>(
	seriesOptions: T[],
): T | undefined {
	let oldest: T | undefined;
	for (const series of seriesOptions) {
		if (series.status !== "active") continue;
		const start = series.started_at ?? series.created_at ?? "";
		const oldestStart = oldest ? (oldest.started_at ?? oldest.created_at ?? "") : null;
		if (oldestStart === null || start < oldestStart) oldest = series;
	}
	return oldest;
}

// The series that finished most recently, if any has. Sorted by when it
// finished, not when it started: series can overlap.
function latestCompleted<T extends { status: string; completed_at?: string | null }>(
	seriesOptions: T[],
): T | undefined {
	let latest: T | undefined;
	for (const series of seriesOptions) {
		if (series.status !== "completed" || !series.completed_at) continue;
		if (!latest?.completed_at || series.completed_at > latest.completed_at) latest = series;
	}
	return latest;
}

// ============================================================
// useNewSeriesNotice
// A series that started since this player last opened the room,
// while they're looking at another one. They switch to it or
// dismiss it; either way it isn't offered again. Remembered per
// room on this device, like the current series.
// ============================================================

const knownSeriesStorageKey = (roomId: string) =>
	`${localStorageKeys.userPreference.knownSeries}.${roomId}`;

function readKnownSeries(roomId: string): string[] | null {
	try {
		const raw = localStorage.getItem(knownSeriesStorageKey(roomId));
		const parsed: unknown = raw ? JSON.parse(raw) : null;
		return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : null;
	} catch {
		return null;
	}
}

function writeKnownSeries(roomId: string, seriesIds: string[]) {
	try {
		localStorage.setItem(knownSeriesStorageKey(roomId), JSON.stringify(seriesIds));
	} catch {
		// No storage: the banner may show again next visit, which is harmless.
	}
	currentSeriesListeners.forEach((listener) => listener());
}

export function useNewSeriesNotice(roomId?: string) {
	const { currentSeriesId, seriesOptions, setCurrentSeriesId, isPending } =
		useCurrentSeries(roomId);
	const knownRaw = useSyncExternalStore(subscribeCurrentSeries, () => {
		if (!roomId) return "";
		try {
			return localStorage.getItem(knownSeriesStorageKey(roomId)) ?? "";
		} catch {
			return "";
		}
	});

	// A stable stand-in for seriesOptions, which is a new array each render.
	const optionsKey = seriesOptions.map((series) => `${series.id}:${series.status}`).join(",");

	useEffect(() => {
		if (!roomId || isPending || seriesOptions.length === 0) return;
		const known = readKnownSeries(roomId);
		if (known === null) {
			// First visit on this device: everything here is already "seen".
			writeKnownSeries(roomId, seriesOptions.map((series) => series.id));
			return;
		}
		// Whatever they're looking at, and anything not running, needs no notice.
		const quiet = seriesOptions
			.filter((series) => series.id === currentSeriesId || series.status !== "active")
			.map((series) => series.id)
			.filter((id) => !known.includes(id));
		if (quiet.length > 0) writeKnownSeries(roomId, [...known, ...quiet]);
	}, [roomId, isPending, optionsKey, currentSeriesId, knownRaw]);

	const known = roomId && knownRaw ? (readKnownSeries(roomId) ?? []) : null;
	const newSeries =
		known === null
			? null
			: (seriesOptions
					.filter(
						(series) =>
							series.status === "active" &&
							series.id !== currentSeriesId &&
							!known.includes(series.id),
					)
					.sort((a, b) =>
						(b.started_at ?? b.created_at ?? "").localeCompare(a.started_at ?? a.created_at ?? ""),
					)[0] ?? null);

	const dismiss = useCallback(() => {
		if (!roomId || !newSeries) return;
		writeKnownSeries(roomId, [...(readKnownSeries(roomId) ?? []), newSeries.id]);
	}, [roomId, newSeries]);

	const switchTo = useCallback(() => {
		if (!newSeries) return;
		dismiss();
		setCurrentSeriesId(newSeries.id);
	}, [dismiss, newSeries, setCurrentSeriesId]);

	return { newSeries, switchTo, dismiss };
}
