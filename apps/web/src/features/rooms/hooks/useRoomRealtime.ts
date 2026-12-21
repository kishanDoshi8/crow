import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/shared/lib/supabase";
import { milestonesRecapKey, resultsRecapKey, roomKeys } from "@/shared/constants/queryKeys";
import { invalidateRoomResults } from "@/shared/lib/roomCache";
import { PICK_CHANNEL_CONFIG, PICK_EVENT, pickChannelTopic } from "@/shared/lib/roomBroadcast";

// Changes arrive in bursts: revealing one result updates the prediction,
// every bettor's wallet and room stats, and the feed, all at once. Each kind
// of refresh is noted and run once per burst, a moment after the first event.
const BURST_MS = 250;
// Who's in refreshes at most this often from others' picks.
const PICK_REFRESH_MS = 3_000;

// Keeps a room's data live while it's open. Results refresh wallets,
// standings and history; member changes refresh the member list; the feed
// refreshes itself. After the socket reconnects (phones pause it in the
// background) everything catches up, since events sent meanwhile are lost.
export function useRoomRealtime(roomId: string | null) {
	const queryClient = useQueryClient();

	useEffect(() => {
		if (!roomId) return;

		const dirty = {
			results: false,
			activities: false,
			members: false,
			history: false,
			picks: false,
			predictions: new Set<string>(),
			talk: new Set<string>(),
		};
		let timer: ReturnType<typeof setTimeout> | null = null;

		const flush = () => {
			timer = null;
			if (dirty.results) invalidateRoomResults(queryClient, roomId);
			if (dirty.members) {
				// Members and roles come with the by-code room query.
				queryClient.invalidateQueries({
					predicate: (query) =>
						query.queryKey[0] === roomKeys.all[0] &&
						query.queryKey[1] === "code" &&
						(query.state.data as { id?: string } | undefined)?.id === roomId,
				});
			}
			if (dirty.activities) {
				queryClient.invalidateQueries({
					predicate: (query) =>
						query.queryKey[0] === roomKeys.all[0] &&
						query.queryKey[1] === roomId &&
						query.queryKey[2] === "activities",
				});
			}
			// Who's in and the pick counts, on every question in the room.
			if (dirty.picks) {
				queryClient.invalidateQueries({ queryKey: roomKeys.pickCounts(roomId) });
			}
			if (dirty.history) {
				queryClient.invalidateQueries({ queryKey: ["prediction-history", roomId] });
			}
			// A result or milestone may be the player's: the in-app cards look.
			if (dirty.predictions.size > 0) {
				queryClient.invalidateQueries({ queryKey: resultsRecapKey });
			}
			if (dirty.activities) {
				queryClient.invalidateQueries({ queryKey: milestonesRecapKey });
			}
			for (const predictionId of dirty.predictions) {
				queryClient.invalidateQueries({
					queryKey: roomKeys.prediction(roomId, predictionId),
				});
			}
			dirty.results = false;
			dirty.activities = false;
			dirty.members = false;
			dirty.history = false;
			dirty.picks = false;
			dirty.predictions.clear();
			for (const predictionId of dirty.talk) {
				queryClient.invalidateQueries({ queryKey: roomKeys.talk(roomId, predictionId) });
			}
			dirty.talk.clear();
		};

		const mark = (change: (d: typeof dirty) => void) => {
			change(dirty);
			timer ??= setTimeout(flush, BURST_MS);
		};

		// Someone else picked (see announcePick). Only members can send on the
		// pick channel, but the nudge is still trusted for nothing: it only
		// refreshes who's in on a question this app is showing, at most once
		// every few seconds.
		let lastPickRefresh = 0;
		let pickTimer: ReturnType<typeof setTimeout> | null = null;
		const onPick = (payload: unknown) => {
			const predictionId = (payload as { predictionId?: unknown } | null)?.predictionId;
			if (typeof predictionId !== "string") return;
			const shown = queryClient
				.getQueryCache()
				.findAll({ queryKey: roomKeys.pickCounts(roomId) })
				.some((query) => query.queryKey.includes(predictionId));
			if (!shown || pickTimer) return;
			const wait = Math.max(0, lastPickRefresh + PICK_REFRESH_MS - Date.now());
			pickTimer = setTimeout(() => {
				pickTimer = null;
				lastPickRefresh = Date.now();
				mark((d) => {
					d.picks = true;
				});
			}, wait);
		};

		// Its own channel, so if joining it is ever refused only the nudges
		// stop, not the room's other live updates.
		let pickHasSubscribed = false;
		const pickChannel = supabase
			.channel(pickChannelTopic(roomId), PICK_CHANNEL_CONFIG)
			.on("broadcast", { event: PICK_EVENT }, ({ payload }) => onPick(payload))
			.subscribe((status) => {
				if (status !== "SUBSCRIBED") return;
				// Nudges sent while away are lost: catch up after a reconnect.
				if (pickHasSubscribed) {
					mark((d) => {
						d.picks = true;
					});
				}
				pickHasSubscribed = true;
			});

		let hasSubscribed = false;
		const channel = supabase
			.channel(`room:${roomId}`)
			.on(
				"postgres_changes",
				{
					event: "*",
					schema: "public",
					table: "room_members",
					filter: `room_id=eq.${roomId}`,
				},
				// Joins, leaves and roles, and the winnings and streaks that
				// standings show.
				() => mark((d) => {
					d.members = true;
					d.results = true;
				}),
			)
			.on(
				"postgres_changes",
				{
					event: "*",
					schema: "public",
					table: "predictions",
					filter: `room_id=eq.${roomId}`,
				},
				(payload) => mark((d) => {
					d.results = true;
					const predictionId =
						(payload.new as { id?: string } | null)?.id ??
						(payload.old as { id?: string } | null)?.id;
					if (predictionId) d.predictions.add(predictionId);
				}),
			)
			.on(
				"postgres_changes",
				{
					event: "*",
					schema: "public",
					table: "room_activities",
					filter: `room_id=eq.${roomId}`,
				},
				() => mark((d) => {
					d.activities = true;
				}),
			)
			// Room talk: a reaction or phrase refreshes that prediction (its
			// talk lives under its key) and the history cards' counts.
			.on(
				"postgres_changes",
				{
					event: "*",
					schema: "public",
					table: "prediction_reactions",
					filter: `room_id=eq.${roomId}`,
				},
				(payload) => mark((d) => {
					d.history = true;
					const predictionId =
						(payload.new as { prediction_id?: string } | null)?.prediction_id ??
						(payload.old as { prediction_id?: string } | null)?.prediction_id;
					if (predictionId) d.talk.add(predictionId);
				}),
			)
			.on(
				"postgres_changes",
				{
					event: "INSERT",
					schema: "public",
					table: "prediction_posts",
					filter: `room_id=eq.${roomId}`,
				},
				(payload) => mark((d) => {
					d.history = true;
					const predictionId = (payload.new as { prediction_id?: string } | null)?.prediction_id;
					if (predictionId) d.talk.add(predictionId);
				}),
			)
			.subscribe((status) => {
				if (status !== "SUBSCRIBED") return;
				// The first subscribe needs no catch-up; a reconnect does.
				if (hasSubscribed) {
					mark((d) => {
						d.results = true;
						d.activities = true;
						d.members = true;
						d.picks = true;
					});
				}
				hasSubscribed = true;
			});

		return () => {
			if (timer) clearTimeout(timer);
			if (pickTimer) clearTimeout(pickTimer);
			supabase.removeChannel(channel);
			supabase.removeChannel(pickChannel);
		};
	}, [roomId, queryClient]);
}

export function useRoomBetRealtime(
	roomId: string,
	predictionId: string | null,
) {
	const queryClient = useQueryClient();

	useEffect(() => {
		if (!predictionId) return;

		const channel = supabase
			.channel(`prediction:${predictionId}`)
			.on(
				"postgres_changes",
				{
					event: "*",
					schema: "public",
					table: "bets",
					filter: `prediction_id=eq.${predictionId}`,
				},
				() => {
					queryClient.invalidateQueries({
						queryKey: roomKeys.prediction(roomId, predictionId),
					});
				},
			)
			.subscribe();

		return () => {
			supabase.removeChannel(channel);
		};
	}, [roomId, predictionId, queryClient]);
}
