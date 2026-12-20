import { AnimatePresence, m } from "framer-motion";
import { CrowLoader } from "@/shared/ui";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useLocation, useNavigate } from "react-router-dom";
import {
	getMyRecapStandings,
	getMyResultsRecap,
	getMyRivals,
	getMyTopCrows,
	getMyTopUps,
	getMyUnseenMilestones,
	getMyMissedWeek,
	getMyWeeklyRecap,
	getSeriesWeekAwards,
	getSeriesWeeklyRecap,
	type RecapMilestone,
	type RecapResult,
	type RecapStanding,
	type Rival,
	type TopCrow,
	type TopUp,
} from "@/shared/lib/api";
import { profileKeys, recapStandingsKey, roomKeys } from "@/shared/constants/queryKeys";
import { ShareWeeklySheet } from "@/features/share";
import { useEffectSetting } from "@/shared/lib/effects";
import {
	useMarkBookendsSeen,
	useMarkShown,
	useResultsRecap,
	useTopCrows,
	useTopUps,
	useUnseenMilestones,
} from "@/features/recap/hooks/recap";
import {
	groupByRoom,
	isTopCrowSeen,
	isTopUpSeen,
	markTopCrowsSeen,
	markTopUpsSeen,
	QUICK_CAP,
	type RecapItem,
	type RoomRecap,
	type AwardsRecap,
	type MissedRecap,
	type WeekRecap,
} from "@/features/recap/lib/recap";
import type { LiveCard } from "@/features/recap/components/LiveCards";

// The recap's animations load only when there's something to show.
const loadOverlay = () => import("@/features/recap/components/RecapOverlay");
const RecapOverlay = lazy(loadOverlay);
const LiveCards = lazy(() =>
	import("@/features/recap/components/LiveCards").then((module) => ({ default: module.LiveCards })),
);

// Coming back to the app after this long counts as opening it again.
const AWAY_MS = 10 * 60 * 1000;
// This many new at once is worth the full recap rather than cards.
const RECAP_AT = 3;
// Cards on screen at once; older ones make way.
const MAX_CARDS = 3;

// Pages where a full-screen recap or a card would get in the way.
const QUIET_PAGE = /^\/(?:create-player|admin|account|settings)(?:\/|$)|^\/rooms\/[^/]+\/join(?:\/|$)/;
const PREDICTION_PAGE = /^\/rooms\/[^/]+\/predictions\/([^/]+)/;

type Recap = {
	roomCode: string;
	roomName: string;
	results: RecapResult[];
	milestones: RecapMilestone[];
	// Last week's top crow per series: when the app opens (or a replay).
	topCrows: TopCrow[];
	// This week's top-ups: also only when the app opens (or a replay).
	topUps: TopUp[];
	// Your week in each series with a top crow, for the closing card.
	weeks: WeekRecap[];
	// What you missed in each series you sat out last week.
	missed: MissedRecap[];
	// Last week's awards in each series with a top crow.
	awards: AwardsRecap[];
	// Last week's standings to offer for sharing, when there are some.
	shareWeek: TopCrow | null;
	standings: RecapStanding[];
	// Your head-to-head records now, for "That's 5–4 to you against Maya".
	records: Rival[];
	// Results past this many share one card; none for a replay.
	cap?: number;
	replay?: boolean;
};

type Pending = Pick<RoomRecap, "roomCode" | "roomName" | "results" | "milestones" | "topCrows" | "topUps">;

// Asking for a recap from anywhere: a room's row, Home's bubbles, a menu.
type Request = { kind: "room" | "replay"; roomCode?: string };
const requestListeners = new Set<(request: Request) => void>();
const request = (value: Request) => {
	for (const listener of requestListeners) listener(value);
};
// What's waiting in a room, or its last week when nothing is.
export function openRoomRecap(roomCode: string) {
	request({ kind: "room", roomCode });
}
// The last 7 days in a room (the busiest one when none is named), seen or not.
export function replayRecap(roomCode?: string) {
	request({ kind: "replay", roomCode });
}

const REPLAY_DAYS = 7;
const ROOM_PAGE = /^\/rooms\/([^/]+)/;

// One recap per room. When the app opens (or you come back after a while),
// the recap for the room you're in plays by itself (nothing if it has no
// news: never another room's), or on Home the busiest room's: short, the
// most telling results only. The other rooms wait on
// Home's bubbles and their own room page. While the app is open, each new
// result slides in as a card (or the recap again when several land at once).
// Only the cards you reach count as seen: skip, and the rest wait.
export function ResultsRecap() {
	const recapOn = useEffectSetting("resultsRecap");
	const { pathname } = useLocation();
	const navigate = useNavigate();
	const quiet = QUIET_PAGE.test(pathname);
	const openPrediction = PREDICTION_PAGE.exec(pathname)?.[1] ?? null;
	const currentRoom = ROOM_PAGE.exec(pathname)?.[1] ?? null;

	const resultsQuery = useResultsRecap(true);
	const milestonesQuery = useUnseenMilestones(true);
	const topCrowsQuery = useTopCrows(true);
	const topUpsQuery = useTopUps(true);
	const { mutate: markShown } = useMarkShown();
	const markBookendsSeen = useMarkBookendsSeen();
	const queryClient = useQueryClient();

	// Where you stand in each series of the recap, for card lines and the
	// summary, and where you stood before its first result (for "Up to
	// 2nd"). Fetched before the recap opens so lines don't change mid-card;
	// without it the recap still plays.
	const fetchStandings = (results: RecapResult[]) => {
		const seriesIds = [...new Set(results.flatMap((row) => (row.series_id ? [row.series_id] : [])))].sort();
		if (seriesIds.length === 0) return Promise.resolve([] as RecapStanding[]);
		// When the earliest of these results was settled (ISO times sort as text).
		const since = results
			.flatMap((row) => (row.series_id && row.resolved_at ? [row.resolved_at] : []))
			.sort()[0];
		return queryClient
			.fetchQuery({
				queryKey: recapStandingsKey(seriesIds, since),
				queryFn: () => getMyRecapStandings(seriesIds, since),
				staleTime: 30_000,
			})
			.catch(() => [] as RecapStanding[]);
	};
	// Fresh, so they count the results in this recap; without them the
	// recap still plays.
	const fetchRecords = (results: RecapResult[]) => {
		if (!results.some((row) => row.status === "revealed" && (row.others?.length ?? 0) > 0)) {
			return Promise.resolve([] as Rival[]);
		}
		return queryClient
			.fetchQuery({ queryKey: profileKeys.rivals(), queryFn: () => getMyRivals(), staleTime: 0 })
			.catch(() => [] as Rival[]);
	};
	// Your week in each series that just closed one; skipped if it fails.
	const fetchWeeks = (crows: TopCrow[]) =>
		Promise.all(
			crows.map((crow) =>
				getMyWeeklyRecap(crow.room_id, crow.series_id)
					.then((week): WeekRecap | null =>
						week ? { ...week, series_id: crow.series_id, series_title: crow.series_title } : null,
					)
					.catch(() => null),
			),
		).then((weeks) => weeks.filter((week): week is WeekRecap => week !== null));
	// Last week in each series you picked nothing in; skipped if it fails.
	const fetchMissed = (crows: TopCrow[]) =>
		Promise.all(
			crows.map((crow) =>
				getMyMissedWeek(crow.series_id)
					.then((week): MissedRecap | null =>
						week && week.picked === 0 && week.questions.length > 0
							? { ...week, series_title: crow.series_title, room_name: crow.room_name }
							: null,
					)
					.catch(() => null),
			),
		).then((rows) => rows.filter((row): row is MissedRecap => row !== null));
	// Last week's awards in each series; skipped if it fails.
	const fetchAwards = (crows: TopCrow[]) =>
		Promise.all(
			crows.map((crow) =>
				queryClient
					.fetchQuery({
						queryKey: roomKeys.weekAwards(crow.room_id, crow.series_id),
						queryFn: () => getSeriesWeekAwards(crow.series_id),
						staleTime: 60_000,
					})
					.then((week): AwardsRecap | null =>
						week && week.awards.length > 0 ? { ...week, series_title: crow.series_title } : null,
					)
					.catch(() => null),
			),
		).then((rows) => rows.filter((row): row is AwardsRecap => row !== null));
	// The first series with last week's standings to share, if any.
	const fetchShareWeek = (crows: TopCrow[]) =>
		Promise.all(
			crows.map((crow) =>
				queryClient
					.fetchQuery({
						queryKey: roomKeys.seriesWeeklyRecap(crow.room_id, crow.series_id),
						queryFn: () => getSeriesWeeklyRecap(crow.room_id, crow.series_id),
						staleTime: 60_000,
					})
					.then((week) => ((week?.standings.length ?? 0) > 0 ? crow : null))
					.catch(() => null),
			),
		).then((rows) => rows.find((row) => row !== null) ?? null);
	const openRecap = (room: Pending, options: { cap?: number; replay?: boolean }) =>
		Promise.all([
			fetchStandings(room.results),
			fetchRecords(room.results),
			fetchWeeks(room.topCrows),
			fetchMissed(room.topCrows),
			fetchShareWeek(room.topCrows),
			fetchAwards(room.topCrows),
		]).then(([standings, records, weeks, missed, shareWeek, awards]) =>
			setOverlay({ ...room, ...options, standings, records, weeks, missed, shareWeek, awards }),
		);

	const [overlay, setOverlay] = useState<Recap | null>(null);
	// Asked for from a button: say it's coming while it loads.
	const [loading, setLoading] = useState<"recap" | "week" | null>(null);
	// Last week's standings, shared from the recap's last card.
	const [sharing, setSharing] = useState<TopCrow | null>(null);
	const [cards, setCards] = useState<LiveCard[]>([]);
	// Stays mounted after the first card, so the last one can slide away.
	const [cardsMounted, setCardsMounted] = useState(false);
	// Everything already shown or set aside this session, by key.
	const handled = useRef(new Set<string>());
	// The next batch counts as opening the app: the first one, and the one
	// after coming back from a while away.
	const opening = useRef(true);

	const { refetch: refetchResults } = resultsQuery;
	const { refetch: refetchMilestones } = milestonesQuery;
	const { refetch: refetchTopCrows } = topCrowsQuery;
	const { refetch: refetchTopUps } = topUpsQuery;
	useEffect(() => {
		let hiddenAt = 0;
		const onVisibility = () => {
			if (document.visibilityState === "hidden") {
				hiddenAt = Date.now();
				return;
			}
			if (hiddenAt && Date.now() - hiddenAt > AWAY_MS) {
				opening.current = true;
				void refetchTopCrows();
				void refetchTopUps();
			}
			void refetchResults();
			void refetchMilestones();
		};
		document.addEventListener("visibilitychange", onVisibility);
		return () => document.removeEventListener("visibilitychange", onVisibility);
	}, [refetchResults, refetchMilestones, refetchTopCrows, refetchTopUps]);

	// Only fresh data counts, never the copy saved from last time.
	// The top crow doesn't hold the recap up if it fails to load.
	const ready =
		resultsQuery.isFetchedAfterMount &&
		milestonesQuery.isFetchedAfterMount &&
		(topCrowsQuery.isFetchedAfterMount || topCrowsQuery.isError) &&
		(topUpsQuery.isFetchedAfterMount || topUpsQuery.isError);
	const resultRows = resultsQuery.data;
	const milestoneRows = milestonesQuery.data;
	const topCrowRows = topCrowsQuery.data;
	const topUpRows = topUpsQuery.data;

	// Everything still waiting, by room (seen top crows and top-ups left out).
	const pendingRooms = () =>
		groupByRoom(
			resultRows ?? [],
			milestoneRows ?? [],
			(topCrowRows ?? []).filter((row) => !isTopCrowSeen(row)),
			(topUpRows ?? []).filter((row) => !isTopUpSeen(row)),
		);

	useEffect(() => {
		if (!ready || quiet || overlay) return;
		const isNew = (key: string) => !handled.current.has(key);
		const results = (resultRows ?? []).filter((row) => isNew(`r:${row.prediction_id}`));
		const milestones = (milestoneRows ?? []).filter((row) => isNew(`m:${row.id}`));
		const isOpening = opening.current;
		opening.current = false;
		// Top crows and top-ups open by themselves only with the app;
		// otherwise they wait on the room's row.
		const topCrows = isOpening
			? (topCrowRows ?? []).filter((row) => isNew(`c:${row.series_id}:${row.week_key}`) && !isTopCrowSeen(row))
			: [];
		const topUps = isOpening
			? (topUpRows ?? []).filter((row) => isNew(`u:${row.series_id}:${row.week_key}`) && !isTopUpSeen(row))
			: [];
		if (results.length + milestones.length + topCrows.length + topUps.length === 0) return;

		// None of these open by themselves again this session; what isn't
		// watched waits on Home and in its room.
		for (const row of results) handled.current.add(`r:${row.prediction_id}`);
		for (const row of milestones) handled.current.add(`m:${row.id}`);
		for (const row of topCrows) handled.current.add(`c:${row.series_id}:${row.week_key}`);
		for (const row of topUps) handled.current.add(`u:${row.series_id}:${row.week_key}`);

		if (isOpening || results.length + milestones.length >= RECAP_AT) {
			// Recap turned off: these stay on each room's row instead.
			if (!recapOn) return;
			const rooms = groupByRoom(results, milestones, topCrows, topUps);
			// Inside a room, only that room's recap opens by itself: never
			// another room's. On Home, the busiest room's.
			const room = currentRoom ? rooms.find((entry) => entry.roomCode === currentRoom) : rooms[0];
			if (room) {
				openRecap(room, { cap: QUICK_CAP });
				return;
			}
			// Other rooms' news waits on Home and their own rows; a burst of
			// results elsewhere while you're here comes in as cards.
			if (isOpening) return;
		}

		// The result for the question on screen shows there already.
		const shown = results.filter((row) => row.prediction_id !== openPrediction);
		if (shown.length + milestones.length > 0) setCardsMounted(true);
		setCards((current) =>
			[
				...current,
				...shown.map((result): LiveCard => ({ kind: "result", key: `r:${result.prediction_id}`, result })),
				...milestones.map((milestone): LiveCard => ({ kind: "milestone", key: `m:${milestone.id}`, milestone })),
			].slice(-MAX_CARDS),
		);
		markShown({
			results: results.map((row) => row.prediction_id),
			milestones: milestones.map((row) => row.id),
		});
		// openRecap only reads stable things (the query client).
	}, [
		ready,
		quiet,
		overlay,
		resultRows,
		milestoneRows,
		topCrowRows,
		topUpRows,
		recapOn,
		currentRoom,
		openPrediction,
		markShown,
	]);

	// A replay of the last week in one room: everything, seen or not, and
	// nothing is marked seen afterwards.
	const replay = (roomCode?: string) => {
		const since = new Date(Date.now() - REPLAY_DAYS * 24 * 60 * 60 * 1000).toISOString();
		return Promise.all([
			getMyResultsRecap(since),
			getMyUnseenMilestones(since),
			getMyTopCrows().catch(() => [] as TopCrow[]),
			getMyTopUps().catch(() => [] as TopUp[]),
		])
			.then(([results, milestones, topCrows, topUps]) => {
				const rooms = groupByRoom(results, milestones, topCrows, topUps);
				const room = roomCode ? rooms.find((entry) => entry.roomCode === roomCode) : rooms[0];
				if (!room) {
					toast(roomCode ? "Nothing to replay from the last 7 days." : "No results in the last 7 days.", {
						position: "top-center",
					});
					return;
				}
				return openRecap(room, { replay: true });
			})
			.catch(() => toast.error("Couldn't load your week. Try again.", { position: "top-center" }));
	};

	useEffect(() => {
		const onRequest = ({ kind, roomCode }: Request) => {
			// One at a time: a second tap while it loads does nothing.
			if (overlay || loading) return;
			const room = kind === "room" && roomCode ? pendingRooms().find((entry) => entry.roomCode === roomCode) : undefined;
			setLoading(room ? "recap" : "week");
			// Start fetching the recap's code alongside the data.
			void loadOverlay();
			void (room ? openRecap(room, { cap: QUICK_CAP }) : replay(roomCode)).finally(() => setLoading(null));
		};
		requestListeners.add(onRequest);
		return () => {
			requestListeners.delete(onRequest);
		};
	});

	// Marks seen only the cards you reached; a replay marks nothing.
	const closeRecap = (reached: RecapItem[] = [], share?: TopCrow) => {
		if (!overlay) return;
		if (!overlay.replay) {
			const results: string[] = [];
			const milestones: string[] = [];
			const topCrows: TopCrow[] = [];
			const topUps: TopUp[] = [];
			for (const item of reached) {
				if (item.kind === "result") results.push(item.result.prediction_id);
				else if (item.kind === "rest" || item.kind === "calledOff") {
					results.push(...item.results.map((row) => row.prediction_id));
				} else if (item.kind === "milestone") milestones.push(item.milestone.id);
				else if (item.kind === "topCrow") topCrows.push(item.crow);
				// Your week, what you missed and the awards close the recap with the top
				// crow: reaching either counts that series' week as seen, so
				// closing there doesn't bring the week back next time.
				else if (item.kind === "week" || item.kind === "missed" || item.kind === "awards") {
					const seriesId =
						item.kind === "week"
							? item.week.series_id
							: item.kind === "missed"
								? item.missed.series_id
								: item.awards.series_id;
					topCrows.push(...overlay.topCrows.filter((crow) => crow.series_id === seriesId));
				}
				else if (item.kind === "topUp") topUps.push(...item.topUps);
			}
			if (results.length + milestones.length > 0) markShown({ results, milestones });
			markTopCrowsSeen(topCrows);
			markTopUpsSeen(topUps);
			markBookendsSeen(topCrows, topUps);
		}
		setOverlay(null);
		if (share) setSharing(share);
	};

	const dismissCard = (key: string) => setCards((current) => current.filter((card) => card.key !== key));
	const openCard = (card: LiveCard) => {
		dismissCard(card.key);
		if (card.kind === "result") {
			navigate(`/rooms/${card.result.room_code}/predictions/${card.result.prediction_id}`);
		} else {
			navigate(`/rooms/${card.milestone.room_code}`);
		}
	};

	return (
		<>
			<AnimatePresence>
				{loading && !overlay ? (
					<RecapLoading key='loading' label={loading === "week" ? "Loading your week…" : "Loading your recap…"} />
				) : null}
			</AnimatePresence>
			{/* The recap's code may still be on its way the first time. */}
			<Suspense fallback={overlay ? <RecapLoading label='Loading your recap…' /> : null}>
				<AnimatePresence>
					{overlay ? (
						<RecapOverlay
							key='recap'
							results={overlay.results}
							milestones={overlay.milestones}
							weeks={overlay.weeks}
							missed={overlay.missed}
							awards={overlay.awards}
							shareWeek={overlay.shareWeek}
							roomName={overlay.roomName}
							cap={overlay.cap}
							topCrows={overlay.topCrows}
							topUps={overlay.topUps}
							standings={overlay.standings}
							records={overlay.records}
							replay={overlay.replay}
							onClose={closeRecap}
							onOpenRoom={(roomCode) => navigate(`/rooms/${roomCode}`)}
						/>
					) : null}
				</AnimatePresence>
				{sharing ? (
					<ShareWeeklySheet
						room={{ id: sharing.room_id, name: sharing.room_name, code: sharing.room_code }}
						series={{ id: sharing.series_id, title: sharing.series_title }}
						open
						onOpenChange={(open) => {
							if (!open) setSharing(null);
						}}
					/>
				) : null}
				{cardsMounted ? <LiveCards cards={cards} onDismiss={dismissCard} onOpen={openCard} /> : null}
			</Suspense>
		</>
	);
}

// While a recap someone asked for loads: the page dims behind the crow
// loader used everywhere else.
function RecapLoading({ label }: Readonly<{ label: string }>) {
	return (
		<m.div
			className='fixed inset-0 z-[70] flex items-center justify-center bg-background/80 backdrop-blur-sm'
			initial={{ opacity: 0 }}
			animate={{ opacity: 1, transition: { delay: 0.12, duration: 0.2 } }}
			exit={{ opacity: 0, transition: { duration: 0.15 } }}
		>
			<CrowLoader label={label} />
		</m.div>
	);
}
