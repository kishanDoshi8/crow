import { useEffect, useState } from "react";
import { cn } from "@/shared/lib/utils";
import { CrowTile } from "@/shared/ui/crow-mark";
// The splash's tile (index.html): the app icon's own colours.
import splashTile from "../../../favicon.svg";

// When the last loader went away. Loaders often hand over to each other
// (the splash, then signing in, then the room): one that follows straight on
// shows at once instead of fading in again, so the crow never blinks. Starts
// as the moment the app's code ran, when the splash was up.
let lastShownAt = typeof performance === "undefined" ? 0 : performance.now();
const HAND_OVER_MS = 500;
// The first loader to take over from the splash, once per page load.
let splashWaiting = true;

// The app's one loading look: the crow tile, breathing (CSS only, so it works
// before the animation code loads), with an optional line under it. It shows
// after a beat, so a quick load never flashes it. Matches the splash in
// index.html. The splash can only wear the app icon's colours (the theme
// isn't loaded yet), so the loader that takes over from it starts in those
// and fades into the player's theme: the crow putting on your colours as
// the app wakes up. On the default theme the two match and nothing shows.

export function CrowLoader({
	label,
	size = 56,
	className,
}: Readonly<{ label?: string; size?: number; className?: string }>) {
	const [instant] = useState(() => performance.now() - lastShownAt < HAND_OVER_MS);
	const [fromSplash] = useState(() => {
		const handOver = instant && splashWaiting;
		splashWaiting = false;
		return handOver;
	});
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
			<div className='crow-loader-tile relative'>
				<CrowTile size={size} />
				{fromSplash ? (
					<img
						src={splashTile}
						alt=''
						width={size}
						height={size}
						className='crow-loader-splash absolute inset-0 block'
					/>
				) : null}
			</div>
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
