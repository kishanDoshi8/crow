import { ChevronRightIcon, SwordsIcon } from "lucide-react";
import { useMyRivals } from "@/features/profile/hooks/profile";
import { recordLabel, recordTone, topRivals } from "@/features/profile/lib/rivals";
import { cn, initialsOf } from "@/shared/lib/utils";
import { Avatar, AvatarFallback, SheetLink, SkeletonList } from "@/shared/ui";

const recordClass = {
	ahead: "bg-win/15 text-win",
	behind: "bg-loss/15 text-loss",
	level: "bg-secondary text-muted-foreground",
} as const;

// The people you've met most, head to head, your nemesis first. Each row
// opens their profile.
export function YourRivals({
	enabled = true,
	onNavigate,
}: Readonly<{ enabled?: boolean; onNavigate?: () => void }>) {
	const { data = [], isPending, error } = useMyRivals(enabled);

	if (isPending) {
		return <SkeletonList count={3} className='flex flex-col gap-2' itemClassName='h-12 rounded-xl' />;
	}
	if (error) {
		return <p className='text-sm text-muted-foreground'>Couldn't load your rivals. Try again.</p>;
	}

	const { nemesis, rivals } = topRivals(data);
	if (rivals.length === 0) {
		return (
			<p className='rounded-xl border border-dashed border-border/80 px-4 py-5 text-center text-sm text-muted-foreground'>
				No rivals yet. Pick some of the same questions as your friends and they'll show up here.
			</p>
		);
	}

	return (
		<ul className='flex flex-col overflow-hidden rounded-xl border'>
			{rivals.map((rival) => {
				const tone = recordTone(rival.you, rival.them);
				const isNemesis = rival.player_id === nemesis?.player_id;
				return (
					<li key={rival.player_id} className='border-t first:border-t-0'>
						<SheetLink
							to={`/players/${rival.player_id}`}
							onClick={onNavigate}
							className='flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'
						>
							<Avatar className='size-8'>
								<AvatarFallback className='bg-muted/70 text-xs font-semibold text-foreground/85'>
									{initialsOf(rival.username)}
								</AvatarFallback>
							</Avatar>
							<span className='flex min-w-0 flex-1 flex-col'>
								<span className='flex min-w-0 items-center gap-1.5'>
									<span className='truncate text-sm font-medium'>{rival.username}</span>
									{isNemesis ? (
										<span className='flex shrink-0 items-center gap-0.5 rounded-full bg-loss/15 px-1.5 text-[11px] font-semibold leading-[18px] text-loss'>
											<SwordsIcon className='size-3' aria-hidden='true' />
											Nemesis
										</span>
									) : null}
								</span>
								<span className='text-xs text-muted-foreground'>
									{rival.questions} {rival.questions === 1 ? "question" : "questions"} together
								</span>
							</span>
							<span
								className={cn(
									"shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
									recordClass[tone],
								)}
								aria-label={`Head to head: you ${rival.you}, ${rival.username} ${rival.them}`}
							>
								{recordLabel(rival.you, rival.them)}
							</span>
							<ChevronRightIcon className='size-4 shrink-0 text-muted-foreground' aria-hidden='true' />
						</SheetLink>
					</li>
				);
			})}
		</ul>
	);
}
