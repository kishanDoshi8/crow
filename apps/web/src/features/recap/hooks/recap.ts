import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getMyResultsRecap, markResultsSeen, type RecapResult } from "@/shared/lib/api";
import { resultsRecapKey } from "@/shared/constants/queryKeys";

// Unseen results from every room, for the recap when the app opens. Fetched
// when asked (on open and on coming back to the app), not on every focus.
export const useResultsRecap = (enabled: boolean) =>
	useQuery({
		queryKey: resultsRecapKey,
		queryFn: getMyResultsRecap,
		enabled,
		staleTime: 0,
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
	});

// The recap was watched or skipped: its results count as seen, here and on
// each room's Home results card.
export const useFinishRecap = () => {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (ids: string[]) => markResultsSeen(ids),
		onMutate: (ids) => {
			queryClient.setQueryData<RecapResult[]>(resultsRecapKey, (rows) =>
				rows?.filter((row) => !ids.includes(row.prediction_id)),
			);
		},
		onSettled: () =>
			queryClient.invalidateQueries({
				predicate: (query) => query.queryKey.includes("unseenResults"),
			}),
	});
};
