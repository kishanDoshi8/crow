import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	getMyResultsRecap,
	getMyTopCrows,
	getMyTopUps,
	getMyUnseenMilestones,
	markMilestonesSeen,
	markResultsSeen,
	type RecapMilestone,
	type RecapResult,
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
