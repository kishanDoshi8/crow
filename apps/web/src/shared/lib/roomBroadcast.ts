import { supabase } from "@/shared/lib/supabase";

// A room's private channel for pick nudges, separate from its main live
// channel (database changes, useRoomRealtime). Only the room's members may
// join or send on it: the policies on realtime.messages check membership
// (supabase/schemas/_final/realtime_policies.sql).
export const pickChannelTopic = (roomId: string) => `picks:${roomId}`;
export const PICK_CHANNEL_CONFIG = { config: { private: true } } as const;

// "Someone picked on this question." While picks are open, others' bets are
// hidden from the live feed (it follows the same rules as reading them), so
// the picker's app says so here instead. It carries only the question's id:
// others refetch who's in through the usual checked calls.
export const PICK_EVENT = "pick";

export function announcePick(roomId: string, predictionId: string) {
	// Only on the channel the room page already holds open; never a new one.
	const topic = `realtime:${pickChannelTopic(roomId)}`;
	const channel = supabase.getChannels().find((c) => c.topic === topic);
	if (channel?.state !== "joined") return;
	void channel.send({ type: "broadcast", event: PICK_EVENT, payload: { predictionId } });
}
