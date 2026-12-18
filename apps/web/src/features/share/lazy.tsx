import { lazy, Suspense, useEffect, useState, type ComponentProps } from "react";

// The share sheet and its cards are only needed once someone shares, so they
// stay out of the app's first download. They load in idle time after the
// first share button appears, so opening one never waits.
const loadSheet = () => import("@/features/share/components/ShareSheet");
const loadCards = {
	result: () => import("@/features/share/cards/ResultCard"),
	standings: () => import("@/features/share/cards/StandingsCard"),
	weekly: () => import("@/features/share/cards/WeeklyStandingsCard"),
	invite: () => import("@/features/share/cards/InviteCard"),
};

let preloaded = false;
function preloadShare() {
	if (preloaded) return;
	preloaded = true;
	const run = () => {
		for (const load of [loadSheet, ...Object.values(loadCards)]) {
			load().catch(() => {
				// Offline or a new deploy: they load when a sheet opens instead.
				preloaded = false;
			});
		}
	};
	if ("requestIdleCallback" in globalThis) {
		globalThis.requestIdleCallback(run, { timeout: 5000 });
	} else {
		setTimeout(run, 2000);
	}
}

const Sheet = lazy(() => loadSheet().then((module) => ({ default: module.ShareSheet })));

export const ResultCard = lazy(() => loadCards.result().then((module) => ({ default: module.ResultCard })));
export const StandingsCard = lazy(() => loadCards.standings().then((module) => ({ default: module.StandingsCard })));
export const WeeklyStandingsCard = lazy(() =>
	loadCards.weekly().then((module) => ({ default: module.WeeklyStandingsCard })),
);
export const InviteCard = lazy(() => loadCards.invite().then((module) => ({ default: module.InviteCard })));

// Mounts the real sheet the first time it opens, then keeps it, so it can
// animate closed.
export function ShareSheet(props: Readonly<ComponentProps<typeof Sheet>>) {
	const [used, setUsed] = useState(props.open);
	if (props.open && !used) setUsed(true);
	useEffect(preloadShare, []);
	if (!used) return null;
	return (
		<Suspense fallback={null}>
			<Sheet {...props} />
		</Suspense>
	);
}
