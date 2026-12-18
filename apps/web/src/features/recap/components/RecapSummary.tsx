import { m } from "framer-motion";
import { ChevronRightIcon, TrophyIcon } from "lucide-react";
import { useEffect } from "react";
import { haptic } from "@/shared/lib/effects";
import type { RecapStanding } from "@/shared/lib/api";
import { cn, formatSignedPoints, ordinal } from "@/shared/lib/utils";
import { Burst } from "@/shared/ui";
import { CrowTile } from "@/shared/ui/crow-mark";
import type { RecapSummary as Summary } from "@/features/recap/lib/recap";
import { CountTo } from "@/features/recap/components/CountTo";

function toneOf(net: number) {
	if (net > 0) return "text-win";
	if (net < 0) return "text-loss";
	return "text-muted-foreground";
}

// "3rd · 12 pts behind Maya", "1st · 18 pts ahead of Jon": your place and
// the one player to chase. A target, never a ranking of everyone.
function chaseLine(standing: RecapStanding | undefined) {
	if (!standing?.rank) return null;
	const place = ordinal(standing.rank);
	const { rival } = standing;
	if (!rival) return place;
	if (rival.gap === 0) return `${place} · level with ${rival.username}`;
	return rival.ahead
		? `${place} · ${rival.gap.toLocaleString()} pts behind ${rival.username}`
		: `${place} · ${rival.gap.toLocaleString()} pts ahead of ${rival.username}`;
}

// The last card: the total across every room, your record and best call,
// where you stand in each room, and where there's something open to pick.
export function RecapSummary({
	summary,
	milestones = 0,
	standings = [],
	onOpenRoom,
}: Readonly<{
	summary: Summary;
	milestones?: number;
	standings?: RecapStanding[];
	onOpenRoom?: (roomCode: string) => void;
}>) {
	const standingFor = (roomId: string) => standings.find((standing) => standing.room_id === roomId);
	// The room with the most questions still open for you.
	const open = standings
		.filter((standing) => standing.open_questions > 0)
		.sort((a, b) => b.open_questions - a.open_questions)[0];
	const up = summary.net > 0 || (summary.rooms.length === 0 && milestones > 0);
	const milestoneLine =
		milestones > 0 ? `${milestones} new ${milestones === 1 ? "milestone" : "milestones"}` : null;

	useEffect(() => {
		haptic(up ? "win" : "tap");
	}, [up]);

	return (
		<article className='relative flex h-[min(66dvh,560px)] [@media(max-height:700px)]:h-[76dvh] w-full flex-col overflow-hidden rounded-3xl border bg-card p-6 text-card-foreground shadow-2xl'>
			<div
				aria-hidden='true'
				className='pointer-events-none absolute inset-0'
				style={{
					background: up
						? "radial-gradient(110% 60% at 50% 0%, color-mix(in oklch, var(--win) 22%, transparent), transparent 70%)"
						: "radial-gradient(110% 60% at 50% 0%, color-mix(in oklch, var(--primary) 14%, transparent), transparent 70%)",
				}}
			/>

			<div className='relative flex flex-col items-center text-center'>
				{up ? <Burst count={44} spread={190} delay={0.2} /> : null}
				<m.div
					initial={{ scale: 0.5, rotate: -12, opacity: 0 }}
					animate={{ scale: 1, rotate: 0, opacity: 1 }}
					transition={{ type: "spring", stiffness: 300, damping: 16 }}
				>
					<CrowTile size={56} />
				</m.div>
				<h2 className='mt-4 text-sm font-semibold text-muted-foreground'>
					{summary.rooms.length > 1 ? `Across ${summary.rooms.length} rooms` : (summary.rooms[0]?.name ?? "Your milestones")}
				</h2>
				{summary.rooms.length === 0 ? (
					<p className='mt-2 text-4xl font-black text-rank-1'>{milestoneLine}</p>
				) : summary.settled > 0 ? (
					<>
						<p className={cn("mt-1 text-6xl font-black tabular-nums", toneOf(summary.net))}>
							<CountTo value={summary.net} format={formatSignedPoints} duration={1.2} delay={0.2} />
							<span className='ml-1 text-2xl font-bold'>pts</span>
						</p>
						<p className='mt-1 text-sm font-medium'>
							You called {summary.called} of {summary.settled}
						</p>
					</>
				) : (
					<>
						<p className='mt-2 text-4xl font-black'>Points back</p>
						<p className='mt-1 text-sm text-muted-foreground'>Everyone gets their points back.</p>
					</>
				)}
				{summary.rooms.length > 0 && milestoneLine ? (
					<p className='mt-1 text-sm font-semibold text-rank-1'>{milestoneLine}</p>
				) : null}
			</div>

			{summary.best ? (
				<m.div
					className='relative mt-5 flex items-center gap-3 rounded-2xl border border-win/40 bg-win/10 p-3'
					initial={{ opacity: 0, y: 8 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ delay: 0.5 }}
				>
					<span className='flex size-9 shrink-0 items-center justify-center rounded-full bg-win/20 text-win'>
						<TrophyIcon className='size-4.5' />
					</span>
					<div className='min-w-0 flex-1'>
						<p className='text-xs text-muted-foreground'>Best call</p>
						<p className='truncate text-sm font-semibold'>{summary.best.title}</p>
					</div>
					<span className='shrink-0 text-sm font-bold text-win tabular-nums'>
						{formatSignedPoints(summary.best.net)}
					</span>
				</m.div>
			) : null}

			{summary.rooms.length > 0 ? (
				<ul className='relative mt-4 flex min-h-0 flex-col divide-y overflow-y-auto'>
					{summary.rooms.map((room, i) => {
						const chase = chaseLine(standingFor(room.id));
						// One room: its points are the big number already.
						if (summary.rooms.length === 1 && !chase) return null;
						return (
							<m.li
								key={room.id}
								className='flex items-center justify-between gap-3 py-2 text-sm'
								initial={{ opacity: 0, x: -8 }}
								animate={{ opacity: 1, x: 0 }}
								transition={{ delay: 0.6 + i * 0.06 }}
							>
								<span className='min-w-0'>
									<span className='block truncate'>{room.name}</span>
									{chase ? (
										<span className='block truncate text-xs text-muted-foreground tabular-nums'>{chase}</span>
									) : null}
								</span>
								{summary.rooms.length > 1 ? (
									<span className={cn("shrink-0 font-semibold tabular-nums", toneOf(room.net))}>
										{formatSignedPoints(room.net)}
									</span>
								) : null}
							</m.li>
						);
					})}
				</ul>
			) : null}

			{open && onOpenRoom ? (
				<m.button
					type='button'
					onClick={() => onOpenRoom(open.room_code)}
					className='relative mt-auto flex w-full items-center gap-3 rounded-2xl border bg-muted/40 px-3.5 py-3 text-left hover:bg-muted/70'
					initial={{ opacity: 0, y: 8 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ delay: 0.9 }}
				>
					<span className='min-w-0 flex-1'>
						<span className='block text-sm font-semibold'>
							{open.open_questions === 1 ? "1 question to pick" : `${open.open_questions} questions to pick`}
						</span>
						<span className='block truncate text-xs text-muted-foreground'>{open.room_name}</span>
					</span>
					<span className='shrink-0 text-sm font-semibold text-primary'>Call it</span>
					<ChevronRightIcon className='size-4 shrink-0 text-primary' aria-hidden='true' />
				</m.button>
			) : null}
		</article>
	);
}
