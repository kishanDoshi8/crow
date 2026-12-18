import { AnimatePresence } from "framer-motion";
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
	type RecapMilestone,
	type RecapResult,
	type RecapStanding,
	type Rival,
	type TopCrow,
	type TopUp,
} from "@/shared/lib/api";
import { profileKeys, recapStandingsKey } from "@/shared/constants/queryKeys";
import { useEffectSetting } from "@/shared/lib/effects";
import { useMarkShown, useResultsRecap, useTopCrows, useTopUps, useUnseenMilestones } from "@/features/recap/hooks/recap";
import { isTopCrowSeen, isTopUpSeen, markTopCrowsSeen, markTopUpsSeen } from "@/features/recap/lib/recap";
import type { LiveCard } from "@/features/recap/components/LiveCards";

// The recap's animations load only when there's something to show.
const RecapOverlay = lazy(() => import("@/features/recap/components/RecapOverlay"));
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
	results: RecapResult[];
	milestones: RecapMilestone[];
	// Last week's top crow per series: only when the app opens (or a replay).
	topCrows: TopCrow[];
	// This week's top-ups: also only when the app opens (or a replay).
	topUps: TopUp[];
	standings: RecapStanding[];
	// Your head-to-head records now, for "That's 5–4 to you against Maya".
	records: Rival[];
	replay?: boolean;
};

// Asking for a replay from anywhere (Home's "Replay your week").
const replayListeners = new Set<() => void>();
export function replayRecap() {
	for (const listener of replayListeners) listener();
}

const REPLAY_DAYS = 7;

// Celebrates results and milestones once each, and last week's top crow
// once per series and week:
// - When the app opens (or you come back after a while), the full recap.
// - While it's open, each new one slides in as a card (or the recap again
//   when several land at once).
// Watching, skipping or seeing a card marks them seen.
export function ResultsRecap() {
	const recapOn = useEffectSetting("resultsRecap");
	const { pathname } = useLocation();
	const navigate = useNavigate();
	const quiet = QUIET_PAGE.test(pathname);
	const openPrediction = PREDICTION_PAGE.exec(pathname)?.[1] ?? null;

	const resultsQuery = useResultsRecap(true);
	const milestonesQuery = useUnseenMilestones(true);
	const topCrowsQuery = useTopCrows(true);
	const topUpsQuery = useTopUps(true);
	const { mutate: markShown } = useMarkShown();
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
	const openRecap = (recap: Omit<Recap, "standings" | "records">) => {
		void Promise.all([fetchStandings(recap.results), fetchRecords(recap.results)]).then(([standings, records]) =>
			setOverlay({ ...recap, standings, records }),
		);
	};

	const [overlay, setOverlay] = useState<Recap | null>(null);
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

	useEffect(() => {
		if (!ready || quiet || overlay) return;
		const results = (resultRows ?? []).filter((row) => !handled.current.has(`r:${row.prediction_id}`));
		const milestones = (milestoneRows ?? []).filter((row) => !handled.current.has(`m:${row.id}`));
		const isOpening = opening.current;
		opening.current = false;
		// The top crow is an opening moment only; otherwise it waits.
		const topCrows = isOpening
			? (topCrowRows ?? []).filter(
					(row) => !handled.current.has(`c:${row.series_id}:${row.week_key}`) && !isTopCrowSeen(row),
				)
			: [];
		const topUps = isOpening
			? (topUpRows ?? []).filter(
					(row) => !handled.current.has(`u:${row.series_id}:${row.week_key}`) && !isTopUpSeen(row),
				)
			: [];
		if (results.length + milestones.length + topCrows.length + topUps.length === 0) return;

		for (const row of results) handled.current.add(`r:${row.prediction_id}`);
		for (const row of milestones) handled.current.add(`m:${row.id}`);
		for (const row of topCrows) handled.current.add(`c:${row.series_id}:${row.week_key}`);
		for (const row of topUps) handled.current.add(`u:${row.series_id}:${row.week_key}`);

		if (isOpening || results.length + milestones.length >= RECAP_AT) {
			// Recap turned off: these stay on each room's Home card instead.
			if (recapOn) openRecap({ results, milestones, topCrows, topUps });
			return;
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
	}, [ready, quiet, overlay, resultRows, milestoneRows, topCrowRows, topUpRows, recapOn, openPrediction, markShown]);

	// A replay of the last week: everything, seen or not, and nothing is
	// marked seen afterwards.
	useEffect(() => {
		const onReplay = () => {
			if (overlay) return;
			const since = new Date(Date.now() - REPLAY_DAYS * 24 * 60 * 60 * 1000).toISOString();
			void Promise.all([
				getMyResultsRecap(since),
				getMyUnseenMilestones(since),
				getMyTopCrows().catch(() => [] as TopCrow[]),
				getMyTopUps().catch(() => [] as TopUp[]),
			])
				.then(([results, milestones, topCrows, topUps]) => {
					if (results.length + milestones.length + topCrows.length + topUps.length === 0) {
						toast("No results in the last 7 days.", { position: "top-center" });
						return;
					}
					openRecap({ results, milestones, topCrows, topUps, replay: true });
				})
				.catch(() => toast.error("Couldn't load your week. Try again.", { position: "top-center" }));
		};
		replayListeners.add(onReplay);
		return () => {
			replayListeners.delete(onReplay);
		};
	});

	const closeRecap = (shareBest?: RecapResult) => {
		if (!overlay) return;
		if (!overlay.replay) {
			markShown({
				results: overlay.results.map((row) => row.prediction_id),
				milestones: overlay.milestones.map((row) => row.id),
			});
			markTopCrowsSeen(overlay.topCrows);
			markTopUpsSeen(overlay.topUps);
		}
		setOverlay(null);
		if (shareBest) {
			navigate(`/rooms/${shareBest.room_code}/predictions/${shareBest.prediction_id}?share=1`);
		}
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
		<Suspense fallback={null}>
			<AnimatePresence>
				{overlay ? (
					<RecapOverlay
						key='recap'
						results={overlay.results}
						milestones={overlay.milestones}
						topCrows={overlay.topCrows}
						topUps={overlay.topUps}
						standings={overlay.standings}
						records={overlay.records}
						replay={overlay.replay}
						onClose={closeRecap}
						onOpenRoom={(roomCode) => {
							closeRecap();
							navigate(`/rooms/${roomCode}`);
						}}
					/>
				) : null}
			</AnimatePresence>
			{cardsMounted ? <LiveCards cards={cards} onDismiss={dismissCard} onOpen={openCard} /> : null}
		</Suspense>
	);
}
