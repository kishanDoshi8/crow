import { AnimatePresence } from "framer-motion";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { RecapMilestone, RecapResult } from "@/shared/lib/api";
import { useEffectSetting } from "@/shared/lib/effects";
import { useMarkShown, useResultsRecap, useUnseenMilestones } from "@/features/recap/hooks/recap";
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

type Recap = { results: RecapResult[]; milestones: RecapMilestone[] };

// Celebrates results and milestones once each:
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
	const { mutate: markShown } = useMarkShown();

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
	useEffect(() => {
		let hiddenAt = 0;
		const onVisibility = () => {
			if (document.visibilityState === "hidden") {
				hiddenAt = Date.now();
				return;
			}
			if (hiddenAt && Date.now() - hiddenAt > AWAY_MS) opening.current = true;
			void refetchResults();
			void refetchMilestones();
		};
		document.addEventListener("visibilitychange", onVisibility);
		return () => document.removeEventListener("visibilitychange", onVisibility);
	}, [refetchResults, refetchMilestones]);

	// Only fresh data counts, never the copy saved from last time.
	const ready = resultsQuery.isFetchedAfterMount && milestonesQuery.isFetchedAfterMount;
	const resultRows = resultsQuery.data;
	const milestoneRows = milestonesQuery.data;

	useEffect(() => {
		if (!ready || quiet || overlay) return;
		const results = (resultRows ?? []).filter((row) => !handled.current.has(`r:${row.prediction_id}`));
		const milestones = (milestoneRows ?? []).filter((row) => !handled.current.has(`m:${row.id}`));
		const isOpening = opening.current;
		opening.current = false;
		if (results.length + milestones.length === 0) return;

		for (const row of results) handled.current.add(`r:${row.prediction_id}`);
		for (const row of milestones) handled.current.add(`m:${row.id}`);

		if (isOpening || results.length + milestones.length >= RECAP_AT) {
			// Recap turned off: these stay on each room's Home card instead.
			if (recapOn) setOverlay({ results, milestones });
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
	}, [ready, quiet, overlay, resultRows, milestoneRows, recapOn, openPrediction, markShown]);

	const closeRecap = (shareBest?: RecapResult) => {
		if (!overlay) return;
		markShown({
			results: overlay.results.map((row) => row.prediction_id),
			milestones: overlay.milestones.map((row) => row.id),
		});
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
						onClose={closeRecap}
					/>
				) : null}
			</AnimatePresence>
			{cardsMounted ? <LiveCards cards={cards} onDismiss={dismissCard} onOpen={openCard} /> : null}
		</Suspense>
	);
}
