import { m } from "framer-motion";
import { ChevronRightIcon } from "lucide-react";
import { CARD_BACK } from "@/features/predictions/view/PickCards";
import { cn } from "@/shared/lib/utils";

// Three face-down cards, fanned, dealt in once.
const FAN = [
	{ rotate: -12, x: -11 },
	{ rotate: 0, x: 0 },
	{ rotate: 12, x: 11 },
];

// A question just locked and you haven't watched its picks flip yet: the
// card says so, and the whole card takes you to the flip.
export function PicksAreIn({ count }: Readonly<{ count: number }>) {
	return (
		<span className='flex items-center gap-3 rounded-xl border border-primary/30 bg-secondary px-3 py-2.5' style={CARD_BACK}>
			<span className='relative flex h-10 w-14 shrink-0 items-center justify-center' aria-hidden='true'>
				{FAN.map((card, index) => (
					<m.span
						key={card.rotate}
						className={cn(
							"absolute h-8 w-6 rounded-md border bg-card shadow-sm",
							index === 1 ? "border-primary/60" : "border-primary/30",
						)}
						style={CARD_BACK}
						initial={{ opacity: 0, y: -10, rotate: 0, x: 0 }}
						animate={{ opacity: 1, y: 0, rotate: card.rotate, x: card.x }}
						transition={{ type: "spring", stiffness: 380, damping: 22, delay: 0.15 + index * 0.08 }}
					/>
				))}
			</span>
			<span className='flex min-w-0 flex-1 flex-col'>
				<span className='text-sm font-semibold'>Picks are in</span>
				<span className='text-xs leading-snug text-muted-foreground'>
					{count} {count === 1 ? "pick" : "picks"}. See who picked what.
				</span>
			</span>
			<ChevronRightIcon className='size-4 shrink-0 text-muted-foreground' aria-hidden='true' />
		</span>
	);
}
