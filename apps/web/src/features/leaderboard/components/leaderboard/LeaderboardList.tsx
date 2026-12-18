import { m } from "framer-motion";
import { useMemo } from "react";
import type { Rival } from "@/features/profile";
import { cn } from "@/shared/lib/utils";
import type { RankReplay } from "@/features/leaderboard/hooks/rankReplay";
import type { LeaderboardEntry } from "@/features/leaderboard/types/types";
import { rankingRuleLabel, splitStandings } from "@/features/leaderboard/lib/standings";
import {
	LeaderboardRow,
	STANDINGS_TABLE,
	StandingsHeading,
	StandingsListSkeleton,
} from "./LeaderboardRow";

type Props = {
	entries: LeaderboardEntry[];
	currentPlayerId: string;
	isLoading: boolean;
	onRowClick?: (playerId: string) => void;
	// The podium stands directly on the table: square off its top corners.
	attachTop?: boolean;
	// The standings replay (useRankReplay), shared with the podium: the table
	// shows its order and the player's row glows when it lands. Left out on
	// public pages, which just show the standings.
	replay?: RankReplay;
	// Your head-to-head records (useMyRivals): the players just above and
	// below you show theirs.
	rivals?: Rival[];
};

// Rows slide to their new place when the order changes.
const ROW_LAYOUT = { type: "spring", stiffness: 260, damping: 30 } as const;

// One series' table: everyone ranked (the podium's three included, so the
// list is complete), then the players still short of the minimum bets.
export function LeaderboardList({
	entries,
	currentPlayerId,
	isLoading,
	onRowClick,
	attachTop = false,
	replay,
	rivals,
}: Readonly<Props>) {
	const { ranked, unranked } = useMemo(() => splitStandings(entries), [entries]);
	const records = useMemo(
		() => neighbourRecords(ranked, currentPlayerId, rivals),
		[ranked, currentPlayerId, rivals],
	);
	const shown = replay?.shown ?? ranked;
	const move = replay?.move ?? null;

	if (isLoading) {
		return <StandingsListSkeleton />;
	}

	if (entries.length === 0) {
		return (
			<p className='py-12 text-center text-sm text-muted-foreground'>
				No standings yet. They appear once a series starts.
			</p>
		);
	}

	return (
		<div className='flex flex-col gap-5'>
			{ranked.length > 0 ? (
				<div className={cn(STANDINGS_TABLE, attachTop && "rounded-t-none")}>
					<StandingsHeading right='Net points' />
					<ol>
						{shown.map((entry) => {
							const isSelf = entry.player_id === currentPlayerId;
							return (
								<m.li
									key={entry.player_id}
									layout='position'
									transition={{ layout: ROW_LAYOUT }}
									className={cn("relative", isSelf && "z-10")}
								>
									<LeaderboardRow
										entry={entry}
										currentPlayerId={currentPlayerId}
										onClick={onRowClick}
										record={records.get(entry.player_id)}
									/>
									{/* Your row glows as it lands in its new place. */}
									{isSelf && move ? (
										<m.span
											key={`${move.from}-${move.to}`}
											aria-hidden='true'
											className={cn(
												"pointer-events-none absolute inset-0",
												move.to < move.from ? "bg-win/25" : "bg-primary/20",
											)}
											initial={{ opacity: 0 }}
											animate={{ opacity: [0, 1, 0, 0.7, 0] }}
											transition={{ duration: 1.4, ease: "easeInOut" }}
										/>
									) : null}
								</m.li>
							);
						})}
					</ol>
				</div>
			) : (
				<p className='py-6 text-center text-sm text-muted-foreground'>
					Nobody is ranked yet.
				</p>
			)}

			{unranked.length > 0 ? (
				<section className='flex flex-col gap-2'>
					<div>
						<h3 className='text-sm font-semibold'>Not ranked yet</h3>
						<p className='text-xs text-muted-foreground'>
							{rankingRuleLabel(unranked[0].required_bets)}
						</p>
					</div>
					<ol className={`${STANDINGS_TABLE} [&>li:first-child>button]:border-t-0`}>
						{unranked.map((entry) => (
							<li key={entry.player_id}>
								<LeaderboardRow
									entry={entry}
									currentPlayerId={currentPlayerId}
									onClick={onRowClick}
								/>
							</li>
						))}
					</ol>
				</section>
			) : null}
		</div>
	);
}

// Your record against the players either side of you in the final order,
// once you've met (one of you called a question the other missed).
function neighbourRecords(
	ranked: LeaderboardEntry[],
	currentPlayerId: string,
	rivals: Rival[] | undefined,
) {
	const records = new Map<string, Rival>();
	if (!rivals?.length) return records;
	const index = ranked.findIndex((entry) => entry.player_id === currentPlayerId);
	if (index === -1) return records;
	for (const neighbour of [ranked[index - 1], ranked[index + 1]]) {
		const rival = neighbour && rivals.find((r) => r.player_id === neighbour.player_id);
		if (rival && rival.you + rival.them > 0) records.set(rival.player_id, rival);
	}
	return records;
}
