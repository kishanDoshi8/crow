import type {
  PreferenceResponse,
  PreferenceSettings,
  RoomPreferenceOverrides} from "@/shared/lib/api";
import {
  getPreferences,
  markHowToPlaySeen,
  resetRoomPreferences,
  setTheme,
  updateGlobalPreferences,
  updateRoomPreferences,
} from "@/shared/lib/api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { globalPreferencesQueryKey, roomKeys } from "@/shared/constants/queryKeys";
import { applyTheme, isThemeId, readCachedTheme, type ThemeId } from "@/shared/lib/theme";

// Every room's preferences query, so a change to the defaults refreshes them.
const isRoomPreferencesKey = (queryKey: readonly unknown[]) =>
  queryKey[0] === roomKeys.all[0] && queryKey.at(-1) === "preferences";

const mergeEffective = (
  global: PreferenceSettings,
  roomOverrides: RoomPreferenceOverrides,
): PreferenceSettings => ({
  prediction_live: roomOverrides.prediction_live ?? global.prediction_live,
  prediction_locked: roomOverrides.prediction_locked ?? global.prediction_locked,
  deadline_1h: roomOverrides.deadline_1h ?? global.deadline_1h,
  result_revealed: roomOverrides.result_revealed ?? global.result_revealed,
  weekly_points_claim:
    roomOverrides.weekly_points_claim ?? global.weekly_points_claim,
  result_needed: roomOverrides.result_needed ?? global.result_needed,
  dark_mode: roomOverrides.dark_mode ?? global.dark_mode,
  sounds_enabled: roomOverrides.sounds_enabled ?? global.sounds_enabled,
});

export const usePreferences = (roomId: string) => {
  return useQuery({
    queryKey: roomKeys.preferences(roomId),
    queryFn: () => getPreferences(roomId),
    enabled: !!roomId,
  });
};

// The player's account-wide settings (no room): theme and notification defaults.
export const useGlobalPreferences = (enabled = true) => {
  return useQuery({
    queryKey: globalPreferencesQueryKey,
    queryFn: () => getPreferences(),
    enabled,
  });
};

export const useUpdateGlobalPreferences = () => {
  const queryClient = useQueryClient();
  const queryKey = globalPreferencesQueryKey;

  return useMutation({
    mutationFn: (preferences: PreferenceSettings) =>
      updateGlobalPreferences(preferences),
    onMutate: async (preferences) => {
      await queryClient.cancelQueries({ queryKey });

      const previous = queryClient.getQueryData<PreferenceResponse>(queryKey);
      if (previous) {
        queryClient.setQueryData<PreferenceResponse>(queryKey, {
          ...previous,
          global: preferences,
          effective: preferences,
        });
      }

      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
      // A room's effective settings follow the defaults it doesn't override.
      queryClient.invalidateQueries({
        predicate: (query) => isRoomPreferencesKey(query.queryKey),
      });
    },
  });
};

// Saves the colour theme to the account. It's painted at once and put back
// if saving fails.
export const useSetTheme = () => {
  const queryClient = useQueryClient();
  const queryKey = globalPreferencesQueryKey;

  return useMutation({
    mutationFn: (theme: ThemeId) => setTheme(theme),
    onMutate: async (theme) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<PreferenceResponse>(queryKey);
      const previousTheme = readCachedTheme();
      applyTheme(theme);
      if (previous) {
        queryClient.setQueryData<PreferenceResponse>(queryKey, { ...previous, theme });
      }
      return { previous, previousTheme };
    },
    onError: (_error, _theme, context) => {
      if (!context) return;
      applyTheme(context.previousTheme);
      if (context.previous) queryClient.setQueryData(queryKey, context.previous);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });
};

// Signed-in pages: paint the theme saved to the account, so a choice made on
// another device shows up here too.
export const useThemeSync = () => {
  const { data } = useGlobalPreferences();
  const theme = data?.theme;
  useEffect(() => {
    if (isThemeId(theme)) applyTheme(theme);
  }, [theme]);
};

export const useUpdateRoomPreferences = (roomId: string) => {
  const queryClient = useQueryClient();
  const queryKey = roomKeys.preferences(roomId);

  return useMutation({
    mutationFn: (preferences: RoomPreferenceOverrides) =>
      updateRoomPreferences(roomId, preferences),
    onMutate: async (preferences) => {
      await queryClient.cancelQueries({ queryKey });

      const previous = queryClient.getQueryData<PreferenceResponse>(queryKey);
      if (previous) {
        queryClient.setQueryData<PreferenceResponse>(queryKey, {
          ...previous,
          room_overrides: preferences,
          effective: mergeEffective(previous.global, preferences),
        });
      }

      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });
};

export const useResetRoomPreferences = (roomId: string) => {
  const queryClient = useQueryClient();
  const queryKey = roomKeys.preferences(roomId);

  return useMutation({
    mutationFn: () => resetRoomPreferences(roomId),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey });

      const previous = queryClient.getQueryData<PreferenceResponse>(queryKey);
      if (previous) {
        const resetOverrides: RoomPreferenceOverrides = {
          prediction_live: null,
          prediction_locked: null,
          deadline_1h: null,
          result_revealed: null,
          weekly_points_claim: null,
          result_needed: null,
          dark_mode: null,
          sounds_enabled: null,
        };

        queryClient.setQueryData<PreferenceResponse>(queryKey, {
          ...previous,
          room_overrides: resetOverrides,
          effective: mergeEffective(previous.global, resetOverrides),
        });
      }

      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });
};

export const useMarkHowToPlaySeen = (roomId?: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => markHowToPlaySeen(),
    onMutate: async () => {
      if (!roomId) return;
      const queryKey = roomKeys.preferences(roomId);
      await queryClient.cancelQueries({ queryKey });

      const previous = queryClient.getQueryData<PreferenceResponse>(queryKey);
      if (previous) {
        queryClient.setQueryData<PreferenceResponse>(queryKey, {
          ...previous,
          has_seen_how_to_play: true,
        });
      }
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (!roomId || !context?.previous) return;
      const queryKey = roomKeys.preferences(roomId);
      queryClient.setQueryData(queryKey, context.previous);
    },
    onSettled: () => {
      if (roomId) {
        queryClient.invalidateQueries({ queryKey: roomKeys.preferences(roomId) });
      }
    },
  });
};

