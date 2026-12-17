import { useSyncExternalStore } from "react";
import { localStorageKeys } from "@/shared/constants/queryKeys";

// Device-local switches for the game's effects: vibration, and the results
// recap that opens with the app. Both are on unless turned off in Settings.

export type EffectSetting = "haptics" | "resultsRecap";

const listeners = new Set<() => void>();

function storageKey(setting: EffectSetting) {
	return localStorageKeys.userPreference[setting];
}

export function isEffectOn(setting: EffectSetting) {
	try {
		return localStorage.getItem(storageKey(setting)) !== "off";
	} catch {
		return true;
	}
}

export function setEffectOn(setting: EffectSetting, on: boolean) {
	try {
		if (on) localStorage.removeItem(storageKey(setting));
		else localStorage.setItem(storageKey(setting), "off");
	} catch {
		// Private mode: the switch lasts until the page closes.
	}
	for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function useEffectSetting(setting: EffectSetting) {
	return useSyncExternalStore(
		subscribe,
		() => isEffectOn(setting),
		() => true,
	);
}

// Vibration patterns (ms on, off, on...). Short and light: a nudge that
// something happened, never a buzz that nags. Phones without vibration
// (iPhone Safari) and the Vibration setting off simply skip them.
const PATTERNS = {
	// A button press or a step forward.
	tap: 12,
	// A tick while a result is about to show.
	tick: 7,
	// A pick locked in.
	confirm: [12, 40, 18],
	// You called it.
	win: [18, 50, 18, 50, 45],
	// A rare call: few others saw it coming.
	bigWin: [25, 40, 25, 40, 25, 40, 90],
	// You missed it: one low thud.
	loss: [70],
	// Called off, points back.
	neutral: [10, 60, 10],
} as const;

export type HapticPattern = keyof typeof PATTERNS;

export function haptic(pattern: HapticPattern) {
	if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
	if (!isEffectOn("haptics")) return;
	try {
		navigator.vibrate(PATTERNS[pattern] as number | number[]);
	} catch {
		// Some browsers throw before the first tap on the page; nothing to do.
	}
}
