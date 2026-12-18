import { m } from "framer-motion";
import { CircleSlashIcon, CrownIcon, FlameIcon } from "lucide-react";
import { useEffect } from "react";
import type { RecapMilestone, RecapResult, TopCrow } from "@/shared/lib/api";
import { haptic } from "@/shared/lib/effects";
import { isMilestoneType } from "@/shared/lib/milestones";
import { getMilestoneVisual } from "@/shared/lib/seriesRecognitionVisuals";
import { Burst } from "@/shared/ui";
import { cn, formatSignedPoints, ordinal } from "@/shared/lib/utils";
import { CrowTile } from "@/shared/ui/crow-mark";
import { CountTo } from "@/features/recap/components/CountTo";

const CARD =
	"relative flex h-[min(66dvh,560px)] [@media(max-height:700px)]:h-[76dvh] w-full flex-col items-center justify-center rounded-3xl border bg-card p-6 text-center text-card-foreground shadow-2xl";

const STREAK_COLORS = ["var(--accent)", "var(--hot)", "var(--primary)"];
const MILESTONE_COLORS = ["var(--rank-1)", "var(--accent)", "var(--win)", "var(--primary)"];

// A run of called results in one room.
export function StreakCard({ roomName, streak }: Readonly<{ roomName: string; streak: number }>) {
	useEffect(() => {
		haptic("bigWin");
	}, []);

	return (
		<article className={`${CARD} border-accent/50`}>
			<div
				aria-hidden='true'
				className='pointer-events-none absolute inset-0 rounded-[inherit]'
				style={{
					background:
						"radial-gradient(90% 60% at 50% 40%, color-mix(in oklch, var(--accent) 26%, transparent), transparent 70%)",
				}}
			/>
			<div className='relative'>
				<Burst count={48} spread={190} delay={0.25} colors={STREAK_COLORS} />
				{/* The flame flickers. */}
				<m.div
					className='text-accent'
					initial={{ scale: 0.2, opacity: 0 }}
					animate={{ scale: [0.2, 1.2, 1], opacity: 1, rotate: [0, -6, 4, -3, 0] }}
					transition={{ duration: 0.8, ease: "easeOut" }}
				>
					<m.div
						animate={{ scaleY: [1, 1.08, 0.96, 1.05, 1], scaleX: [1, 0.96, 1.03, 0.98, 1] }}
						transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut", delay: 0.8 }}
						style={{ originY: 1 }}
					>
						<FlameIcon className='size-24' strokeWidth={1.75} aria-hidden='true' />
					</m.div>
				</m.div>
			</div>
			<p className='relative mt-4 text-7xl font-black tabular-nums text-accent'>
				<CountTo value={streak} format={(n) => String(n)} duration={0.7} delay={0.3} />
			</p>
			<h2 className='relative text-2xl font-bold'>in a row</h2>
			<p className='relative mt-2 max-w-64 text-sm text-muted-foreground'>
				You've called your last {streak} picks in {roomName}.
			</p>
		</article>
	);
}

// A career milestone cleared.
// replay: already shown once, so not "new".
export function MilestoneCard({
	milestone,
	replay = false,
}: Readonly<{ milestone: RecapMilestone; replay?: boolean }>) {
	useEffect(() => {
		haptic("bigWin");
	}, []);

	if (!isMilestoneType(milestone.milestone_type)) return null;
	const visual = getMilestoneVisual(milestone.milestone_type);

	return (
		<article className={`${CARD} border-rank-1/50`}>
			<div
				aria-hidden='true'
				className='pointer-events-none absolute inset-0 rounded-[inherit]'
				style={{
					background:
						"radial-gradient(90% 60% at 50% 38%, color-mix(in oklch, var(--rank-1) 24%, transparent), transparent 70%)",
				}}
			/>
			<p className='relative text-xs font-medium text-muted-foreground'>{milestone.room_name}</p>
			<div className='relative mt-6'>
				<Burst count={56} spread={200} delay={0.35} colors={MILESTONE_COLORS} />
				{/* Rays turn slowly behind the medal. */}
				<m.div
					aria-hidden='true'
					className='absolute -inset-10 rounded-full'
					style={{
						background:
							"repeating-conic-gradient(from 0deg, color-mix(in oklch, var(--rank-1) 30%, transparent) 0deg 10deg, transparent 10deg 30deg)",
						maskImage: "radial-gradient(circle, black 30%, transparent 70%)",
					}}
					animate={{ rotate: 360 }}
					transition={{ duration: 18, repeat: Infinity, ease: "linear" }}
				/>
				<m.div
					className='relative flex size-28 items-center justify-center rounded-full border-4 border-rank-1 bg-rank-1/15 text-rank-1'
					initial={{ scale: 0, rotate: -180 }}
					animate={{ scale: 1, rotate: 0 }}
					transition={{ type: "spring", stiffness: 220, damping: 14 }}
				>
					<visual.Icon className='size-12' aria-hidden='true' />
				</m.div>
			</div>
			<m.p
				className='relative mt-8 text-sm font-semibold text-rank-1'
				initial={{ opacity: 0, y: 6 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.4 }}
			>
				{replay ? "Milestone reached" : "New milestone"}
			</m.p>
			<m.h2
				className='relative mt-1 text-4xl font-black tracking-tight'
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.5 }}
			>
				{visual.label}
			</m.h2>
			<m.p
				className='relative mt-2 text-sm text-muted-foreground'
				initial={{ opacity: 0 }}
				animate={{ opacity: 1 }}
				transition={{ delay: 0.65 }}
			>
				{visual.description}
			</m.p>
		</article>
	);
}

// Every called-off question together: nothing was at stake, so no build-up.
export function CalledOffCard({ results }: Readonly<{ results: RecapResult[] }>) {
	useEffect(() => {
		haptic("neutral");
	}, []);

	return (
		<article className={cn(CARD, "justify-start")}>
			<m.div
				className='mt-8 flex size-16 items-center justify-center rounded-full bg-muted text-muted-foreground'
				initial={{ scale: 0.6, opacity: 0 }}
				animate={{ scale: 1, opacity: 1 }}
				transition={{ type: "spring", stiffness: 300, damping: 18 }}
			>
				<CircleSlashIcon className='size-7' aria-hidden='true' />
			</m.div>
			<h2 className='mt-5 text-3xl font-black tracking-tight'>No result</h2>
			<p className='mt-1 text-sm text-muted-foreground'>
				{results.length === 1 ? "1 question" : `${results.length} questions`} called off. Everyone gets their points back.
			</p>
			<ul className='mt-6 flex w-full min-h-0 flex-col divide-y overflow-y-auto rounded-2xl border text-left'>
				{results.map((result, i) => (
					<m.li
						key={result.prediction_id}
						className='px-3.5 py-2.5'
						initial={{ opacity: 0, y: 6 }}
						animate={{ opacity: 1, y: 0 }}
						transition={{ delay: 0.15 + Math.min(i, 6) * 0.05 }}
					>
						<p className='truncate text-sm font-medium'>{result.title}</p>
						<p className='truncate text-xs text-muted-foreground'>
							{result.room_name} · You picked {result.my_pick}
						</p>
					</m.li>
				))}
			</ul>
		</article>
	);
}

const TOP_CROW_COLORS = ["var(--rank-1)", "var(--accent)", "var(--primary)", "var(--win)"];

// Last week's top crow in a series: who gained the most points. A crown
// lands on the crow; when it's you, the confetti goes up too.
export function TopCrowCard({ crow }: Readonly<{ crow: TopCrow }>) {
	useEffect(() => {
		haptic(crow.is_me ? "bigWin" : "tap");
	}, [crow.is_me]);

	return (
		<article className={cn(CARD, "border-rank-1/50")}>
			<div
				aria-hidden='true'
				className='pointer-events-none absolute inset-0 rounded-[inherit]'
				style={{
					background: crow.is_me
						? "radial-gradient(90% 60% at 50% 38%, color-mix(in oklch, var(--rank-1) 30%, transparent), transparent 70%)"
						: "radial-gradient(90% 55% at 50% 38%, color-mix(in oklch, var(--rank-1) 16%, transparent), transparent 70%)",
				}}
			/>
			<p className='absolute inset-x-6 top-6 truncate text-xs font-medium text-muted-foreground'>
				{crow.room_name} · {crow.series_title} · Week {crow.week_number}
			</p>
			<div className='relative mt-6'>
				{crow.is_me ? <Burst count={64} spread={210} delay={0.55} colors={TOP_CROW_COLORS} /> : null}
				<m.div
					initial={{ scale: 0.4, opacity: 0 }}
					animate={{ scale: 1, opacity: 1 }}
					transition={{ type: "spring", stiffness: 260, damping: 16 }}
				>
					<CrowTile size={96} />
				</m.div>
				{/* The crown drops onto the crow's head. */}
				<m.div
					aria-hidden='true'
					className='absolute -top-9 left-1/2 text-rank-1'
					initial={{ x: "-50%", y: -70, rotate: -30, opacity: 0 }}
					animate={{ x: "-50%", y: 0, rotate: -8, opacity: 1 }}
					transition={{ type: "spring", stiffness: 380, damping: 12, delay: 0.35 }}
				>
					<CrownIcon className='size-12 fill-current' strokeWidth={1.5} />
				</m.div>
			</div>
			<m.p
				className='relative mt-8 text-sm font-semibold text-rank-1'
				initial={{ opacity: 0, y: 6 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.5 }}
			>
				Top crow
			</m.p>
			<m.h2
				className='relative mt-1 max-w-full truncate text-4xl font-black tracking-tight'
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.6 }}
			>
				{crow.is_me ? "That's you" : crow.username}
			</m.h2>
			<m.p
				className='relative mt-2 text-sm text-muted-foreground'
				initial={{ opacity: 0 }}
				animate={{ opacity: 1 }}
				transition={{ delay: 0.75 }}
			>
				Most points last week:{" "}
				<span className='whitespace-nowrap font-semibold tabular-nums text-win'>{formatSignedPoints(crow.net)} pts</span>
			</m.p>
			{!crow.is_me && crow.my_place !== null ? (
				<m.p
					className='relative mt-1 text-sm text-muted-foreground'
					initial={{ opacity: 0 }}
					animate={{ opacity: 1 }}
					transition={{ delay: 0.9 }}
				>
					You came {ordinal(crow.my_place)}.
				</m.p>
			) : null}
		</article>
	);
}
