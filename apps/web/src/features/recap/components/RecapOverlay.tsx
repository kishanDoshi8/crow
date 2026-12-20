import { AnimatePresence, m, type PanInfo } from "framer-motion";
import { Share2Icon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { RecapMilestone, RecapResult, RecapStanding, Rival, TopCrow, TopUp } from "@/shared/lib/api";
import { haptic } from "@/shared/lib/effects";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui";
import { CrowTile } from "@/shared/ui/crow-mark";
import {
	recapItems,
	rivalryLines,
	summarize,
	type PlaceMove,
	type RecapItem,
	type RivalBySeries,
	type AwardsRecap,
	type MissedRecap,
	type WeekRecap,
} from "@/features/recap/lib/recap";
import {
	AwardsCard,
	CalledOffCard,
	MilestoneCard,
	RestCard,
	StreakCard,
	TopCrowCard,
	TopUpCard,
	MissedCard,
	WeekCard,
} from "@/features/recap/components/RecapMomentCard";
import { RecapResultCard } from "@/features/recap/components/RecapResultCard";
import { RecapSummary } from "@/features/recap/components/RecapSummary";

const INTRO = -1;
const SWIPE_PX = 60;

const cardVariants = {
	enter: (direction: number) => ({ opacity: 0, x: direction * 90, rotate: direction * 5, scale: 0.96 }),
	center: { opacity: 1, x: 0, rotate: 0, scale: 1 },
	exit: (direction: number) => ({ opacity: 0, x: direction * -120, rotate: direction * -7, scale: 0.96 }),
};

type Props = {
	results: RecapResult[];
	milestones: RecapMilestone[];
	// Last week's top crow per series, as the recap's last cards.
	topCrows?: TopCrow[];
	// This week's top-ups, as the recap's first card.
	topUps?: TopUp[];
	// Where you stand per series, for card lines and the summary.
	standings?: RecapStanding[];
	// Your head-to-head records, for a line where a result changed one.
	records?: Rival[];
	// Your week per series, on Monday: just before the top crow.
	weeks?: WeekRecap[];
	// What you missed, per series you sat out last week.
	missed?: MissedRecap[];
	// Last week's awards, per series.
	awards?: AwardsRecap[];
	// The room the recap is for.
	roomName: string;
	// At most this many results get a card each; the rest share one.
	cap?: number;
	// A replay of the last week rather than what's new.
	replay?: boolean;
	// "Call it" on the summary: close and go to the room.
	onOpenRoom?: (roomCode: string) => void;
	// reached: the cards the player got to (the rest stay new for next
	// time). share: they tapped "Share week" on the last card.
	onClose: (reached: RecapItem[], share?: TopCrow) => void;
	// The week to offer for sharing on the last card (Monday and replays).
	shareWeek?: TopCrow | null;
};

// The recap that opens with the app: an intro, one card per result (tap or
// swipe to go on), streaks and milestones, then a summary. Skip closes it at
// any point.
export default function RecapOverlay({
	results,
	milestones,
	topCrows = [],
	topUps = [],
	standings = [],
	records = [],
	weeks = [],
	missed = [],
	awards = [],
	roomName,
	cap,
	replay = false,
	onClose: close,
	onOpenRoom,
	shareWeek,
}: Readonly<Props>) {
	const summary = useMemo(() => summarize(results), [results]);
	const rivals = useMemo<RivalBySeries>(
		() =>
			new Map(
				standings.flatMap((standing) =>
					standing.rival ? [[standing.series_id, standing.rival] as const] : [],
				),
			),
		[standings],
	);
	// A new mix of sub-lines each time the recap opens.
	const [seed] = useState(() => Math.floor(Math.random() * 60));
	const items = useMemo(
		() => recapItems(results, milestones, seed, topCrows, topUps, { cap, weeks, missed, awards }),
		[results, milestones, seed, topCrows, topUps, cap, weeks, missed, awards],
	);
	// Head-to-head lines, by step.
	const rivalry = useMemo(() => rivalryLines(items, records, rivals), [items, records, rivals]);
	// The summary closes the recap, unless there's only a top crow to show.
	const hasSummary = results.length + milestones.length > 0;
	const last = hasSummary ? items.length : items.length - 1; // the final step
	// Where your place moved in each series, shown on that series' last
	// result card: from before the recap's first result to now.
	const placeMoves = useMemo(() => {
		const moves = new Map<number, PlaceMove>();
		const seriesCount = new Set(standings.map((standing) => standing.series_id)).size;
		for (const standing of standings) {
			if (standing.rank === null || standing.rank_before === undefined || standing.rank === standing.rank_before) {
				continue;
			}
			let lastStep = -1;
			items.forEach((entry, index) => {
				if (entry.kind === "result" && entry.result.series_id === standing.series_id) lastStep = index;
			});
			if (lastStep < 0) continue;
			moves.set(lastStep, {
				from: standing.rank_before,
				to: standing.rank,
				// Named only when the recap spans more than one series.
				seriesTitle: seriesCount > 1 ? standing.series_title : "",
			});
		}
		return moves;
	}, [items, standings]);
	const [step, setStep] = useState(INTRO);
	// The furthest card reached: everything up to it counts as watched.
	const furthest = useRef(INTRO);
	furthest.current = Math.max(furthest.current, step);
	const onClose = (share?: TopCrow) => close(items.slice(0, furthest.current + 1), share);
	const [direction, setDirection] = useState(1);
	const [revealed, setRevealed] = useState<Set<number>>(() => new Set());
	const [revealNow, setRevealNow] = useState(false);
	const dialogRef = useRef<HTMLDivElement>(null);
	// A swipe ends with a click too; don't count it as a tap.
	const draggedRef = useRef(false);

	const item = step >= 0 && step < items.length ? items[step] : null;
	const isCard = item?.kind === "result";
	// Streak and milestone cards have nothing held back.
	const currentRevealed = !isCard || revealed.has(step);

	const go = useCallback(
		(next: number) => {
			const clamped = Math.max(INTRO, Math.min(last, next));
			if (clamped === step) return;
			setDirection(clamped > step ? 1 : -1);
			setRevealNow(false);
			setStep(clamped);
			haptic("tap");
		},
		[last, step],
	);

	// Forward: show the result if it's still holding back, else the next card.
	const forward = useCallback(() => {
		if (isCard && !currentRevealed) {
			setRevealNow(true);
			return;
		}
		if (step < last) go(step + 1);
	}, [currentRevealed, go, isCard, last, step]);

	const markRevealed = useCallback(() => {
		setRevealed((prev) => (prev.has(step) ? prev : new Set(prev).add(step)));
	}, [step]);

	// Keep the page behind still, and put focus in the recap.
	useEffect(() => {
		const previousFocus = document.activeElement as HTMLElement | null;
		const { overflow } = document.body.style;
		document.body.style.overflow = "hidden";
		dialogRef.current?.focus();
		return () => {
			document.body.style.overflow = overflow;
			previousFocus?.focus?.();
		};
	}, []);

	const onKeyDown = (event: React.KeyboardEvent) => {
		if (event.key === "Escape") onClose();
		else if (event.key === "ArrowRight" || event.key === " " || event.key === "Enter") {
			if ((event.target as HTMLElement).closest("button")) return;
			event.preventDefault();
			forward();
		} else if (event.key === "ArrowLeft") go(step - 1);
	};

	const onStageClick = () => {
		if (draggedRef.current) {
			draggedRef.current = false;
			return;
		}
		forward();
	};

	const onDragEnd = (_: unknown, info: PanInfo) => {
		window.setTimeout(() => {
			draggedRef.current = false;
		}, 0);
		if (info.offset.x < -SWIPE_PX) forward();
		else if (info.offset.x > SWIPE_PX) go(step - 1);
	};

	const resultCount = results.length;
	const weekNumber = topCrows[0]?.week_number;
	let title = "Results are in";
	let introLine = `${resultCount} ${resultCount === 1 ? "result" : "results"} in ${roomName}`;
	if (replay) {
		title = "Last 7 days";
		introLine = resultCount > 0 ? `${resultCount} ${resultCount === 1 ? "result" : "results"} in ${roomName}` : roomName;
	} else if (resultCount === 0 && milestones.length > 0) {
		title = milestones.length === 1 ? "New milestone" : "New milestones";
		introLine = roomName;
	} else if (resultCount === 0) {
		// Only Monday's cards: the top-up, your week, the top crow.
		title = "A new week";
		introLine = weekNumber ? `Week ${weekNumber} in ${roomName}` : `Weekly top-up in ${roomName}`;
	}

	return createPortal(
		<m.div
			ref={dialogRef}
			role='dialog'
			aria-modal='true'
			aria-label='Your results'
			tabIndex={-1}
			onKeyDown={onKeyDown}
			className='fixed inset-0 z-[70] flex flex-col bg-background outline-none'
			initial={{ opacity: 0 }}
			animate={{ opacity: 1 }}
			exit={{ opacity: 0, transition: { duration: 0.2 } }}
		>
			{/* Stories-style progress, and Skip. */}
			<div className='mx-auto flex w-full max-w-md items-center gap-3 px-4 pt-[max(env(safe-area-inset-top),1rem)]'>
				{/* A replay can jump straight to any card. */}
				<div className='flex flex-1 gap-1' aria-hidden={replay ? undefined : true}>
					{(hasSummary ? [...items, null] : items).map((_, i) => {
						const bar = (
							<span className='block h-1 w-full overflow-hidden rounded-full bg-muted'>
								<m.span
									className='block h-full rounded-full bg-foreground'
									initial={false}
									animate={{ width: i < step || (i === step && (i === last || currentRevealed)) ? "100%" : i === step ? "35%" : "0%" }}
									transition={{ duration: 0.3 }}
								/>
							</span>
						);
						return replay ? (
							<button
								key={i}
								type='button'
								onClick={() => go(i)}
								aria-label={i === last && hasSummary ? "Go to summary" : `Go to card ${i + 1}`}
								aria-current={i === step ? "step" : undefined}
								className='-my-3 flex-1 rounded-sm py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
							>
								{bar}
							</button>
						) : (
							<span key={i} className='flex-1'>
								{bar}
							</span>
						);
					})}
				</div>
				<Button variant='ghost' size='sm' onClick={() => onClose()} className='-mr-2 shrink-0'>
					{step === last ? "Close" : "Skip"}
				</Button>
			</div>

			{/* The stage: tap or swipe to move through. */}
			<div
				className='relative mx-auto flex w-full max-w-md flex-1 items-center px-4'
				onClick={step === INTRO || step === last ? undefined : onStageClick}
			>
				{/* Cards still to come peek out behind the current one. */}
				{item && last - step > 1 ? (
					<div aria-hidden='true' className='pointer-events-none absolute inset-x-4 top-1/2 -translate-y-1/2'>
						<div className='mx-auto h-[min(66dvh,560px)] [@media(max-height:700px)]:h-[76dvh] w-[92%] translate-y-4 rounded-3xl border bg-card/60' />
					</div>
				) : null}

				<AnimatePresence mode='wait' custom={direction} initial={false}>
					<m.div
						key={step}
						custom={direction}
						variants={cardVariants}
						initial='enter'
						animate='center'
						exit='exit'
						transition={{ type: "spring", stiffness: 420, damping: 34 }}
						drag={step === INTRO ? false : "x"}
						dragConstraints={{ left: 0, right: 0 }}
						dragElastic={0.6}
						onDragStart={() => {
							draggedRef.current = true;
						}}
						onDragEnd={onDragEnd}
						className='relative w-full touch-pan-y'
					>
						{step === INTRO ? (
							<Intro
								title={title}
								line={introLine}
								onStart={() => go(0)}
							/>
						) : !item ? (
							<RecapSummary
								summary={summary}
								milestones={milestones.length}
								standings={standings}
								onOpenRoom={
									onOpenRoom &&
									((roomCode) => {
										onClose();
										onOpenRoom(roomCode);
									})
								}
							/>
						) : item.kind === "streak" ? (
							<StreakCard roomName={item.roomName} streak={item.streak} />
						) : item.kind === "milestone" ? (
							<MilestoneCard milestone={item.milestone} replay={replay} />
						) : item.kind === "calledOff" ? (
							<CalledOffCard results={item.results} />
						) : item.kind === "topCrow" ? (
							<TopCrowCard crow={item.crow} />
						) : item.kind === "topUp" ? (
							<TopUpCard topUps={item.topUps} />
						) : item.kind === "rest" ? (
							<RestCard results={item.results} />
						) : item.kind === "missed" ? (
							<MissedCard missed={item.missed} />
						) : item.kind === "awards" ? (
							<AwardsCard awards={item.awards} />
						) : item.kind === "week" ? (
							<WeekCard week={item.week} />
						) : (
							<RecapResultCard
								result={item.result}
								index={item.index}
								variant={item.variant}
								placeMove={placeMoves.get(step)}
								rivalryLine={rivalry.get(step)}
								rivals={rivals}
								revealNow={revealNow || revealed.has(step)}
								onRevealed={markRevealed}
							/>
						)}
					</m.div>
				</AnimatePresence>
			</div>

			<div className='mx-auto flex w-full max-w-md flex-col items-center gap-2 px-4 pb-[max(env(safe-area-inset-bottom),1.25rem)] pt-3'>
				{step === last ? (
					<div className='flex w-full gap-2'>
						{shareWeek ? (
							<Button variant='linear' size='lg' className='flex-1' onClick={() => onClose(shareWeek)}>
								<Share2Icon />
								Share week {shareWeek.week_number}
							</Button>
						) : null}
						<Button
							variant={shareWeek ? "outline" : "default"}
							size='lg'
							className='flex-1'
							onClick={() => onClose()}
						>
							Done
						</Button>
					</div>
				) : (
					<p
						className={cn(
							"h-5 text-xs text-muted-foreground transition-opacity",
							step === INTRO && "opacity-0",
						)}
					>
						{isCard && !currentRevealed ? "Tap to show it now" : "Tap or swipe for the next one"}
					</p>
				)}
			</div>
		</m.div>,
		document.body,
	);
}

function Intro({ title, line, onStart }: Readonly<{ title: string; line: string; onStart: () => void }>) {
	return (
		<div className='flex h-[min(66dvh,560px)] [@media(max-height:700px)]:h-[76dvh] flex-col items-center justify-center text-center'>
			<div className='relative'>
				{/* Rings ripple out from the crow. */}
				{[0, 1, 2].map((i) => (
					<m.span
						key={i}
						aria-hidden='true'
						className='absolute inset-0 rounded-[30%] border-2 border-primary/50'
						animate={{ scale: [1, 2.2], opacity: [0.6, 0] }}
						transition={{ duration: 2, repeat: Infinity, delay: i * 0.6, ease: "easeOut" }}
					/>
				))}
				<m.div
					initial={{ scale: 0.3, rotate: -20, opacity: 0 }}
					animate={{ scale: 1, rotate: 0, opacity: 1 }}
					transition={{ type: "spring", stiffness: 260, damping: 14 }}
				>
					<CrowTile size={88} />
				</m.div>
			</div>
			<m.h2
				className='mt-10 text-4xl font-black tracking-tight'
				initial={{ opacity: 0, y: 12 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.25 }}
			>
				{title}
			</m.h2>
			<m.p
				className='mt-2 text-muted-foreground'
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.4 }}
			>
				{line}
			</m.p>
			<m.div
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.6 }}
				className='mt-8'
			>
				<Button size='lg' variant='linear' onClick={onStart} className='min-w-40'>
					Let's see
				</Button>
			</m.div>
		</div>
	);
}
