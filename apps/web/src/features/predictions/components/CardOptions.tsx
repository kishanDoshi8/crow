import { CheckIcon } from "lucide-react";
import type { Prediction } from "@/features/predictions/types/types";
import {
	optionTone,
	shownWinnerId,
	splitHidden,
	type OptionTally,
} from "@/features/predictions/lib/predictionView";
import { cn } from "@/shared/lib/utils";

type CardOptionsProps = {
	status: Prediction["status"];
	options: OptionTally[];
	winningOptionId: string | null;
	myOptionId: string | null;
	// Never show how the points split, whatever the status (the public view
	// of a room, which has no picks to split).
	hideSplit?: boolean;
};

// A card shows every option up to this many; past it, the first few rows
// and a "+N more" row, so a long prediction doesn't stretch the card.
const CARD_OPTIONS_ALL_UP_TO = 5;
const CARD_OPTIONS_SHOWN = 4;

// The rows a card shows: in list order, always keeping your pick and the
// winner, which take the place of the last others.
function cardRows(options: OptionTally[], keep: (string | null)[]) {
	if (options.length <= CARD_OPTIONS_ALL_UP_TO) return { shown: options, hidden: [] };
	const kept = options.filter((tally) => keep.includes(tally.option.id));
	const others = options
		.filter((tally) => !keep.includes(tally.option.id))
		.slice(0, Math.max(0, CARD_OPTIONS_SHOWN - kept.length));
	const shownIds = new Set([...kept, ...others].map((tally) => tally.option.id));
	return {
		shown: options.filter((tally) => shownIds.has(tally.option.id)),
		hidden: options.filter((tally) => !shownIds.has(tally.option.id)),
	};
}

// One compact row per option: its colour, label, your pick, and its share of
// the points (not while picks are open). Once revealed the winner turns green
// and the rest go grey.
export function CardOptions({
	status,
	options,
	winningOptionId,
	myOptionId,
	hideSplit: alwaysHideSplit = false,
}: Readonly<CardOptionsProps>) {
	const hideSplit = alwaysHideSplit || splitHidden(status);
	const settled = status === "revealed";
	const voided = status === "no_result" || status === "cancelled";
	const { shown, hidden } = cardRows(options, [myOptionId, shownWinnerId(status, winningOptionId)]);

	return (
		<ul className='flex flex-col gap-2.5' aria-label='Options'>
			{shown.map(({ option, index, percent }) => {
				const isWinner = option.id === shownWinnerId(status, winningOptionId);
				const tone = optionTone(index);
				const muted = (settled && !isWinner) || voided;
				return (
					<li key={option.id} className={cn("flex flex-col gap-1", settled && !isWinner && "opacity-70")}>
						<span className='flex items-center gap-2 text-sm'>
							{isWinner ? (
								<CheckIcon className='size-3.5 shrink-0 text-win' strokeWidth={3} aria-label='Winner' />
							) : (
								<span
									className={cn("size-2 shrink-0 rounded-full", muted ? "bg-muted-foreground/60" : tone.dot)}
									aria-hidden
								/>
							)}
							<span className='min-w-0 truncate font-medium'>{option.label}</span>
							{option.id === myOptionId ? (
								<span className='shrink-0 rounded-full bg-primary/15 px-1.5 py-px text-[10px] font-semibold text-primary'>
									You
								</span>
							) : null}
							{hideSplit ? null : (
								<span
									className={cn(
										"ml-auto shrink-0 font-semibold tabular-nums",
										isWinner && settled && "text-win",
									)}
								>
									{percent}%
								</span>
							)}
						</span>
						{hideSplit ? null : (
							<span className='block h-1 overflow-hidden rounded-full bg-secondary' aria-hidden>
								<span
									className={cn(
										"block h-full rounded-full transition-[width] duration-500",
										isWinner && settled ? "bg-win" : muted ? "bg-muted-foreground/60" : tone.bar,
									)}
									style={{ width: `${percent}%` }}
								/>
							</span>
						)}
					</li>
				);
			})}
			{hidden.length > 0 ? (
				// The hidden options' colours, so the key still adds up; the
				// prediction page lists them all.
				<li className='flex items-center gap-2 text-xs text-muted-foreground'>
					<span className='flex shrink-0 -space-x-0.5' aria-hidden>
						{hidden.slice(0, 4).map(({ option, index }) => (
							<span
								key={option.id}
								className={cn(
									"size-2 rounded-full ring-2 ring-card",
									settled || voided ? "bg-muted-foreground/60" : optionTone(index).dot,
								)}
							/>
						))}
					</span>
					<span>
						{hidden.length} more {hidden.length === 1 ? "option" : "options"}
					</span>
				</li>
			) : null}
		</ul>
	);
}
