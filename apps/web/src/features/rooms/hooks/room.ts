import { clearReferral, peekReferral } from "@/shared/lib/referral";
import {
	cancelJoinRequest,
	createRoom,
	decideJoinRequest,
	getExploreRooms,
	getPlayerRooms,
	joinRoom,
	markRoomActivitiesSeen,
	spectateRoom,
} from "@/shared/lib/api";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { roomKeys } from "@/shared/constants/queryKeys";
import type { Room } from "@/features/rooms/types/types";
import { playerQueryKey } from "@/shared/constants/queryKeys";

export const useRoom = (roomCode?: string) => {
    return useQuery({
        queryKey: roomKeys.byCode(roomCode ?? ""),
        queryFn: () => spectateRoom(roomCode ?? ""),
        enabled: !!roomCode,
        refetchInterval: 5 * 60 * 1000, // Refetch room data every 5 minutes
    });
}

// The join screen. The saved cache can bring back an old "request sent"
// room, so it always checks on open, and while a request waits it keeps
// checking, so an accepted player moves into the room without reloading.
export const useJoinScreenRoom = (roomCode?: string) => {
    return useQuery({
        queryKey: roomKeys.byCode(roomCode ?? ""),
        queryFn: () => spectateRoom(roomCode ?? ""),
        enabled: !!roomCode,
        refetchOnMount: "always",
        refetchOnWindowFocus: "always",
        refetchInterval: (query) =>
            query.state.data?.has_pending_request ? 15_000 : 5 * 60 * 1000,
    });
}

type CreateRoomParams = {
    roomName: string;
}

export const useCreateRoom = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ roomName }: CreateRoomParams) => createRoom(roomName),
        onSuccess: (data) => {
            queryClient.setQueryData(roomKeys.byCode(data.code), data);
        },
    });
}

// Joins, or asks to join a room that approves new members. `ref` says where
// they found it (e.g. "explore"); otherwise the link they arrived with.
export const useJoinRoom = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ roomCode, ref }: { roomCode: string; ref?: string | null }) =>
            joinRoom(roomCode, ref ?? peekReferral()),
        onSuccess: (data) => {
            clearReferral();
            if (data.membership === "member") {
                queryClient.setQueryData(roomKeys.byCode(data.code), data);
            }
            void Promise.all([
                queryClient.invalidateQueries({
                    predicate: (query) => query.queryKey[0] === roomKeys.all[0],
                }),
                queryClient.invalidateQueries({ queryKey: playerQueryKey }),
            ]);
        },
    });
}

export const usePlayerRooms = (player_id: string) => {
    return useQuery({
        queryKey: roomKeys.byPlayer(player_id),
        queryFn: () => getPlayerRooms(player_id),
        retry: false,
        enabled: !!player_id,
    });
}

export const useMarkRoomActivitiesSeen = (roomCode?: string, roomId?: string) => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: () => markRoomActivitiesSeen(roomId ?? ""),
        // Hide the dot straight away, then confirm with the server.
        onMutate: () => {
            if (roomCode) {
                queryClient.setQueryData<Room>(roomKeys.byCode(roomCode), (room) =>
                    room ? { ...room, has_unseen_activities: false } : room,
                );
            }
        },
        onSettled: () => {
            if (roomCode) {
                void queryClient.invalidateQueries({
                    queryKey: roomKeys.byCode(roomCode),
                });
            }
        },
    });
}

// Public rooms for Explore, busiest first. Signed out (`signedOut`), the
// list has no "you're in it" status, so it's kept under its own key.
export const useExploreRooms = (search: string, enabled = true, signedOut = false) => {
    return useQuery({
        queryKey: [...roomKeys.all, "explore", signedOut ? "public" : "mine", search] as const,
        queryFn: () => getExploreRooms(search),
        enabled,
        placeholderData: keepPreviousData,
    });
}

// Refreshes what a join request changes: the room (members, your pending
// request), Explore, the staff's queue and your room list.
const refreshAfterJoinRequest = (queryClient: ReturnType<typeof useQueryClient>) =>
    queryClient.invalidateQueries({
        predicate: (query) => query.queryKey[0] === roomKeys.all[0],
    });

export const useCancelJoinRequest = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ roomId }: { roomId: string; roomCode?: string }) => cancelJoinRequest(roomId),
        // The join screen offers Join again straight away; back if it fails.
        onMutate: async ({ roomCode }) => {
            if (!roomCode) return { previous: undefined };
            const key = roomKeys.byCode(roomCode);
            await queryClient.cancelQueries({ queryKey: key });
            const previous = queryClient.getQueryData<Room>(key);
            if (previous) {
                queryClient.setQueryData<Room>(key, { ...previous, has_pending_request: false });
            }
            return { previous };
        },
        onError: (_error, { roomCode }, context) => {
            if (roomCode && context?.previous) {
                queryClient.setQueryData(roomKeys.byCode(roomCode), context.previous);
            }
        },
        onSettled: () => refreshAfterJoinRequest(queryClient),
    });
}

export const useDecideJoinRequest = (roomId: string) => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ playerId, accept }: { playerId: string; accept: boolean }) =>
            decideJoinRequest(roomId, playerId, accept),
        onSuccess: () => refreshAfterJoinRequest(queryClient),
    });
}
