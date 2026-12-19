import { AnimatePresence, m, useInView, useReducedMotion } from "framer-motion";
import { RotateCcwIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Bet } from "@/features/predictions/types/bet";
import type { PredictionStatus } from "@/features/predictions/types/types";
import {
	formatDelta,
	formatPoints,
	initials,
	optionTone,
	type OptionTally,
} from "@/features/predictions/lib/predictionView";
import { haptic } from "@/shared/lib/effects";
import { cn, twColor } from "@/shared/lib/utils";
import { Burst } from "@/shared/ui";
import { CrowGlyph } from "@/shared/ui/crow-mark";

// A player's row: who, and once picks close, what they picked.
export type PickCard = { playerId: string; name: string; isMe: boolean; bet?: Bet };

// Flat tiles, shorter than the option cards, so they read as people and
// not as something to tap to pick.
const FACE = "absolute inset-0 flex items-center gap-3 rounded-xl px-3 [backface-visibility:hidden]";

// The card back: faint diagonal stripes in the brand colour.
export const CARD_BACK = {
	backgroundImage: `repeating-linear-gradient(135deg, ${twColor("primary", 0.05)} 0 6px, transparent 6px 12px)`,
};

// Your own initials are outlined in the brand colour, as in the Who's in
// stack on cards.
function Avatar({ name, isMe }: Readonly<{ name: string; isMe: boolean }>) {
	return (
		<span
			className={cn(
				"flex size-7 shrink-0 items-center justify-center rounded-full bg-background text-[10px] font-semibold",
				isMe && "text-primary ring-[1.5px] ring-inset ring-primary",
			)}
			aria-hidden='true'
		>
			{initials(name)}
		</span>
	);
}

// Face down: who's in, and the crow where the pick would be.
function RowBack({ card }: Readonly<{ card: PickCard }>) {
	return (
		<span className={cn(FACE, "bg-secondary", card.isMe ? "border-2 border-primary" : "border border-primary/25")} style={CARD_BACK}>
			<Avatar name={card.name} isMe={card.isMe} />
			<span className='min-w-0 flex-1 truncate text-left text-sm font-medium'>{card.name}</span>
			<CrowGlyph className='size-6 shrink-0 text-foreground opacity-40' />
		</span>
	);
}

// Face up: the pick in its option colour, and on the right the points on
// it, the result, or the refund.
function RowFace({
	card,
	tally,
	status,
	winningOptionId,
}: Readonly<{
	card: PickCard;
	tally?: OptionTally;
	status: PredictionStatus;
	winningOptionId: string | null;
}>) {
	const bet = card.bet;
	const settled = status === "revealed";
	const voided = status === "no_result" || status === "cancelled";
	const won = settled && bet?.option_id === winningOptionId;
	const delta = bet ? (bet.payout ?? bet.amount) - bet.amount : 0;
	const tone = settled ? (won ? "bg-win" : "bg-muted-foreground/60") : voided ? "bg-muted-foreground/60" : optionTone(tally?.index ?? 0).dot;

	return (
		<span
			className={cn(
				FACE,
				"bg-secondary [transform:rotateX(180deg)]",
				card.isMe ? "border-2 border-primary" : "border border-transparent",
			)}
		>
			<span className={cn("-ml-1 h-7 w-1 shrink-0 rounded-full", tone)} aria-hidden='true' />
			<Avatar name={card.name} isMe={card.isMe} />
			<span className='flex min-w-0 flex-1 flex-col text-left leading-tight'>
				<span className='truncate text-sm font-medium'>{card.name}</span>
				<span className='mt-0.5 flex items-center text-xs text-muted-foreground'>
					<span className='truncate'>
						{tally?.option.label ?? "No pick"}
						{settled && bet ? `, ${formatPoints(bet.amount)} pts on it` : ""}
					</span>
				</span>
			</span>
			{bet ? (
				<span
					className={cn(
						"shrink-0 text-right text-sm tabular-nums",
						settled && delta > 0 && "font-semibold text-win",
						settled && delta < 0 && "font-semibold text-loss",
						!settled && !voided && "text-foreground/85",
						voided && "text-xs text-muted-foreground",
					)}
				>
					{settled ? formatDelta(delta) : voided ? `${formatPoints(bet.amount)} back` : `${formatPoints(bet.amount)} pts`}
				</span>
			) : null}
		</span>
	);
}

// "4 on Arsenal", "Maya's alone on Spurs", "Everyone's on Arsenal": the
// lines that land once every card is up.
export function revealLines(cards: PickCard[], options: OptionTally[]) {
	const byOption = new Map<string, PickCard[]>();
	for (const card of cards) {
		if (!card.bet) continue;
		const list = byOption.get(card.bet.option_id) ?? [];
		list.push(card);
		byOption.set(card.bet.option_id, list);
	}
	const total = cards.filter((card) => card.bet).length;
	const label = (optionId: string) => options.find((tally) => tally.option.id === optionId)?.option.label ?? "No pick";
	const counts = [...byOption.entries()]
		.sort((a, b) => b[1].length - a[1].length)
		.map(([optionId, list]) => ({ optionId, label: label(optionId), count: list.length }));
	let callout: string | null = null;
	if (total >= 2 && byOption.size === 1) {
		callout = `Everyone's on ${counts[0].label}.`;
	} else if (total >= 3) {
		const loner = [...byOption.entries()].find(([, list]) => list.length === 1);
		if (loner) {
			const [optionId, [card]] = loner;
			callout = card.isMe ? `You're alone on ${label(optionId)}.` : `${card.name}'s alone on ${label(optionId)}.`;
		}
	}
	return { counts, callout };
}

const seenKey = (predictionId: string) => `pickReveal:${predictionId}`;
// Whether this device has watched a question's picks flip.
export function isSeen(predictionId: string) {
	try {
		return localStorage.getItem(seenKey(predictionId)) !== null;
	} catch {
		return false;
	}
}
function markSeen(predictionId: string) {
	try {
		localStorage.setItem(seenKey(predictionId), "1");
	} catch {
		// Storage blocked: it plays again next time, no harm.
	}
}

// One row per player, the same card in every state. While picks are open
// it lies face down (who's in, never what); when picks close the rows flip
// bottom to top one by one, then the split and a callout land. That show
// plays once per question on this device, when it scrolls into view, and
// Replay runs it again. Once the result is in the rows stay face up.
export function PickRows({
	predictionId,
	status,
	cards,
	options,
	winningOptionId,
	onOpenPlayer,
}: Readonly<{
	predictionId: string;
	status: PredictionStatus;
	cards: PickCard[];
	options: OptionTally[];
	winningOptionId: string | null;
	onOpenPlayer: (playerId: string) => void;
}>) {
	const reduce = useReducedMotion();
	const ref = useRef<HTMLDivElement>(null);
	const inView = useInView(ref, { once: true, amount: 0.4 });
	// Seen before (or reduced motion): face up at lock, no show.
	const [round, setRound] = useState(() => (reduce || isSeen(predictionId) ? -1 : 0));
	const [flipped, setFlipped] = useState(0);
	const locked = status === "locked";
	const playing = locked && round >= 0 && flipped < cards.length;
	const done = locked && (round === -1 || flipped >= cards.length);
	const { counts, callout } = revealLines(cards, options);
	// Quicker per row when there are lots, so it never drags.
	const step = Math.min(200, 1600 / Math.max(cards.length, 1));

	useEffect(() => {
		if (!locked || round < 0 || !inView) return;
		markSeen(predictionId);
		setFlipped(0);
		const timers: ReturnType<typeof setTimeout>[] = [];
		cards.forEach((_, index) => {
			timers.push(
				setTimeout(() => {
					setFlipped(index + 1);
					haptic("tick");
				}, 450 + index * step),
			);
		});
		timers.push(setTimeout(() => haptic("confirm"), 450 + cards.length * step + 250));
		return () => timers.forEach(clearTimeout);
		// Runs when picks close in view, and on Replay (round).
	}, [round, inView, locked]);

	const isUp = (index: number) => {
		if (status === "draft") return false;
		if (!locked) return true;
		return round === -1 || index < flipped;
	};

	return (
		<div ref={ref} className='relative'>
			{!reduce && done && round > -1 ? <Burst count={26} spread={140} delay={0.1} /> : null}
			<ul className='flex flex-col gap-1.5'>
				<AnimatePresence initial={false}>
					{cards.map((card, index) => {
						const tally = options.find((option) => option.option.id === card.bet?.option_id);
						const up = isUp(index);
						return (
							<m.li
								key={card.playerId}
								layout
								initial={reduce ? false : { opacity: 0, y: -14, scale: 0.96 }}
								animate={{ opacity: 1, y: 0, scale: 1 }}
								exit={{ opacity: 0, scale: 0.96 }}
								transition={{ type: "spring", stiffness: 420, damping: 30 }}
							>
								<button
									type='button'
									onClick={() => onOpenPlayer(card.playerId)}
									aria-label={
										up
											? `${card.isMe ? `${card.name} (you)` : card.name}: ${tally?.option.label ?? "no pick"}`
											: card.isMe
												? "You're in, pick hidden"
												: `${card.name} is in, pick hidden`
									}
									className='block w-full rounded-xl [perspective:900px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
								>
									<m.span
										className='relative block h-13 w-full [transform-style:preserve-3d]'
										initial={false}
										animate={{
											rotateX: up ? 180 : 0,
											scale: playing && index === flipped - 1 ? [1, 1.04, 1] : 1,
										}}
										transition={{ duration: reduce ? 0 : 0.5, ease: [0.3, 1.3, 0.5, 1] }}
									>
										<RowBack card={card} />
										<RowFace card={card} tally={tally} status={status} winningOptionId={winningOptionId} />
									</m.span>
								</button>
							</m.li>
						);
					})}
				</AnimatePresence>
			</ul>

			{locked ? (
				<m.div
					className='mt-3 flex flex-wrap items-center gap-1.5'
					initial={false}
					animate={done ? { opacity: 1, y: 0 } : { opacity: 0, y: 6 }}
					transition={{ duration: 0.3 }}
					aria-hidden={!done}
				>
					{counts.map(({ optionId, label, count }) => {
						const tally = options.find((option) => option.option.id === optionId);
						return (
							<span
								key={optionId}
								className='flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium'
							>
								<span className={cn("size-2 rounded-full", optionTone(tally?.index ?? 0).dot)} aria-hidden='true' />
								{count} on {label}
							</span>
						);
					})}
					<button
						type='button'
						onClick={() => setRound((value) => Math.max(1, value + 1))}
						disabled={!done}
						className='ml-auto flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
					>
						<RotateCcwIcon className='size-3' aria-hidden='true' />
						Replay
					</button>
					{callout ? <span className='basis-full pt-1 text-sm font-semibold'>{callout}</span> : null}
				</m.div>
			) : null}
		</div>
	);
}
