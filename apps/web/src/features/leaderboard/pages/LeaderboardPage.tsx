import { useRoomContext } from "@/shared/lib/roomContext";
import { usePlayer } from "@/features/home";
import { useMyRivals } from "@/features/profile";
import {
	useRoomOverallStandings,
	useSeriesLeaderboard,
} from "@/features/leaderboard/hooks/leaderboard";
import { splitStandings } from "@/features/leaderboard/lib/standings";
import { useRankReplay } from "@/features/leaderboard/hooks/rankReplay";
import { RankMoveBanner } from "@/features/leaderboard/components/leaderboard/RankMoveBanner";
import { LeaderboardList } from "@/features/leaderboard/components/leaderboard/LeaderboardList";
import {
	OverallStandingsList,
} from "@/features/leaderboard/components/leaderboard/OverallStandingsList";
import {
	TopThreePodium,
	type PodiumEntry,
} from "@/features/leaderboard/components/leaderboard/TopThreePodium";
import { RankingRuleHint } from "@/features/leaderboard/components/leaderboard/RankingRuleHint";
import {
	SeriesScopeToggle,
	type SeriesScope,
	useCurrentSeries,
} from "@/features/series";
import { ShareWeeklyButton } from "@/features/leaderboard/components/ShareWeeklyButton";
import { formatSignedPoints } from "@/shared/lib/utils";
import { InfoHint } from "@/shared/ui";
import React, { Suspense, lazy } from "react";

const PlayerProfileDialog = lazy(() =>
	import("@/features/leaderboard/components/player/PlayerProfileDialog").then(
		(module) => ({ default: module.PlayerProfileDialog }),
	),
);

export function LeaderboardPage() {
	const { room } = useRoomContext();
	const { data: player } = usePlayer();
	const { currentSeries, currentSeriesId } = useCurrentSeries(room.id);
	const [scope, setScope] = React.useState<SeriesScope>("series");
	const [selectedPlayerId, setSelectedPlayerId] = React.useState<
		string | null
	>(null);
	const [isProfileDialogOpen, setIsProfileDialogOpen] = React.useState(false);

	const { data: leaderboard = [], isPending: isLeaderboardLoading } =
		useSeriesLeaderboard(room.id, currentSeriesId, scope === "series");
	const { data: overall = [], isPending: isOverallLoading } =
		useRoomOverallStandings(room.id, scope === "all");
	// Your head to head with the players either side of you.
	const { data: rivals } = useMyRivals(!!player && scope === "series");

	// The table and the podium replay how places moved since the last look.
	const ranked = React.useMemo(
		() => splitStandings(currentSeriesId ? leaderboard : []).ranked,
		[currentSeriesId, leaderboard],
	);
	const replay = useRankReplay(scope === "series" ? currentSeriesId : null, ranked, player?.id ?? "");

	const podium: PodiumEntry[] =
		scope === "series"
			? replay.shown.slice(0, 3).map((entry) => ({
					player_id: entry.player_id,
					username: entry.username,
					rank: entry.rank,
					primary: formatSignedPoints(entry.net_profit),
					secondary: `${entry.balance.toLocaleString()} pts`,
				}))
			: overall.slice(0, 3).map((entry) => ({
					player_id: entry.player_id,
					username: entry.username,
					rank: entry.rank,
					primary: formatSignedPoints(entry.net_profit),
					secondary:
						entry.titles > 0
							? `${entry.titles} ${entry.titles === 1 ? "title" : "titles"}`
							: `${entry.series_played} series`,
				}));

	let subtitle = "Standings appear once a series starts.";
	if (scope === "all") {
		subtitle = "Net points across every series, with titles won.";
	} else if (currentSeries?.status === "active") {
		const requiredBets = leaderboard[0]?.required_bets ?? 0;
		subtitle =
			requiredBets > 0
				? `Most net points among players with ${requiredBets}+ picks takes the title.`
				: "Most net points when the series ends takes the title.";
	} else if (currentSeries) {
		subtitle = "Final standings.";
	}

	const openProfile = (playerId: string) => {
		setSelectedPlayerId(playerId);
		setIsProfileDialogOpen(true);
	};

	return (
		<div className='flex flex-col gap-4 p-4 max-w-lg mx-auto w-full lg:max-w-2xl lg:pt-6'>
			{/* Section heading: the share button sits beside the title, so the
			    description below gets the full width. */}
			<div>
				<div className='flex min-h-8 items-center justify-between gap-3'>
					<h2 className='min-w-0 truncate text-lg font-semibold'>
						Standings
					</h2>
					{scope === "series" && currentSeries?.status === "active" ? (
						<ShareWeeklyButton
							series={currentSeries}
							className='h-8 shrink-0 px-3 text-xs'
							label='Share week'
						/>
					) : null}
				</div>
				<p className='text-sm text-muted-foreground'>
					{subtitle}
					{scope === "series" && currentSeries?.status === "active" ? (
						<span className='ml-1 inline-flex align-middle'>
							<InfoHint label='How standings work'>
								<RankingRuleHint
									requiredBets={leaderboard[0]?.required_bets ?? 0}
								/>
							</InfoHint>
						</span>
					) : null}
				</p>
			</div>

			<SeriesScopeToggle
				value={scope}
				onValueChange={setScope}
				seriesTitle={currentSeries?.title}
			/>

			{scope === "series" ? (
				<RankMoveBanner move={replay.move} onDismiss={replay.dismissMove} />
			) : null}

			{/* The podium stands on the table: no gap between them. */}
			<div className='flex flex-col'>
				<TopThreePodium
					top={podium}
					currentPlayerId={player?.id ?? ""}
					isLoading={
						scope === "series"
							? !!currentSeriesId && isLeaderboardLoading
							: isOverallLoading
					}
				/>

				{scope === "series" ? (
					<LeaderboardList
						entries={currentSeriesId ? leaderboard : []}
						currentPlayerId={player?.id ?? ""}
						isLoading={!!currentSeriesId && isLeaderboardLoading}
						onRowClick={openProfile}
						attachTop={podium.length > 0}
						replay={replay}
						rivals={rivals}
					/>
				) : (
					<OverallStandingsList
						entries={overall}
						currentPlayerId={player?.id ?? ""}
						isLoading={isOverallLoading}
						onRowClick={openProfile}
						attachTop={podium.length > 0}
					/>
				)}
			</div>

			{isProfileDialogOpen ? (
				<Suspense fallback={null}>
					<PlayerProfileDialog
						roomId={room.id}
						playerId={selectedPlayerId}
						open={isProfileDialogOpen}
						onOpenChange={(open) => {
							setIsProfileDialogOpen(open);
							if (!open) setSelectedPlayerId(null);
						}}
					/>
				</Suspense>
			) : null}
		</div>
	);
}
