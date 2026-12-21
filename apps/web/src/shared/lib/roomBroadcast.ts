import { supabase } from "@/shared/lib/supabase";

// The room's live channel (useRoomRealtime subscribes to it).
export const roomChannelTopic = (roomId: string) => `room:${roomId}`;

// "Someone picked on this question." While picks are open, others' bets are
// hidden from the live feed (it follows the same rules as reading them), so
// the picker's app says so on the room channel instead. It carries only the
// question's id: others refetch who's in through the usual checked calls,
// so a stray message can cause a refetch, nothing more.
export const PICK_EVENT = "pick";

export function announcePick(roomId: string, predictionId: string) {
	// Only on the channel the room page already holds open; never a new one.
	const topic = `realtime:${roomChannelTopic(roomId)}`;
	const channel = supabase.getChannels().find((c) => c.topic === topic);
	if (channel?.state !== "joined") return;
	void channel.send({ type: "broadcast", event: PICK_EVENT, payload: { predictionId } });
}
