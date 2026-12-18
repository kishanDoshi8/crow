import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { groupByRoom, isTopCrowSeen, isTopUpSeen, type RoomRecap } from "@/features/recap/lib/recap";
import {
	getMyResultsRecap,
	getMyTopCrows,
	getMyTopUps,
	getMyUnseenMilestones,
	markMilestonesSeen,
	markResultsSeen,
	type RecapMilestone,
	type RecapResult,
	type TopCrow,
	type TopUp,
} from "@/shared/lib/api";
import { milestonesRecapKey, resultsRecapKey, topCrowsKey, topUpsKey } from "@/shared/constants/queryKeys";

// How often to look for new results while the app is in view. Room pages
// also look straight away when a result lands there (useRoomRealtime).
const POLL_MS = 90_000;

// Unseen results from every room, for the recap and the in-app cards.
export const useResultsRecap = (enabled: boolean) =>
	useQuery({
		queryKey: resultsRecapKey,
		queryFn: () => getMyResultsRecap(),
		enabled,
		staleTime: 0,
		refetchInterval: POLL_MS,
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
	});

// Milestones not yet celebrated, from every room.
export const useUnseenMilestones = (enabled: boolean) =>
	useQuery({
		queryKey: milestonesRecapKey,
		queryFn: () => getMyUnseenMilestones(),
		enabled,
		staleTime: 0,
		refetchInterval: POLL_MS,
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
	});

// Last week's top crow in each of your series. Changes once a week, so
// it's asked for when the app opens, not polled.
export const useTopCrows = (enabled: boolean) =>
	useQuery({
		queryKey: topCrowsKey,
		queryFn: () => getMyTopCrows(),
		enabled,
		staleTime: 0,
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
	});

// This week's top-ups, asked for when the app opens like the top crow.
export const useTopUps = (enabled: boolean) =>
	useQuery({
		queryKey: topUpsKey,
		queryFn: () => getMyTopUps(),
		enabled,
		staleTime: 0,
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
	});

// Results and milestones that were shown (recap watched or skipped, or an
// in-app card): they count as seen, here and on each room's Home card.
export const useMarkShown = () => {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async ({ results, milestones }: { results: string[]; milestones: string[] }) => {
			await Promise.all([
				results.length > 0 ? markResultsSeen(results) : null,
				milestones.length > 0 ? markMilestonesSeen(milestones) : null,
			]);
		},
		onMutate: ({ results, milestones }) => {
			queryClient.setQueryData<RecapResult[]>(resultsRecapKey, (rows) =>
				rows?.filter((row) => !results.includes(row.prediction_id)),
			);
			queryClient.setQueryData<RecapMilestone[]>(milestonesRecapKey, (rows) =>
				rows?.filter((row) => !milestones.includes(row.id)),
			);
		},
		onSettled: () =>
			queryClient.invalidateQueries({
				predicate: (query) => query.queryKey.includes("unseenResults"),
			}),
	});
};

// What's waiting in each room, read from the recap's own queries (the app
// shell keeps them fresh, so this never asks the server itself). Busiest
// room first.
export const useRoomRecaps = (): RoomRecap[] => {
	const watch = { staleTime: Infinity, refetchOnMount: false, refetchOnWindowFocus: false } as const;
	const { data: results } = useQuery({ queryKey: resultsRecapKey, queryFn: () => getMyResultsRecap(), ...watch });
	const { data: milestones } = useQuery({ queryKey: milestonesRecapKey, queryFn: () => getMyUnseenMilestones(), ...watch });
	const { data: topCrows } = useQuery({ queryKey: topCrowsKey, queryFn: () => getMyTopCrows(), ...watch });
	const { data: topUps } = useQuery({ queryKey: topUpsKey, queryFn: () => getMyTopUps(), ...watch });
	return useMemo(
		() =>
			groupByRoom(
				results ?? [],
				milestones ?? [],
				(topCrows ?? []).filter((row) => !isTopCrowSeen(row)),
				(topUps ?? []).filter((row) => !isTopUpSeen(row)),
			),
		[results, milestones, topCrows, topUps],
	);
};

// Top crows and top-ups celebrated: off this device's lists straight away.
export const useMarkBookendsSeen = () => {
	const queryClient = useQueryClient();
	return (crows: TopCrow[], topUps: TopUp[]) => {
		const crowKeys = new Set(crows.map((row) => `${row.series_id}:${row.week_key}`));
		const topUpKeys = new Set(topUps.map((row) => `${row.series_id}:${row.week_key}`));
		queryClient.setQueryData<TopCrow[]>(topCrowsKey, (rows) =>
			rows?.filter((row) => !crowKeys.has(`${row.series_id}:${row.week_key}`)),
		);
		queryClient.setQueryData<TopUp[]>(topUpsKey, (rows) =>
			rows?.filter((row) => !topUpKeys.has(`${row.series_id}:${row.week_key}`)),
		);
	};
};
