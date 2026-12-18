import { useEffect, useState } from "react";
import { cn } from "@/shared/lib/utils";
import { CrowTile } from "@/shared/ui/crow-mark";

// The app's one loading look: the crow tile, breathing (CSS only, so it works
// before the animation code loads), with an optional line under it. It shows
// after a beat, so a quick load never flashes it. Matches the splash in
// index.html, so the hand-over from page load to app is seamless.
// When the last loader went away. Loaders often hand over to each other
// (the splash, then signing in, then the room): one that follows straight on
// shows at once instead of fading in again, so the crow never blinks. Starts
// as the moment the app's code ran, when the splash was up.
let lastShownAt = typeof performance === "undefined" ? 0 : performance.now();
const HAND_OVER_MS = 500;

export function CrowLoader({
	label,
	size = 56,
	className,
}: Readonly<{ label?: string; size?: number; className?: string }>) {
	const [instant] = useState(() => performance.now() - lastShownAt < HAND_OVER_MS);
	useEffect(
		() => () => {
			lastShownAt = performance.now();
		},
		[],
	);

	return (
		<div
			role='status'
			className={cn("crow-loader flex flex-col items-center gap-4", instant && "crow-loader-instant", className)}
		>
			<CrowTile size={size} className='crow-loader-tile' />
			{label ? (
				<p className='text-sm font-medium text-muted-foreground'>{label}</p>
			) : (
				<span className='sr-only'>Loading</span>
			)}
		</div>
	);
}

// A whole page waiting on something: the loader in the middle of the screen.
export function PageLoader({ label, className }: Readonly<{ label?: string; className?: string }>) {
	return (
		<div className={cn("flex h-dvh items-center justify-center p-4", className)}>
			<CrowLoader label={label} />
		</div>
	);
}
