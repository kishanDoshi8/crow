import { InPlayPredictions, UserStats } from "@/features/predictions";
import { SaveAccountCard } from "@/features/auth";
import { NeedsYouCard } from "@/features/rooms/components/NeedsYouCard";
import { SeriesHeroCard } from "@/features/rooms/components/SeriesHeroCard";
import { SmallRoomInviteCard } from "@/features/rooms/components/SmallRoomInviteCard";
import { ResultsCard } from "@/features/rooms/components/ResultsCard";
import { RoomRecapRow } from "@/features/recap";
import { RoomChecklist } from "@/features/rooms/components/RoomChecklist";
import { NewSeriesBanner } from "@/features/series";
import { useRoomRole } from "@/features/rooms/hooks/useRoomRole";
import { useRoomContext } from "@/shared/lib/roomContext";
import { useIsDesktop } from "@/shared/lib/useMediaQuery";

function RoomDashboard() {
	const { room } = useRoomContext();
	const isDesktop = useIsDesktop();
	const isHost = useRoomRole(room).can.organize;

	// Desktop: where you stand and what's open on the left, everything else
	// in a column on the right. Phones and tablets keep one column, as below.
	if (isDesktop) {
		return (
			<div className='mx-auto grid w-full max-w-260 grid-cols-[minmax(0,1fr)_20rem] items-start gap-8 px-8 pt-4'>
				<div className='flex min-w-0 flex-col gap-2'>
					{/* Guests only: nothing renders for players with an account. */}
					<SaveAccountCard className='mb-2' />
					<NewSeriesBanner roomId={room.id} className='mb-2' />
					<SeriesHeroCard />
					<RoomChecklist room={room} isHost={isHost} />
					<InPlayPredictions layout='grid' />
				</div>
				<aside aria-label='More in this room' className='flex min-w-0 flex-col gap-1 pt-4'>
					<RoomRecapRow roomCode={room.code} />
					<NeedsYouCard />
					<ResultsCard />
					<SmallRoomInviteCard />
					<div className='mt-6 mb-4'>
						<UserStats />
					</div>
				</aside>
			</div>
		);
	}

	return (
		<div className={`px-4`}>
			<div className={`mt-2`}>
				{/* Guests only: nothing renders for players with an account. */}
				<SaveAccountCard className='mb-3' />
				<NewSeriesBanner roomId={room.id} className='mb-3' />
				<SeriesHeroCard />
				<RoomChecklist room={room} isHost={isHost} />
				<ResultsCard />
				<RoomRecapRow roomCode={room.code} />
				<NeedsYouCard />
				<SmallRoomInviteCard />
			</div>

			<div className={`mt-4`}>
				<InPlayPredictions />
			</div>

			<div className='mt-6 mb-4'>
				<UserStats />
			</div>
		</div>
	);
}

export default RoomDashboard;
