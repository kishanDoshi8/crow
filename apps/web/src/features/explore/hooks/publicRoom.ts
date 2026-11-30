import { useQuery } from "@tanstack/react-query";
import { getPublicRoom } from "@/shared/lib/api";

const publicRoomKey = (roomCode: string) => ["publicRoom", roomCode] as const;

// The room doesn't exist, isn't public or has closed: the server can't say
// which, on purpose, and asking again won't change it.
export function isRoomNotFound(error: unknown) {
	return (error as { code?: string } | null)?.code === "P0002";
}

// A public room, read only, for visitors who aren't signed in. Refreshes
// every couple of minutes so open questions and results stay current.
export const usePublicRoom = (roomCode: string | undefined, enabled = true) =>
	useQuery({
		queryKey: publicRoomKey(roomCode ?? ""),
		queryFn: () => getPublicRoom(roomCode ?? ""),
		enabled: enabled && !!roomCode,
		retry: (failureCount, error) => !isRoomNotFound(error) && failureCount < 2,
		refetchInterval: 2 * 60 * 1000,
	});
