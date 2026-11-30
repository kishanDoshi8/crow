import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { SearchIcon } from "lucide-react";
import { useExploreRooms } from "@/features/rooms";
import type { ExploreRoom } from "@/shared/lib/api";
import { Input, Skeleton } from "@/shared/ui";
import { cn } from "@/shared/lib/utils";

// "today", "yesterday", "5 days ago": how fresh a quiet room is, roughly.
function activeAgo(iso: string) {
	const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
	if (days <= 0) return "Active today";
	if (days === 1) return "Active yesterday";
	return `Active ${days} days ago`;
}

// Public rooms for visitors, split by what's happening in them: rooms with
// questions open right now first, then the ones between questions. Each row
// opens the room read only (/explore/:code).
export function PublicRoomList() {
	const [searchInput, setSearchInput] = useState("");
	const [search, setSearch] = useState("");

	useEffect(() => {
		const timeoutId = globalThis.setTimeout(() => setSearch(searchInput.trim()), 300);
		return () => globalThis.clearTimeout(timeoutId);
	}, [searchInput]);

	const { data: rooms, isPending, error } = useExploreRooms(search, true, true);
	const live = rooms?.filter((room) => room.open_prediction_count > 0) ?? [];
	const quiet = rooms?.filter((room) => room.open_prediction_count === 0) ?? [];

	return (
		<div className='flex flex-col gap-6'>
			<div className='relative'>
				<SearchIcon
					className='pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground'
					aria-hidden='true'
				/>
				<Input
					type='search'
					value={searchInput}
					onChange={(event) => setSearchInput(event.target.value)}
					placeholder='Find a room by name'
					aria-label='Find a room by name'
					className='h-11 pl-9'
				/>
			</div>

			{isPending ? (
				<Skeleton aria-hidden='true' className='h-72 rounded-2xl' />
			) : error ? (
				<p className='py-6 text-center text-sm text-muted-foreground'>Couldn't load public rooms. Try again.</p>
			) : !rooms || rooms.length === 0 ? (
				<p className='py-6 text-center text-sm text-muted-foreground'>
					{search ? "No public rooms match that." : "No public rooms yet."}
				</p>
			) : (
				<>
					<RoomGroup id='rooms-open' title='Open now' rooms={live} live />
					<RoomGroup id='rooms-quiet' title='Between questions' rooms={quiet} />
				</>
			)}
		</div>
	);
}

function RoomGroup({
	id,
	title,
	rooms,
	live = false,
}: Readonly<{ id: string; title: string; rooms: ExploreRoom[]; live?: boolean }>) {
	if (rooms.length === 0) return null;
	return (
		<section aria-labelledby={id} className='flex flex-col gap-3'>
			<h2 id={id} className='flex items-center gap-2 text-base font-semibold'>
				{live ? <span className='size-2 rounded-full bg-live' aria-hidden='true' /> : null}
				{title}
				<span className='text-sm font-normal text-muted-foreground tabular-nums'>{rooms.length}</span>
			</h2>
			<ul className='divide-y overflow-hidden rounded-2xl border bg-card'>
				{rooms.map((room) => (
					<li key={room.id}>
						{live ? <LiveRoomRow room={room} /> : <QuietRoomRow room={room} />}
					</li>
				))}
			</ul>
		</section>
	);
}

const ROW =
	"relative flex w-full gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50";

// How full a room is, as a thin bar: its players against its places.
function Seats({ room }: Readonly<{ room: ExploreRoom }>) {
	const share = Math.min(100, Math.round((room.member_count / room.member_limit) * 100));
	const isFull = room.member_count >= room.member_limit;
	return (
		<span className='flex items-center gap-2 text-xs text-muted-foreground tabular-nums'>
			<span className='block h-1 w-16 overflow-hidden rounded-full bg-secondary' aria-hidden='true'>
				<span
					className={cn("block h-full rounded-full", isFull ? "bg-muted-foreground" : "bg-foreground/60")}
					style={{ width: `${Math.max(share, 4)}%` }}
				/>
			</span>
			{isFull ? "Full" : `${room.member_count} of ${room.member_limit} players`}
		</span>
	);
}

// A room with questions open: the count, big, is why you'd look inside now.
function LiveRoomRow({ room }: Readonly<{ room: ExploreRoom }>) {
	return (
		<Link to={`/explore/${room.room_code}`} className={ROW}>
			<span className='absolute inset-y-3 left-0 w-0.5 rounded-full bg-live' aria-hidden='true' />
			<span className='flex min-w-0 flex-1 flex-col gap-1.5'>
				<span className='truncate text-base font-semibold leading-snug'>{room.name}</span>
				{room.series_title ? (
					<span className='truncate text-sm text-muted-foreground'>{room.series_title}</span>
				) : null}
				<Seats room={room} />
			</span>
			<span className='flex shrink-0 flex-col items-end justify-center'>
				<span className='text-[1.75rem] font-bold leading-none text-live tabular-nums'>
					{room.open_prediction_count}
				</span>
				<span className='mt-1 text-xs text-muted-foreground'>open</span>
			</span>
		</Link>
	);
}

// A room between questions: quieter, with when it was last busy.
function QuietRoomRow({ room }: Readonly<{ room: ExploreRoom }>) {
	return (
		<Link to={`/explore/${room.room_code}`} className={ROW}>
			<span className='flex min-w-0 flex-1 flex-col gap-1.5'>
				<span className='truncate text-sm font-semibold leading-snug'>{room.name}</span>
				<Seats room={room} />
			</span>
			<span className='shrink-0 self-center text-xs text-muted-foreground'>
				{room.last_activity_at ? activeAgo(room.last_activity_at) : "New"}
			</span>
		</Link>
	);
}
