import {
	LeaderboardList,
	TopThreePodium,
	splitStandings,
	type LeaderboardEntry,
	type PodiumEntry,
} from "@/features/leaderboard";
import type { PublicRoom, PublicRoomStanding } from "@/shared/lib/api";
import { formatSignedPoints } from "@/shared/lib/utils";

// The public view has names and points only. The standings table takes a
// full entry, so the rest is filled with what it shows as "nothing": no
// streak, no movement. Players have no ids here; their place in the list
// stands in for one.
function toEntry(standing: PublicRoomStanding, index: number): LeaderboardEntry {
	return {
		player_id: String(index),
		username: standing.username,
		rank: standing.rank,
		is_ranked: standing.is_ranked,
		bets_needed: standing.bets_needed,
		required_bets: standing.required_bets,
		net_profit: standing.net_profit,
		net_points: standing.net_profit,
		balance: standing.balance,
		winning_bets: standing.winning_bets,
		total_revealed_bets: standing.total_revealed_bets,
		total_won_in_room: 0,
		available: 0,
		granted: 0,
		joined_at: "",
		is_organizer: false,
		current_streak: 0,
		highest_streak: 0,
		prediction_rating: 0,
		peak_prediction_rating: 0,
		rated_predictions_count: 0,
		total_bets: 0,
		total_wagered: 0,
		total_payout: 0,
		win_percentage: 0,
		previous_rank: null,
		rank_change: null,
		rank_is_new: false,
		previous_prediction_rating: null,
		rating_change: null,
		previous_total_won_in_room: null,
		points_change: null,
	};
}

// The series' standings, as members see them, without the profile behind
// each name: tapping one asks the visitor to sign in.
export function PublicStandings({
	data,
	onPlayer,
	showHeading = true,
}: Readonly<{
	data: PublicRoom;
	onPlayer: (username: string) => void;
	// Inside the room's scoreboard, which already shows the top three: just the table.
	showHeading?: boolean;
}>) {
	const entries = data.standings.map(toEntry);
	const podium: PodiumEntry[] = splitStandings(entries)
		.ranked.slice(0, 3)
		.map((entry) => ({
			player_id: entry.player_id,
			username: entry.username,
			rank: entry.rank ?? 0,
			primary: formatSignedPoints(entry.net_profit),
			secondary: `${entry.balance.toLocaleString()} pts`,
		}));

	// No series: the table says standings appear once one starts.
	let subtitle: string | null = null;
	if (data.series?.status === "active") {
		const requiredBets = entries[0]?.required_bets ?? 0;
		subtitle =
			requiredBets > 0
				? `Most net points among players with ${requiredBets}+ picks takes the title.`
				: "Most net points when the series ends takes the title.";
	} else if (data.series) {
		subtitle = "Final standings.";
	}

	return (
		<section aria-labelledby='public-standings' className='flex flex-col gap-4'>
			<div className={showHeading ? undefined : "sr-only"}>
				<h2 id='public-standings' className='text-lg font-semibold'>
					Standings
				</h2>
				{data.series ? (
					<p className='text-sm text-muted-foreground'>
						{data.series.title}. {subtitle}
					</p>
				) : null}
			</div>
			<div className='flex flex-col'>
				{showHeading ? <TopThreePodium top={podium} currentPlayerId='' /> : null}
				<LeaderboardList
					entries={entries}
					currentPlayerId=''
					isLoading={false}
					onRowClick={(id) => onPlayer(entries[Number(id)]?.username ?? "")}
					attachTop={showHeading && podium.length > 0}
				/>
			</div>
		</section>
	);
}
