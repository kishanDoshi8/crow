import { m, useReducedMotion } from "framer-motion";
import { PlayIcon } from "lucide-react";
import { useRoomRecaps } from "@/features/recap/hooks/recap";
import { recapCount, type RoomRecap } from "@/features/recap/lib/recap";
import { openRoomRecap } from "@/features/recap/components/ResultsRecap";
import { useEffectSetting, haptic } from "@/shared/lib/effects";
import { Collapse } from "@/shared/ui";

// "FC" for "Friday Club", "Q" for "Quizzers".
function initials(name: string) {
	const words = name.trim().split(/\s+/).filter(Boolean);
	return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2)).toUpperCase();
}

// What's waiting, in a few words: "4 new results", "Your week is in".
function waitingLine(recap: RoomRecap) {
	const results = recap.results.length;
	if (results > 0) return `${results} new ${results === 1 ? "result" : "results"}`;
	if (recap.milestones.length > 0) {
		return recap.milestones.length === 1 ? "A new milestone" : `${recap.milestones.length} new milestones`;
	}
	return "Your week is in";
}

const open = (roomCode: string) => {
	haptic("tap");
	openRoomRecap(roomCode);
};

// Home: one ring per room with something you haven't watched, busiest
// first. Gone once every room is watched.
export function RecapBubbles() {
	const recapOn = useEffectSetting("resultsRecap");
	const rooms = useRoomRecaps();
	const reduce = useReducedMotion();
	const isVisible = recapOn && rooms.length > 0;

	return (
		<Collapse open={isVisible}>
			{isVisible ? (
				<section aria-label='Recaps' className='flex flex-col gap-2'>
					<h2 className='text-sm font-semibold'>Recaps</h2>
					<ul className='-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]'>
						{rooms.map((room, index) => {
							// The same thing the label counts.
							const count = room.results.length || room.milestones.length || recapCount(room);
							return (
								<m.li
									key={room.roomCode}
									className='shrink-0'
									initial={reduce ? false : { opacity: 0, scale: 0.8 }}
									animate={{ opacity: 1, scale: 1 }}
									transition={{ type: "spring", stiffness: 420, damping: 24, delay: index * 0.05 }}
								>
									<button
										type='button'
										onClick={() => open(room.roomCode)}
										aria-label={`${room.roomName}: ${waitingLine(room)}`}
										className='group flex w-[4.5rem] flex-col items-center gap-1.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
									>
										<span className='relative'>
											{/* The ring turns slowly while there's something to watch. */}
											<m.span
												aria-hidden='true'
												className='absolute -inset-[3px] rounded-full'
												style={{
													background:
														"conic-gradient(from 0deg, var(--accent), var(--primary), var(--win), var(--accent))",
												}}
												animate={reduce ? undefined : { rotate: 360 }}
												transition={{ duration: 6, ease: "linear", repeat: Infinity }}
											/>
											<span className='relative flex size-14 items-center justify-center rounded-full border-[3px] border-background bg-card text-base font-bold tracking-tight transition-transform group-active:scale-95'>
												{initials(room.roomName)}
											</span>
											<span className='absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-background bg-primary px-1 text-xs font-bold leading-none text-primary-foreground tabular-nums'>
												{count}
											</span>
										</span>
										<span className='w-full truncate text-center text-xs font-medium'>{room.roomName}</span>
									</button>
								</m.li>
							);
						})}
					</ul>
				</section>
			) : null}
		</Collapse>
	);
}

// A room's dashboard: a small row while something in the room is
// unwatched. The replay stays in the room menu.
export function RoomRecapRow({ roomCode }: Readonly<{ roomCode: string }>) {
	const recapOn = useEffectSetting("resultsRecap");
	const recap = useRoomRecaps().find((room) => room.roomCode === roomCode);
	const isVisible = recapOn && !!recap;

	return (
		<Collapse open={isVisible}>
			{recap ? (
				<button
					type='button'
					onClick={() => open(roomCode)}
					className='mt-3 mx-auto flex w-full max-w-md items-center gap-3 rounded-2xl border border-accent/40 bg-accent/5 p-3 text-left transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50'
				>
					<span className='relative flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground'>
						<PlayIcon className='size-4 translate-x-px fill-current' aria-hidden='true' />
					</span>
					<span className='min-w-0 flex-1'>
						<span className='block text-sm font-semibold'>{waitingLine(recap)}</span>
						<span className='block truncate text-xs text-muted-foreground'>Watch the recap</span>
					</span>
				</button>
			) : null}
		</Collapse>
	);
}
