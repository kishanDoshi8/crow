import { m, useReducedMotion, type TargetAndTransition } from "framer-motion";
import { CheckIcon, CircleSlashIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { RecapResult } from "@/shared/lib/api";
import { haptic } from "@/shared/lib/effects";
import { cn, formatSignedPoints } from "@/shared/lib/utils";
import { Burst } from "@/shared/ui";
import { CrowTile } from "@/shared/ui/crow-mark";
import {
	calledLine,
	flavourLine,
	outcomeOf,
	storyLine,
	type RecapOutcome,
	type RivalBySeries,
} from "@/features/recap/lib/recap";
import { CountTo } from "@/features/recap/components/CountTo";

// How long the result holds back before it shows, in ms. Long enough to
// lean in, short enough not to drag over ten cards.
const SUSPENSE_MS = 1100;
// After the first few cards the pause gets shorter, so a long recap moves.
const QUICK_AFTER = 5;
const QUICK_SUSPENSE_MS = 550;
const TICKS = 3;

const STAMP: Record<RecapOutcome, { label: string; Icon: typeof CheckIcon; tone: string; ring: string }> = {
	bigWin: { label: "Called it", Icon: CheckIcon, tone: "text-win", ring: "border-win bg-win/15" },
	win: { label: "Called it", Icon: CheckIcon, tone: "text-win", ring: "border-win bg-win/15" },
	loss: { label: "Missed it", Icon: XIcon, tone: "text-loss", ring: "border-loss bg-loss/10" },
	neutral: {
		label: "No result",
		Icon: CircleSlashIcon,
		tone: "text-muted-foreground",
		ring: "border-border bg-muted",
	},
};

// The glow behind a revealed card: theme colours mixed in, so every theme
// keeps its own win and loss.
const GLOW: Record<RecapOutcome, string | undefined> = {
	bigWin:
		"radial-gradient(120% 70% at 50% 100%, color-mix(in oklch, var(--win) 38%, transparent), transparent 70%), radial-gradient(80% 50% at 50% 0%, color-mix(in oklch, var(--accent) 22%, transparent), transparent 70%)",
	win: "radial-gradient(120% 65% at 50% 100%, color-mix(in oklch, var(--win) 28%, transparent), transparent 70%)",
	loss: "radial-gradient(120% 60% at 50% 100%, color-mix(in oklch, var(--loss) 18%, transparent), transparent 70%)",
	neutral: undefined,
};

const CARD_MOTION: Record<RecapOutcome, TargetAndTransition> = {
	bigWin: { scale: [1, 1.06, 0.99, 1], transition: { duration: 0.6, ease: "easeOut" } },
	win: { scale: [1, 1.035, 1], transition: { duration: 0.45, ease: "easeOut" } },
	loss: { x: [0, -12, 10, -6, 4, 0], transition: { duration: 0.45 } },
	neutral: { opacity: [0.85, 1], transition: { duration: 0.3 } },
};

// Under the points: a playful line that changes from card to card, then the
// story (who called it with you, who saw it coming), else the count.
function lines(result: RecapResult, outcome: RecapOutcome, variant: number, rivals?: RivalBySeries) {
	if (outcome === "neutral") return { main: "Everyone gets their points back.", story: null };
	const story = storyLine(result, rivals) ?? (outcome === "loss" ? null : calledLine(result));
	return { main: flavourLine(outcome, variant), story };
}

// One result in the recap: the question and your pick, a short pause, then
// the result lands with its own feel. Tapping during the pause shows it
// straight away (`revealNow`).
export function RecapResultCard({
	result,
	index = 0,
	variant = 0,
	rivals,
	revealNow,
	onRevealed,
}: Readonly<{
	result: RecapResult;
	// Its place among the results, for the pause length.
	index?: number;
	// Which sub-line to use (see flavourLine).
	variant?: number;
	rivals?: RivalBySeries;
	revealNow: boolean;
	onRevealed: () => void;
}>) {
	const reduceMotion = useReducedMotion();
	const [revealed, setRevealed] = useState(false);
	const outcome = outcomeOf(result);
	const stamp = STAMP[outcome];
	const isWin = outcome === "win" || outcome === "bigWin";

	// The lead-up: a few light ticks, then the result.
	useEffect(() => {
		if (revealed) return;
		const pause = index >= QUICK_AFTER ? QUICK_SUSPENSE_MS : SUSPENSE_MS;
		const wait = revealNow ? 0 : reduceMotion ? 350 : pause;
		const ticks = revealNow
			? []
			: Array.from({ length: TICKS }, (_, i) =>
					window.setTimeout(() => haptic("tick"), ((i + 1) * wait) / (TICKS + 1)),
				);
		const done = window.setTimeout(() => setRevealed(true), wait);
		return () => {
			ticks.forEach((id) => window.clearTimeout(id));
			window.clearTimeout(done);
		};
	}, [revealNow, revealed, reduceMotion, index]);

	// Once per card: the buzz, and tell the recap it's been seen.
	const onRevealedRef = useRef(onRevealed);
	onRevealedRef.current = onRevealed;
	useEffect(() => {
		if (!revealed) return;
		haptic(outcome === "neutral" ? "neutral" : outcome);
		onRevealedRef.current();
	}, [revealed, outcome]);

	const pickWasWinner = result.status === "revealed" && result.winning_label === result.my_pick;
	const { main: line, story } = revealed ? lines(result, outcome, variant, rivals) : { main: null, story: null };

	return (
		<m.article
			animate={revealed ? CARD_MOTION[outcome] : undefined}
			className={cn(
				"relative flex h-[min(66dvh,560px)] w-full flex-col rounded-3xl border bg-card p-6 text-card-foreground shadow-2xl transition-colors duration-500",
				revealed && isWin && "border-win/60",
				revealed && outcome === "loss" && "border-loss/40",
			)}
		>
			{/* Glow fades in behind the content when the result lands. */}
			<m.div
				aria-hidden='true'
				className='pointer-events-none absolute inset-0 rounded-[inherit]'
				style={{ background: GLOW[outcome] }}
				initial={{ opacity: 0 }}
				animate={{ opacity: revealed ? 1 : 0 }}
				transition={{ duration: 0.6 }}
			/>

			<div className='relative flex min-w-0 items-center gap-2 text-xs font-medium text-muted-foreground'>
				<span className='truncate'>{result.room_name}</span>
				{result.series_title ? (
					<>
						<span aria-hidden='true'>·</span>
						<span className='truncate'>{result.series_title}</span>
					</>
				) : null}
			</div>

			<h2 className='relative mt-3 line-clamp-4 text-2xl font-bold leading-tight tracking-tight text-balance'>
				{result.title}
			</h2>

			<div className='relative mt-5 flex flex-wrap items-center gap-2'>
				<span className='text-xs text-muted-foreground'>Your pick</span>
				<m.span
					className={cn(
						"rounded-full border px-3 py-1 text-sm font-semibold",
						revealed && pickWasWinner ? "border-win/60 bg-win/15 text-win" : "bg-muted",
						revealed && outcome === "loss" && "line-through decoration-loss/70 decoration-2",
					)}
					animate={revealed && pickWasWinner ? { scale: [1, 1.12, 1] } : undefined}
					transition={{ duration: 0.4, delay: 0.1 }}
				>
					{result.my_pick}
				</m.span>
			</div>
			{revealed && outcome === "loss" && result.winning_label ? (
				<m.p
					className='relative mt-2 text-sm text-muted-foreground'
					initial={{ opacity: 0, y: 4 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ delay: 0.25 }}
				>
					Winner: <span className='font-semibold text-foreground'>{result.winning_label}</span>
				</m.p>
			) : null}

			{/* The result area. */}
			<div className='relative mt-auto flex min-h-40 flex-col items-center justify-end text-center'>
				{revealed ? (
					<>
						{isWin ? (
							<>
								<Burst
									count={outcome === "bigWin" ? 64 : 36}
									spread={outcome === "bigWin" ? 220 : 170}
									colors={outcome === "bigWin" ? BIG_WIN_COLORS : WIN_COLORS}
								/>
								{outcome === "bigWin" ? (
									<Burst count={36} spread={150} delay={0.25} colors={BIG_WIN_COLORS} />
								) : null}
							</>
						) : null}

						{outcome === "loss" ? (
							<m.div
								aria-hidden='true'
								className='mb-3'
								initial={{ y: -140, rotate: -25, opacity: 0 }}
								animate={{ y: 0, rotate: 0, opacity: 1 }}
								transition={{ type: "spring", stiffness: 380, damping: 14, delay: 0.15 }}
							>
								<CrowTile size={44} />
							</m.div>
						) : null}

						<m.div
							className={cn(
								"flex items-center gap-1.5 rounded-full border-2 px-4 py-1.5 text-base font-extrabold tracking-wide",
								stamp.ring,
								stamp.tone,
							)}
							initial={{ scale: 2.4, opacity: 0, rotate: -14 }}
							animate={{ scale: 1, opacity: 1, rotate: -4 }}
							transition={{ type: "spring", stiffness: 520, damping: 22 }}
						>
							<stamp.Icon className='size-4' strokeWidth={3} />
							{stamp.label}
						</m.div>

						<p className={cn("mt-3 text-5xl font-black tabular-nums", stamp.tone)}>
							{outcome === "neutral" ? (
								<span className='text-3xl font-bold'>Points back</span>
							) : (
								<>
									<CountTo value={result.net} format={formatSignedPoints} delay={0.15} />
									<span className='ml-1 text-xl font-bold'>pts</span>
								</>
							)}
						</p>

						{line ? (
							<m.p
								className='mt-1.5 text-sm font-medium text-foreground/80'
								initial={{ opacity: 0 }}
								animate={{ opacity: 1 }}
								transition={{ delay: 0.35 }}
							>
								{line}
							</m.p>
						) : null}
						{story ? (
							<m.p
								className='mt-0.5 text-sm text-foreground/80'
								initial={{ opacity: 0, y: 4 }}
								animate={{ opacity: 1, y: 0 }}
								transition={{ delay: 0.55 }}
							>
								{story}
							</m.p>
						) : null}
					</>
				) : (
					<Suspense />
				)}
			</div>
		</m.article>
	);
}

const WIN_COLORS = ["var(--win)", "var(--accent)", "var(--primary)"];
const BIG_WIN_COLORS = ["var(--accent)", "var(--win)", "var(--primary)", "var(--activity)"];

// The pause before the result: three dots breathing.
function Suspense() {
	return (
		<div className='flex flex-col items-center gap-3 pb-6'>
			<div className='flex gap-2' aria-hidden='true'>
				{[0, 1, 2].map((i) => (
					<m.span
						key={i}
						className='size-3 rounded-full bg-foreground/70'
						animate={{ scale: [0.6, 1.15, 0.6], opacity: [0.35, 1, 0.35] }}
						transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
					/>
				))}
			</div>
			<p className='text-sm text-muted-foreground'>And the result is…</p>
		</div>
	);
}
