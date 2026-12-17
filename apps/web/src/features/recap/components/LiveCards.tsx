import { AnimatePresence, m, type PanInfo } from "framer-motion";
import { CheckIcon, CircleSlashIcon, FlameIcon, XIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { RecapMilestone, RecapResult } from "@/shared/lib/api";
import { haptic } from "@/shared/lib/effects";
import { isMilestoneType } from "@/shared/lib/milestones";
import { getMilestoneVisual } from "@/shared/lib/seriesRecognitionVisuals";
import { cn, formatSignedPoints } from "@/shared/lib/utils";
import { Burst } from "@/shared/ui";
import { isCalled, outcomeOf, STREAK_MIN } from "@/features/recap/lib/recap";

export type LiveCard =
	| { kind: "result"; key: string; result: RecapResult }
	| { kind: "milestone"; key: string; milestone: RecapMilestone };

// How long a card stays before it slides away.
const SHOW_MS = 6500;

type Props = {
	cards: LiveCard[];
	onDismiss: (key: string) => void;
	onOpen: (card: LiveCard) => void;
};

// A result or milestone that lands while the app is open slides in at the
// top: the outcome, the points and a little burst. Tap to open it, swipe to
// put it away; it goes by itself after a few seconds.
export function LiveCards({ cards, onDismiss, onOpen }: Readonly<Props>) {
	return createPortal(
		<div
			aria-live='polite'
			className='pointer-events-none fixed inset-x-0 top-0 z-[65] flex flex-col items-center gap-2 px-3 pt-[max(env(safe-area-inset-top),0.75rem)]'
		>
			<AnimatePresence initial={false}>
				{cards.map((card) => (
					<Card key={card.key} card={card} onDismiss={() => onDismiss(card.key)} onOpen={() => onOpen(card)} />
				))}
			</AnimatePresence>
		</div>,
		document.body,
	);
}

function Card({ card, onDismiss, onOpen }: Readonly<{ card: LiveCard; onDismiss: () => void; onOpen: () => void }>) {
	// Goes by itself once, after SHOW_MS.
	const dismissRef = useRef(onDismiss);
	dismissRef.current = onDismiss;
	useEffect(() => {
		const timer = window.setTimeout(() => dismissRef.current(), SHOW_MS);
		return () => window.clearTimeout(timer);
	}, []);

	const onDragEnd = (_: unknown, info: PanInfo) => {
		if (Math.abs(info.offset.x) > 80 || info.offset.y < -30) onDismiss();
	};

	return (
		<m.div
			layout
			drag
			dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
			dragElastic={0.7}
			onDragEnd={onDragEnd}
			initial={{ opacity: 0, y: -60, scale: 0.9 }}
			animate={{ opacity: 1, y: 0, scale: 1 }}
			exit={{ opacity: 0, y: -40, scale: 0.95, transition: { duration: 0.2 } }}
			transition={{ type: "spring", stiffness: 420, damping: 28 }}
			className='pointer-events-auto relative w-full max-w-md'
		>
			{card.kind === "result" ? (
				<ResultContent result={card.result} onOpen={onOpen} onDismiss={onDismiss} />
			) : (
				<MilestoneContent milestone={card.milestone} onOpen={onOpen} onDismiss={onDismiss} />
			)}
		</m.div>
	);
}

const SHELL =
	"flex w-full items-center gap-3 rounded-2xl border bg-popover/95 py-2.5 pl-3 pr-2 text-left text-popover-foreground shadow-xl backdrop-blur";

function DismissButton({ onDismiss }: Readonly<{ onDismiss: () => void }>) {
	return (
		<button
			type='button'
			onClick={(event) => {
				event.stopPropagation();
				onDismiss();
			}}
			aria-label='Dismiss'
			className='flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground'
		>
			<XIcon className='size-4' />
		</button>
	);
}

function ResultContent({
	result,
	onOpen,
	onDismiss,
}: Readonly<{ result: RecapResult; onOpen: () => void; onDismiss: () => void }>) {
	const outcome = outcomeOf(result);
	const won = outcome === "win" || outcome === "bigWin";
	const streak = isCalled(result) && result.room_streak >= STREAK_MIN ? result.room_streak : null;

	useEffect(() => {
		haptic(outcome === "neutral" ? "neutral" : outcome);
	}, [outcome]);

	const Icon = won ? CheckIcon : outcome === "loss" ? XIcon : CircleSlashIcon;
	let headline = "No result · points back";
	if (won) headline = `Called it · ${formatSignedPoints(result.net)} pts`;
	else if (outcome === "loss") headline = `Missed it · ${formatSignedPoints(result.net)} pts`;

	return (
		<div className={cn(SHELL, won && "border-win/50", outcome === "loss" && "border-loss/40")}>
			<button type='button' onClick={onOpen} className='flex min-w-0 flex-1 items-center gap-3 text-left'>
				<span
					className={cn(
						"relative flex size-10 shrink-0 items-center justify-center rounded-full",
						won ? "bg-win/15 text-win" : outcome === "loss" ? "bg-loss/15 text-loss" : "bg-muted text-muted-foreground",
					)}
				>
					{won ? <Burst count={outcome === "bigWin" ? 26 : 16} spread={outcome === "bigWin" ? 90 : 60} /> : null}
					<m.span
						initial={{ scale: 0.2, rotate: -40 }}
						animate={{ scale: 1, rotate: 0 }}
						transition={{ type: "spring", stiffness: 500, damping: 14, delay: 0.1 }}
						className='flex'
					>
						<Icon className='size-5' strokeWidth={3} aria-hidden='true' />
					</m.span>
				</span>
				<span className='min-w-0 flex-1'>
					<span className='flex items-center gap-1.5'>
						<span
							className={cn(
								"truncate text-sm font-bold tabular-nums",
								won ? "text-win" : outcome === "loss" ? "text-loss" : "text-muted-foreground",
							)}
						>
							{headline}
						</span>
						{streak ? (
							<span
								className='flex shrink-0 items-center gap-0.5 rounded-full bg-accent/15 px-1.5 text-[11px] font-semibold leading-[18px] text-accent tabular-nums'
								aria-label={`${streak} in a row`}
							>
								<FlameIcon className='size-3' aria-hidden='true' />
								{streak}
							</span>
						) : null}
					</span>
					<span className='block truncate text-sm font-medium'>{result.title}</span>
					<span className='block truncate text-xs text-muted-foreground'>{result.room_name}</span>
				</span>
			</button>
			<DismissButton onDismiss={onDismiss} />
		</div>
	);
}

function MilestoneContent({
	milestone,
	onOpen,
	onDismiss,
}: Readonly<{ milestone: RecapMilestone; onOpen: () => void; onDismiss: () => void }>) {
	useEffect(() => {
		haptic("bigWin");
	}, []);
	if (!isMilestoneType(milestone.milestone_type)) return null;
	const visual = getMilestoneVisual(milestone.milestone_type);

	return (
		<div className={cn(SHELL, "border-rank-1/50")}>
			<button type='button' onClick={onOpen} className='flex min-w-0 flex-1 items-center gap-3 text-left'>
				<span className='relative flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-rank-1 bg-rank-1/15 text-rank-1'>
					<Burst count={22} spread={80} colors={["var(--rank-1)", "var(--accent)", "var(--win)"]} />
					<m.span
						initial={{ scale: 0, rotate: -180 }}
						animate={{ scale: 1, rotate: 0 }}
						transition={{ type: "spring", stiffness: 300, damping: 14 }}
						className='flex'
					>
						<visual.Icon className='size-5' aria-hidden='true' />
					</m.span>
				</span>
				<span className='min-w-0 flex-1'>
					<span className='block text-sm font-bold text-rank-1'>New milestone: {visual.label}</span>
					<span className='block truncate text-sm'>{visual.description}</span>
					<span className='block truncate text-xs text-muted-foreground'>{milestone.room_name}</span>
				</span>
			</button>
			<DismissButton onDismiss={onDismiss} />
		</div>
	);
}
