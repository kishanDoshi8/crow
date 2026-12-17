import { AnimatePresence } from "framer-motion";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { RecapResult } from "@/shared/lib/api";
import { useEffectSetting } from "@/shared/lib/effects";
import { useFinishRecap, useResultsRecap } from "@/features/recap/hooks/recap";

// The recap's animations load only when there's something to show.
const RecapOverlay = lazy(() => import("@/features/recap/components/RecapOverlay"));

// Coming back to the app after this long counts as opening it again.
const AWAY_MS = 10 * 60 * 1000;

// Pages where a full-screen recap would get in the way.
const QUIET_PAGE = /^\/(?:create-player|admin|account|settings)(?:\/|$)|^\/rooms\/[^/]+\/join(?:\/|$)/;

// Opens the results recap when the app opens (and when coming back after a
// while) if any of your picks have settled since you last looked. Each
// result shows once: watching or skipping marks them seen.
export function ResultsRecap() {
	const on = useEffectSetting("resultsRecap");
	const { pathname } = useLocation();
	const navigate = useNavigate();
	const quiet = QUIET_PAGE.test(pathname);
	const { data, isFetchedAfterMount, refetch } = useResultsRecap(on);
	const { mutate: finish } = useFinishRecap();
	const [showing, setShowing] = useState<RecapResult[] | null>(null);
	// Set when fresh results have arrived and should open the recap.
	const pendingRef = useRef(true);

	// Coming back after a while: look again.
	useEffect(() => {
		if (!on) return;
		let hiddenAt = 0;
		const onVisibility = () => {
			if (document.visibilityState === "hidden") {
				hiddenAt = Date.now();
			} else if (hiddenAt && Date.now() - hiddenAt > AWAY_MS) {
				pendingRef.current = true;
				void refetch();
			}
		};
		document.addEventListener("visibilitychange", onVisibility);
		return () => document.removeEventListener("visibilitychange", onVisibility);
	}, [on, refetch]);

	// Only fresh data opens it, never the copy saved from last time.
	useEffect(() => {
		if (!on || quiet || showing || !isFetchedAfterMount || !pendingRef.current) return;
		if (!data) return;
		pendingRef.current = false;
		if (data.length > 0) setShowing(data);
	}, [data, isFetchedAfterMount, on, quiet, showing]);

	const close = (shareBest?: RecapResult) => {
		if (!showing) return;
		finish(showing.map((result) => result.prediction_id));
		setShowing(null);
		if (shareBest) {
			navigate(`/rooms/${shareBest.room_code}/predictions/${shareBest.prediction_id}?share=1`);
		}
	};

	return (
		<Suspense fallback={null}>
			<AnimatePresence>
				{showing ? <RecapOverlay key='recap' results={showing} onClose={close} /> : null}
			</AnimatePresence>
		</Suspense>
	);
}
