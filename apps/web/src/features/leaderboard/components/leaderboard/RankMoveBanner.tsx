import { AnimatePresence, m } from "framer-motion";
import { ArrowDownIcon, ArrowUpIcon, CrownIcon, XIcon } from "lucide-react";
import { cn, ordinal } from "@/shared/lib/utils";
import { Burst } from "@/shared/ui";
import type { RankMove } from "@/features/leaderboard/hooks/rankReplay";

function placesLabel(count: number) {
	return `${count} ${count === 1 ? "place" : "places"}`;
}

// Your place moving, said once above the table: up gets a little party,
// down is said plainly.
export function RankMoveBanner({
	move,
	onDismiss,
}: Readonly<{ move: RankMove | null; onDismiss: () => void }>) {
	return (
		<AnimatePresence initial={false}>
			{move ? <Banner key={`${move.from}-${move.to}`} move={move} onDismiss={onDismiss} /> : null}
		</AnimatePresence>
	);
}

function Banner({ move, onDismiss }: Readonly<{ move: RankMove; onDismiss: () => void }>) {
	const up = move.to < move.from;
	const top = up && move.to === 1;
	const places = Math.abs(move.from - move.to);
	const Icon = top ? CrownIcon : up ? ArrowUpIcon : ArrowDownIcon;

	let title = `Down ${placesLabel(places)}. You're ${ordinal(move.to)} now.`;
	if (top) title = "Top crow. You're 1st now.";
	else if (up) title = `Up ${placesLabel(places)}. You're ${ordinal(move.to)} now.`;

	return (
		<m.div
			role='status'
			className={cn(
				"relative flex items-center gap-3 rounded-2xl border px-3.5 py-3",
				up ? "border-win/40 bg-win/10" : "bg-card",
			)}
			initial={{ opacity: 0, y: -10, scale: 0.96 }}
			animate={{ opacity: 1, y: 0, scale: 1 }}
			exit={{ opacity: 0, y: -6, scale: 0.98 }}
			transition={{ type: "spring", stiffness: 420, damping: 26 }}
		>
			{up ? <Burst count={top ? 40 : 22} spread={top ? 150 : 100} /> : null}
			<m.span
				className={cn(
					"flex size-9 shrink-0 items-center justify-center rounded-full",
					top ? "bg-rank-1/20 text-rank-1" : up ? "bg-win/20 text-win" : "bg-muted text-muted-foreground",
				)}
				initial={{ y: up ? 12 : -12, opacity: 0 }}
				animate={{ y: 0, opacity: 1 }}
				transition={{ type: "spring", stiffness: 500, damping: 14, delay: 0.1 }}
			>
				<Icon className='size-4.5' strokeWidth={2.5} aria-hidden='true' />
			</m.span>
			<p className='min-w-0 flex-1'>
				<span className='block text-sm font-semibold'>{title}</span>
				<span className='block text-xs text-muted-foreground'>Since you last looked</span>
			</p>
			<button
				type='button'
				onClick={onDismiss}
				aria-label='Dismiss'
				className='-mr-1 flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground'
			>
				<XIcon className='size-4' />
			</button>
		</m.div>
	);
}
