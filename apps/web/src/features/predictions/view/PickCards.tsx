import { AnimatePresence, m, useInView, useReducedMotion } from "framer-motion";
import { RotateCcwIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Bet } from "@/features/predictions/types/bet";
import { formatPoints, initials, optionTone, type OptionTally } from "@/features/predictions/lib/predictionView";
import { haptic } from "@/shared/lib/effects";
import { cn } from "@/shared/lib/utils";
import { Burst } from "@/shared/ui";
import { CrowGlyph } from "@/shared/ui/crow-mark";

// A player in the row of cards: who, and once picks close, what they picked.
export type PickCard = { playerId: string; name: string; isMe: boolean; bet?: Bet };

// Four across on a phone, whatever its width; more on bigger screens.
const GRID = "grid grid-cols-4 gap-2 md:grid-cols-6";
const CARD = "relative aspect-[3/4] w-full";

// The back of a card: the crow, faint, inside a sunset rim.
function CardBack({ isMe }: Readonly<{ isMe: boolean }>) {
	return (
		<span
			className={cn(
				"absolute inset-0 rounded-xl bg-linear-135 from-action-from to-action-to p-0.5 shadow-md [backface-visibility:hidden]",
				!isMe && "opacity-90",
			)}
		>
			<span className='flex size-full items-center justify-center rounded-[10px] bg-card'>
				<CrowGlyph className='size-9 text-foreground opacity-30' />
			</span>
		</span>
	);
}

// The face: the option, in its colour.
function CardFace({ tally, amount }: Readonly<{ tally?: OptionTally; amount?: number }>) {
	const tone = optionTone(tally?.index ?? 0);
	return (
		<span
			className={cn(
				"absolute inset-0 flex flex-col overflow-hidden rounded-xl border bg-card shadow-md [backface-visibility:hidden]",
				"[transform:rotateY(180deg)]",
			)}
		>
			<span className={cn("h-1.5 w-full shrink-0", tone.bar)} aria-hidden='true' />
			<span className='flex flex-1 flex-col items-center justify-center gap-1 px-1 text-center'>
				<span className='line-clamp-2 max-w-full text-xs font-semibold leading-tight break-words'>
					{tally?.option.label ?? "?"}
				</span>
				{amount === undefined ? null : (
					<span className='text-[10px] tabular-nums text-muted-foreground'>{formatPoints(amount)} pts</span>
				)}
			</span>
		</span>
	);
}

function Name({ card }: Readonly<{ card: PickCard }>) {
	return (
		<span className='mt-1.5 block w-full truncate text-center text-[11px] text-muted-foreground'>
			{card.isMe ? "You" : card.name}
		</span>
	);
}

// While picks are open: everyone who's in, face down, in the order they
// picked. New arrivals deal in.
export function FaceDownCards({
	cards,
	onOpenPlayer,
}: Readonly<{ cards: PickCard[]; onOpenPlayer: (playerId: string) => void }>) {
	const reduce = useReducedMotion();
	return (
		<ul className={GRID}>
			<AnimatePresence initial={false}>
				{cards.map((card) => (
					<m.li
						key={card.playerId}
						layout
						initial={reduce ? false : { opacity: 0, y: -18, rotate: -8, scale: 0.8 }}
						animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
						exit={{ opacity: 0, scale: 0.8 }}
						transition={{ type: "spring", stiffness: 420, damping: 26 }}
					>
						<button
							type='button'
							onClick={() => onOpenPlayer(card.playerId)}
							aria-label={card.isMe ? "You're in, pick hidden" : `${card.name} is in, pick hidden`}
							className='block w-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
						>
							<span className={cn(CARD, "block")} title={card.name}>
								<CardBack isMe={card.isMe} />
								<span
									className='absolute -bottom-1.5 left-1/2 flex size-6 -translate-x-1/2 items-center justify-center rounded-full border-2 border-background bg-secondary text-[10px] font-semibold'
									aria-hidden='true'
								>
									{initials(card.name)}
								</span>
							</span>
							<Name card={card} />
						</button>
					</m.li>
				))}
			</AnimatePresence>
		</ul>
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
function isSeen(predictionId: string) {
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

// Picks just closed: the cards flip one by one, in pick order, then the
// split and a callout land. Plays once per question on this device (when
// it scrolls into view); tap Replay to see it again.
export function RevealCards({
	predictionId,
	cards,
	options,
	onOpenPlayer,
}: Readonly<{
	predictionId: string;
	cards: PickCard[];
	options: OptionTally[];
	onOpenPlayer: (playerId: string) => void;
}>) {
	const reduce = useReducedMotion();
	const ref = useRef<HTMLDivElement>(null);
	const inView = useInView(ref, { once: true, amount: 0.4 });
	// Seen before (or reduced motion): start face up, no show.
	const [round, setRound] = useState(() => (reduce || isSeen(predictionId) ? -1 : 0));
	const [flipped, setFlipped] = useState(0);
	const playing = round >= 0 && flipped < cards.length;
	const done = round === -1 || flipped >= cards.length;
	const { counts, callout } = revealLines(cards, options);
	// Quicker per card when there are lots, so it never drags.
	const step = Math.min(220, 1800 / Math.max(cards.length, 1));

	useEffect(() => {
		if (round < 0 || !inView) return;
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
		// Restart only when asked to (round) or when it first comes into view.
	}, [round, inView]);

	return (
		<div ref={ref} className='relative'>
			{!reduce && done && round > -1 ? <Burst count={26} spread={140} delay={0.1} /> : null}
			<ul className={GRID}>
				{cards.map((card, index) => {
					const tally = options.find((option) => option.option.id === card.bet?.option_id);
					const isUp = round === -1 || index < flipped;
					return (
						<li key={card.playerId}>
							<button
								type='button'
								onClick={() => onOpenPlayer(card.playerId)}
								aria-label={`${card.isMe ? "You" : card.name}: ${tally?.option.label ?? "no pick"}`}
								className='block w-full rounded-xl [perspective:600px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
							>
								<m.span
									className={cn(CARD, "block [transform-style:preserve-3d]")}
									initial={false}
									animate={
										isUp
											? { rotateY: 180, scale: playing && index === flipped - 1 ? [1, 1.12, 1] : 1 }
											: { rotateY: 0, scale: 1 }
									}
									transition={{ duration: reduce ? 0 : 0.45, ease: [0.3, 1.4, 0.5, 1] }}
								>
									<CardBack isMe={card.isMe} />
									<CardFace tally={tally} amount={card.bet?.amount} />
								</m.span>
								<Name card={card} />
							</button>
						</li>
					);
				})}
			</ul>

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
				{callout ? <span className='basis-full pt-1 text-sm font-semibold'>{callout}</span> : null}
			</m.div>

			{done ? (
				<button
					type='button'
					onClick={() => setRound((value) => Math.max(1, value + 1))}
					className='absolute -top-9 right-0 flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
				>
					<RotateCcwIcon className='size-3' aria-hidden='true' />
					Replay
				</button>
			) : null}
		</div>
	);
}
