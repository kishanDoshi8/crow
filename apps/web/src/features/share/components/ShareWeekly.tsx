import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Share2Icon } from "lucide-react";
import { Button } from "@/shared/ui";
import { getSeriesWeeklyRecap } from "@/shared/lib/api";
import { roomKeys } from "@/shared/constants/queryKeys";
import { WeeklyStandingsCard, type WeeklyStandingsCardData } from "@/features/share/cards/WeeklyStandingsCard";
import { ShareSheet } from "@/features/share/components/ShareSheet";
import { shareHost, shareLink } from "@/features/share/lib/shareLink";

type WeekRoom = { id: string; name: string; code: string };
type WeekSeries = { id: string; title: string };

// Last week's top 5 and biggest movers in a series. Null until the series
// has had its first Monday.
export const useSeriesWeek = (roomId: string, seriesId: string, enabled = true) =>
	useQuery({
		queryKey: roomKeys.seriesWeeklyRecap(roomId, seriesId),
		queryFn: () => getSeriesWeeklyRecap(roomId, seriesId),
		enabled: !!roomId && !!seriesId && enabled,
	});

// The share sheet for last week's standings card.
export function ShareWeeklySheet({
	room,
	series,
	open,
	onOpenChange,
}: Readonly<{ room: WeekRoom; series: WeekSeries; open: boolean; onOpenChange: (open: boolean) => void }>) {
	const { data: recap } = useSeriesWeek(room.id, series.id);
	if (!recap || recap.standings.length === 0) return null;

	const toMover = (mover: typeof recap.climber) =>
		mover && mover.rank_change !== null
			? { username: mover.username, rank: mover.rank, rankChange: mover.rank_change }
			: null;

	const data: WeeklyStandingsCardData = {
		roomName: room.name,
		roomCode: room.code,
		host: shareHost(),
		seriesTitle: series.title,
		weekNumber: recap.week_number,
		hasPrevious: recap.has_previous,
		standings: recap.standings.map((entry) => ({
			rank: entry.rank,
			username: entry.username,
			balance: entry.balance,
			netPoints: entry.net_points,
			rankChange: entry.rank_change,
			isNew: entry.is_new,
		})),
		climber: toMover(recap.climber),
		faller: toMover(recap.faller),
	};
	const leader = recap.standings[0];

	return (
		<ShareSheet
			open={open}
			onOpenChange={onOpenChange}
			title={`Share week ${recap.week_number}`}
			description='Last week’s top 5 and who moved the most. Friends who tap the link can join the room.'
			message={`${leader.username} leads ${series.title} after week ${recap.week_number} on Crow.`}
			link={shareLink(room.code, "weekly-card", `/rooms/${room.code}/leaderboard`)}
			kind='weekly-card'
			roomId={room.id}
			fileName={`crow-week-${recap.week_number}-${series.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
			renderCard={(format) => <WeeklyStandingsCard data={data} format={format} />}
		/>
	);
}

// Opens the share sheet with last week's standings and biggest movers.
// Hidden until the series has had its first Monday.
export function ShareWeeklyButton({
	room,
	series,
	variant = "outline",
	className,
	label = "Share this week",
}: Readonly<{
	room: WeekRoom;
	series: WeekSeries;
	variant?: "linear" | "outline";
	className?: string;
	label?: string;
}>) {
	const [isOpen, setIsOpen] = useState(false);
	const { data: recap } = useSeriesWeek(room.id, series.id);
	if (!recap || recap.standings.length === 0) return null;

	return (
		<>
			<Button variant={variant} className={className} onClick={() => setIsOpen(true)}>
				<Share2Icon />
				{label}
			</Button>
			<ShareWeeklySheet room={room} series={series} open={isOpen} onOpenChange={setIsOpen} />
		</>
	);
}
