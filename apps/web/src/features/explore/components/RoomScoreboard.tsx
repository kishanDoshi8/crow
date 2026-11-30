import { useId, useState } from "react";
import { ChevronDownIcon, TrophyIcon } from "lucide-react";
import type { PublicRoom, PublicRoomStanding } from "@/shared/lib/api";
import { PublicStandings } from "@/features/explore/components/PublicStandings";
import { cn } from "@/shared/lib/utils";

// Net points as the standings show them: a real minus sign, and the outcome
// colours only for what's been won or lost.
function NetPoints({ value }: Readonly<{ value: number }>) {
	return (
		<span
			className={cn(
				"font-semibold tabular-nums",
				value > 0 && "text-win",
				value < 0 && "text-loss",
				value === 0 && "text-muted-foreground",
			)}
		>
			{value > 0 ? "+" : value < 0 ? "−" : "±"}
			{Math.abs(value).toLocaleString()}
		</span>
	);
}

// The top of a public room: who's winning, before anything else. The series
// and the top three (the leader in gold); the full table opens in place.
// Tapping a name asks the visitor to sign in (onPlayer).
export function RoomScoreboard({
	data,
	onPlayer,
}: Readonly<{ data: PublicRoom; onPlayer: (username: string) => void }>) {
	const [expanded, setExpanded] = useState(false);
	const tableId = useId();
	const { series, room, standings } = data;
	const top = standings.filter((standing) => standing.is_ranked && standing.rank !== null).slice(0, 3);

	return (
		<section aria-label='Standings' className='overflow-hidden rounded-2xl border bg-card'>
			<div className='flex items-baseline justify-between gap-3 px-4 pt-3.5 pb-2'>
				<span className='min-w-0'>
					<span className='block truncate text-sm font-semibold'>
						{series ? series.title : "No series yet"}
					</span>
					<span className='block text-xs text-muted-foreground'>
						{series?.status === "completed"
							? "Final standings"
							: series
								? "Standings now"
								: "Standings start with the first series"}
					</span>
				</span>
				<span className='shrink-0 text-xs text-muted-foreground tabular-nums'>
					{room.member_count} of {room.member_limit} players
				</span>
			</div>

			{top.length > 0 ? (
				<ol>
					{top.map((standing, index) => (
						<li key={`${standing.rank}-${standing.username}`}>
							<LeaderRow standing={standing} isLeader={index === 0} onPlayer={onPlayer} />
						</li>
					))}
				</ol>
			) : series ? (
				<p className='border-t px-4 py-3 text-sm text-muted-foreground'>
					Nobody's ranked yet. Players show up here once they have results and enough picks.
				</p>
			) : null}

			{series && standings.length > 0 ? (
				<>
					<button
						type='button'
						aria-expanded={expanded}
						aria-controls={tableId}
						onClick={() => setExpanded((open) => !open)}
						className='flex min-h-11 w-full items-center justify-center gap-1.5 border-t text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50'
					>
						{expanded ? "Hide full standings" : "See full standings"}
						<ChevronDownIcon
							className={cn("size-4 transition-transform motion-reduce:transition-none", expanded && "rotate-180")}
							aria-hidden='true'
						/>
					</button>
					{expanded ? (
						<div id={tableId} className='border-t bg-background p-3'>
							<PublicStandings data={data} onPlayer={onPlayer} showHeading={false} />
						</div>
					) : null}
				</>
			) : null}
		</section>
	);
}

function LeaderRow({
	standing,
	isLeader,
	onPlayer,
}: Readonly<{ standing: PublicRoomStanding; isLeader: boolean; onPlayer: (username: string) => void }>) {
	return (
		<button
			type='button'
			onClick={() => onPlayer(standing.username)}
			className={cn(
				"grid min-h-12 w-full grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-2 border-t px-4 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50",
				isLeader && "bg-rank-1/10 hover:bg-rank-1/15",
			)}
		>
			<span
				className={cn(
					"text-base font-bold tabular-nums",
					isLeader ? "text-rank-1" : "text-muted-foreground",
				)}
			>
				{standing.rank}
			</span>
			<span className='flex min-w-0 items-center gap-1.5'>
				<span className={cn("truncate", isLeader ? "text-base font-bold" : "text-sm font-medium")}>
					{standing.username}
				</span>
				{isLeader ? <TrophyIcon className='size-3.5 shrink-0 text-rank-1' aria-label='Leading' /> : null}
			</span>
			<span className={isLeader ? "text-base" : "text-sm"}>
				<NetPoints value={standing.net_profit} />
			</span>
		</button>
	);
}
