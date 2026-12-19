import { EyeOffIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { PickRows, type PickCard } from "@/features/predictions/view/PickCards";
import type { Bet } from "@/features/predictions/types/bet";
import type { PredictionStatus } from "@/features/predictions/types/types";
import type { OptionTally } from "@/features/predictions/lib/predictionView";
import { cn } from "@/shared/lib/utils";

type Props = {
	predictionId: string;
	status: PredictionStatus;
	bets: Bet[];
	// How many picks there are. While picks are open bets holds only the
	// viewer's own, so the count comes separately.
	pickCount: number;
	options: OptionTally[];
	winningOptionId: string | null;
	viewerId: string | null;
	nameOf: (playerId: string) => string;
	onOpenPlayer: (playerId: string) => void;
	// Who's in, in the order they first picked (never what they picked).
	pickerIds?: string[];
};

// Who's in and who picked what: one row per player in every state, face
// down while picks are open so nobody copies, flipped when they close.
export function PicksList({
	predictionId,
	status,
	bets,
	pickCount,
	options,
	winningOptionId,
	viewerId,
	nameOf,
	onOpenPlayer,
	pickerIds,
}: Readonly<Props>) {
	const open = status === "draft";
	// Sent here to watch the flip (#picks, from "Picks are in"): bring the
	// rows into view so it starts.
	const sectionRef = useRef<HTMLElement>(null);
	const { hash } = useLocation();
	useEffect(() => {
		if (hash !== "#picks") return;
		const timer = setTimeout(() => sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 350);
		return () => clearTimeout(timer);
	}, [hash]);
	// Pick order from the server; fall back to the bets we can see (just the
	// viewer's own while picks are open), so the rows never flash empty.
	const order = pickerIds ?? bets.map((bet) => bet.player_id);
	const betBy = new Map(bets.map((bet) => [bet.player_id, bet]));
	let cards: PickCard[] = order.map((playerId) => ({
		playerId,
		name: nameOf(playerId),
		isMe: playerId === viewerId,
		bet: betBy.get(playerId),
	}));
	if (!open) cards = cards.filter((card) => card.bet);
	// With the result in, biggest win first; called off, most points first.
	if (status === "revealed") {
		const resultOf = (bet: Bet) => (bet.payout ?? bet.amount) - bet.amount;
		cards = [...cards].sort((a, b) => resultOf(b.bet!) - resultOf(a.bet!));
	} else if (status === "no_result" || status === "cancelled") {
		cards = [...cards].sort((a, b) => b.bet!.amount - a.bet!.amount);
	}
	// Until the names load, the count from the server is the honest one.
	const count = open ? Math.max(pickCount, cards.length) : pickCount;

	return (
		<section ref={sectionRef} id='picks' className='scroll-mt-20'>
			<h2 className='mb-2.5 flex items-baseline justify-between gap-3 text-sm font-semibold'>
				{open ? "Who's in" : status === "revealed" ? "How the points split" : "Picks"}
				<span className='text-xs font-normal text-muted-foreground tabular-nums'>
					{status === "no_result" || status === "cancelled"
						? "Everyone got their points back"
						: open
							? count > 0
								? `${count} in`
								: null
							: `${count} ${count === 1 ? "pick" : "picks"}`}
				</span>
			</h2>
			{cards.length > 0 ? (
				<PickRows
					predictionId={predictionId}
					status={status}
					cards={cards}
					options={options}
					winningOptionId={winningOptionId}
					onOpenPlayer={onOpenPlayer}
				/>
			) : null}
			{open ? (
				<p
					className={cn(
						"flex items-start gap-2.5 text-xs leading-relaxed text-muted-foreground",
						count > 0 ? "mt-3" : "rounded-xl border border-dashed border-foreground/15 px-3.5 py-3",
					)}
				>
					<EyeOffIcon className='mt-px size-4 shrink-0' aria-hidden />
					{count === 0
						? "No picks yet. Names show up here; picks stay face down until they close."
						: "Cards stay face down until picks close, so nobody copies."}
				</p>
			) : count === 0 ? (
				<p className='text-xs text-muted-foreground'>Nobody picked this one.</p>
			) : null}
		</section>
	);
}
