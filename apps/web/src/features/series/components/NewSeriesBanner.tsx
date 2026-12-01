import { XIcon } from "lucide-react";
import { useNewSeriesNotice } from "@/features/series/hooks/wallets";
import { Button } from "@/shared/ui";
import { cn } from "@/shared/lib/utils";

// A series started since this player last came by, while they're looking at
// another one. Switching is one tap; dismissing keeps their current view.
export function NewSeriesBanner({
	roomId,
	className,
}: Readonly<{ roomId: string; className?: string }>) {
	const { newSeries, switchTo, dismiss } = useNewSeriesNotice(roomId);
	if (!newSeries) return null;

	return (
		<div
			className={cn(
				"flex items-center gap-2 rounded-2xl border border-primary/40 bg-primary/5 py-2.5 pl-3.5 pr-1.5",
				className,
			)}
		>
			<span className='min-w-0 flex-1'>
				<span className='block truncate text-sm font-semibold'>
					New series: {newSeries.title}
				</span>
				<span className='block text-xs text-muted-foreground'>
					Switch to see its questions and standings.
				</span>
			</span>
			<Button size='sm' variant='outline' className='shrink-0' onClick={switchTo}>
				Switch
			</Button>
			<Button
				size='icon'
				variant='ghost'
				className='size-8 shrink-0 text-muted-foreground'
				onClick={dismiss}
				aria-label='Dismiss'
			>
				<XIcon />
			</Button>
		</div>
	);
}
