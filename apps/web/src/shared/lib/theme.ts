// The app's colour themes (Settings > Theme). Each one is a
// `.dark[data-theme="..."]` block in shared/assets/styles/global.css; Classic
// is plain `.dark`. The choice is saved to the player's account (set_theme)
// and cached on this device so it applies before the first paint (the inline
// script in index.html reads the same key).
// Keep THEMES in sync with global.css and the player_preferences theme check.

export const THEMES = [
	{
		id: "classic",
		name: "Classic",
		description: "Crow's rose and orange",
		// <meta name="theme-color"> can't read CSS variables, so the
		// background is repeated here as hex.
		themeColor: "#09090b",
	},
	{
		id: "harbour",
		name: "Harbour blue",
		description: "Soft steel blue with amber",
		themeColor: "#080e16",
	},
	{
		id: "deep_teal",
		name: "Deep teal",
		description: "Muted teal with peach",
		themeColor: "#060f11",
	},
	{
		id: "electric_cyan",
		name: "Electric cyan",
		description: "Bright cyan with gold",
		themeColor: "#060c0f",
	},
	{
		id: "floodlight",
		name: "Floodlight",
		description: "Lemon on navy",
		themeColor: "#050f23",
	},
	{
		id: "rookery",
		name: "Rookery",
		description: "Periwinkle on blue-black",
		themeColor: "#090c14",
	},
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export const DEFAULT_THEME: ThemeId = "classic";

// Same key as the boot script in index.html.
const STORAGE_KEY = "crow:theme";

export function isThemeId(value: unknown): value is ThemeId {
	return THEMES.some((theme) => theme.id === value);
}

export function readCachedTheme(): ThemeId {
	try {
		const saved = globalThis.localStorage?.getItem(STORAGE_KEY);
		return isThemeId(saved) ? saved : DEFAULT_THEME;
	} catch {
		return DEFAULT_THEME;
	}
}

// Paints the theme now and remembers it on this device.
export function applyTheme(theme: ThemeId) {
	const root = document.documentElement;
	if (theme === DEFAULT_THEME) delete root.dataset.theme;
	else root.dataset.theme = theme;

	const color = THEMES.find((t) => t.id === theme)?.themeColor;
	const meta = document.querySelector('meta[name="theme-color"]');
	if (color && meta) meta.setAttribute("content", color);

	try {
		if (theme === DEFAULT_THEME) globalThis.localStorage?.removeItem(STORAGE_KEY);
		else globalThis.localStorage?.setItem(STORAGE_KEY, theme);
	} catch {
		// Private mode or storage blocked: the theme still applies this visit.
	}
}
