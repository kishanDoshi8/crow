import { loadQuietly } from "@/shared/lib/appUpdate";
import { roomOf } from "@/shared/lib/navigation";

// Pages reached from inside a room that load on demand. The router uses
// these loaders for its lazy routes, and the room layout calls
// prefetchRoomPages once the room has settled, so opening one of them later
// never waits on a download.
export const roomPageLoaders = {
	upNext: () => import("@/features/series/pages/UpNextPage"),
	seriesCreate: () => import("@/features/series/pages/SeriesCreatePage"),
	predictionNew: () => import("@/features/predictions/pages/New"),
	predictionNewSet: () => import("@/features/predictions/pages/NewSet"),
	resolveSeveral: () => import("@/features/predictions/pages/ResolveSeveral"),
	editPrediction: () => import("@/features/predictions/pages/EditPrediction"),
	manage: () => import("@/features/rooms/pages/ManagePage"),
	fixtures: () => import("@/features/fixtures/pages/FixturesHomePage"),
	fixturesBrowse: () => import("@/features/fixtures/pages/BrowseCompetitionsPage"),
	fixturesCompetition: () => import("@/features/fixtures/pages/CompetitionFixturesPage"),
	members: () => import("@/features/rooms/pages/MembersPage"),
	settings: () => import("@/features/rooms/pages/RoomSettingsPage"),
};

let prefetched = false;

export function prefetchRoomPages() {
	if (prefetched) return;
	// Respect data saver: those pages can still load when opened.
	const connection = (navigator as { connection?: { saveData?: boolean } })
		.connection;
	if (connection?.saveData) return;
	prefetched = true;

	const run = () => {
		for (const load of Object.values(roomPageLoaders)) {
			loadQuietly<unknown>(load).catch(() => {
				// Offline or a new deploy: they'll load when opened instead.
				prefetched = false;
			});
		}
	};
	if ("requestIdleCallback" in globalThis) {
		globalThis.requestIdleCallback(run, { timeout: 4000 });
	} else {
		setTimeout(run, 2000);
	}
}

// The pages people move between inside a room: the room's home, standings,
// history, activity, a series and a question. They're split from the first
// download so a new player opening an invite or the landing page gets the app
// sooner, but fetched straight away (on a room link) or as soon as the app
// is idle (anywhere else), so switching between them still never waits.
export const mainRoomPageLoaders = {
	dashboard: () => import("@/features/rooms/pages/RoomDashboard"),
	leaderboard: () =>
		import("@/features/leaderboard/pages/LeaderboardPage").then((module) => ({
			default: module.LeaderboardPage,
		})),
	history: () => import("@/features/rooms/pages/RoomHistoryPage"),
	activities: () => import("@/features/rooms/pages/RoomActivitiesPage"),
	series: () => import("@/features/series/pages/SeriesPage"),
	prediction: () =>
		import("@/features/predictions/pages/PredictionPage").then((module) => ({
			default: module.PredictionPage,
		})),
};

let warmed = false;

export function warmMainRoomPages(pathname: string) {
	if (warmed) return;
	warmed = true;
	const run = () => {
		for (const load of Object.values(mainRoomPageLoaders)) {
			loadQuietly<unknown>(load).catch(() => {
				// Offline or a new deploy: they'll load when opened instead.
				warmed = false;
			});
		}
	};
	// On a room link one of them is needed now. An invite (/join) isn't inside
	// the room yet, so it waits like everywhere else.
	const room = roomOf(pathname);
	if (room && !room.isJoin) return run();
	// Respect data saver elsewhere: they still load when opened.
	const connection = (navigator as { connection?: { saveData?: boolean } })
		.connection;
	if (connection?.saveData) return;
	if ("requestIdleCallback" in globalThis) {
		globalThis.requestIdleCallback(run, { timeout: 4000 });
	} else {
		setTimeout(run, 2000);
	}
}
