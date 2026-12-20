import { m } from "framer-motion";
import { AwardIcon, BinocularsIcon, CalendarDaysIcon, CheckIcon, CircleSlashIcon, CrownIcon, FlameIcon, PlusIcon, XIcon } from "lucide-react";
import { useEffect } from "react";
import type { RecapMilestone, RecapResult, TopCrow, TopUp } from "@/shared/lib/api";
import { isCalled, type AwardsRecap, type MissedRecap, type WeekRecap } from "@/features/recap/lib/recap";
import { WEEK_AWARDS, weekAwardLine } from "@/shared/ui/week-awards";
import { haptic } from "@/shared/lib/effects";
import { isMilestoneType } from "@/shared/lib/milestones";
import { getMilestoneVisual } from "@/shared/lib/seriesRecognitionVisuals";
import { Burst, StatStrip } from "@/shared/ui";
import { cn, formatSignedPoints, ordinal } from "@/shared/lib/utils";
import { CrowTile } from "@/shared/ui/crow-mark";
import { CountTo } from "@/features/recap/components/CountTo";

const CARD =
	"relative flex h-[min(66dvh,560px)] [@media(max-height:700px)]:h-[76dvh] w-full flex-col items-center justify-center rounded-3xl border bg-card p-6 text-center text-card-foreground shadow-2xl";

const STREAK_COLORS = ["var(--accent)", "var(--hot)", "var(--primary)"];
const TOP_UP_COLORS = ["var(--win)", "var(--accent)", "var(--primary)"];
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

// Bits of "+" that float up into the total.
const RISERS = [-96, -60, -28, 4, 36, 70, 100];

// This week's top-ups: fresh points in one or more series. The total counts
// up, little pluses float into it, and each series' balance fills to now.
export function TopUpCard({ topUps }: Readonly<{ topUps: TopUp[] }>) {
	useEffect(() => {
		haptic("confirm");
	}, []);
	const total = topUps.reduce((sum, topUp) => sum + topUp.amount, 0);
	const single = topUps.length === 1 ? topUps[0] : null;

	return (
		<article className={cn(CARD, "border-win/50")}>
			<div
				aria-hidden='true'
				className='pointer-events-none absolute inset-0 rounded-[inherit]'
				style={{
					background:
						"radial-gradient(90% 60% at 50% 34%, color-mix(in oklch, var(--win) 22%, transparent), transparent 70%)",
				}}
			/>
			<p className='absolute inset-x-6 top-6 truncate text-xs font-medium text-muted-foreground'>
				{single ? `${single.room_name} · ${single.series_title}` : `${topUps.length} series`}
			</p>

			<div className='relative flex flex-col items-center'>
				<Burst count={40} spread={170} delay={0.9} colors={TOP_UP_COLORS} />
				{RISERS.map((x, i) => (
					<m.span
						key={x}
						aria-hidden='true'
						className='absolute top-full text-win'
						style={{ left: `calc(50% + ${x}px)` }}
						initial={{ opacity: 0, y: 40, scale: 0.6 }}
						animate={{ opacity: [0, 1, 1, 0], y: [40, -20, -70, -110], scale: [0.6, 1, 1, 0.3] }}
						transition={{ duration: 0.9, delay: 0.15 + i * 0.07, ease: "easeOut" }}
					>
						<PlusIcon className='size-4' strokeWidth={3} />
					</m.span>
				))}
				<m.p
					className='text-sm font-semibold text-win'
					initial={{ opacity: 0, y: 6 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ delay: 0.1 }}
				>
					Weekly top-up
				</m.p>
				<m.h2
					className='mt-2 text-6xl font-black tabular-nums tracking-tight text-win'
					initial={{ scale: 0.6, opacity: 0 }}
					animate={{ scale: [0.6, 1.12, 1], opacity: 1 }}
					transition={{ duration: 0.9, times: [0, 0.8, 1], ease: "easeOut", delay: 0.15 }}
				>
					<CountTo value={total} format={(value) => `+${Math.round(value).toLocaleString()}`} delay={0.2} duration={0.8} />
				</m.h2>
				<p className='mt-1 text-sm text-muted-foreground'>points to play with</p>
			</div>

			<ul className='relative mt-10 flex w-full max-w-xs flex-col gap-3 text-left'>
				{topUps.map((topUp, i) => (
					<TopUpRow key={topUp.series_id} topUp={topUp} showName={!single} delay={1 + i * 0.15} />
				))}
			</ul>
		</article>
	);
}

// One series: its balance bar fills from before the top-up to now.
function TopUpRow({ topUp, showName, delay }: Readonly<{ topUp: TopUp; showName: boolean; delay: number }>) {
	const balance = topUp.balance ?? topUp.amount;
	const before = Math.max(0, balance - topUp.amount);
	const from = balance > 0 ? (before / balance) * 100 : 0;

	return (
		<m.li initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }}>
			<div className='flex items-baseline justify-between gap-3 text-xs'>
				<span className='min-w-0 truncate text-muted-foreground'>
					{showName ? topUp.series_title : "Your points now"}
				</span>
				<span className='shrink-0 tabular-nums'>
					{showName ? (
						<>
							<span className='font-semibold text-win'>+{topUp.amount.toLocaleString()}</span>
							<span aria-hidden='true' className='mx-1.5 text-muted-foreground'>
								·
							</span>
						</>
					) : null}
					<span className='font-semibold'>{balance.toLocaleString()} pts</span>
				</span>
			</div>
			{/* What you had in grey, the top-up filling in after it. */}
			<div aria-hidden='true' className='relative mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted'>
				<div className='absolute inset-y-0 left-0 bg-muted-foreground/50' style={{ width: `${from}%` }} />
				<m.div
					className='absolute inset-y-0 rounded-r-full bg-win'
					style={{ left: `${from}%` }}
					initial={{ width: "0%" }}
					animate={{ width: `${100 - from}%` }}
					transition={{ duration: 0.8, delay: delay + 0.15, ease: "easeOut" }}
				/>
			</div>
		</m.li>
	);
}

function netTone(net: number) {
	if (net > 0) return "text-win";
	if (net < 0) return "text-loss";
	return "text-muted-foreground";
}

// The results past the recap's cap, together: how they went overall, then
// each one in a line.
export function RestCard({ results }: Readonly<{ results: RecapResult[] }>) {
	const called = results.filter(isCalled).length;
	const net = results.reduce((sum, result) => sum + result.net, 0);
	useEffect(() => {
		haptic("tap");
	}, []);

	return (
		<article className={cn(CARD, "justify-start")}>
			<m.h2
				className='mt-6 text-3xl font-black tracking-tight'
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
			>
				And the rest
			</m.h2>
			<p className='mt-1 text-sm text-muted-foreground'>
				{results.length} more {results.length === 1 ? "result" : "results"}
			</p>
			<StatStrip
				className='mt-5 w-full text-left'
				size='lg'
				stats={[
					{ label: "Called", value: `${called} of ${results.length}` },
					{
						label: "Points",
						value: <CountTo value={net} format={(value) => formatSignedPoints(Math.round(value))} delay={0.2} />,
						tone: netTone(net),
					},
				]}
			/>
			<ul className='mt-4 flex w-full min-h-0 flex-col divide-y overflow-y-auto rounded-2xl border text-left'>
				{results.map((result, i) => {
					const won = isCalled(result);
					return (
						<m.li
							key={result.prediction_id}
							className='flex items-center gap-3 px-3.5 py-2.5'
							initial={{ opacity: 0, x: -10 }}
							animate={{ opacity: 1, x: 0 }}
							transition={{ delay: 0.25 + Math.min(i, 8) * 0.06 }}
						>
							<span
								className={cn(
									"flex size-6 shrink-0 items-center justify-center rounded-full",
									won ? "bg-win/15 text-win" : "bg-loss/15 text-loss",
								)}
								aria-label={won ? "Called it" : "Missed it"}
							>
								{won ? <CheckIcon className='size-3.5' strokeWidth={3} /> : <XIcon className='size-3.5' strokeWidth={3} />}
							</span>
							<span className='min-w-0 flex-1 truncate text-sm font-medium'>{result.title}</span>
							<span className={cn("shrink-0 text-sm font-semibold tabular-nums", netTone(result.net))}>
								{formatSignedPoints(result.net)}
							</span>
						</m.li>
					);
				})}
			</ul>
		</article>
	);
}

// Your week in one series, on Monday: how many you called, where your place
// went, your best call and the player to chase.
export function WeekCard({ week }: Readonly<{ week: WeekRecap }>) {
	const up = (week.rank_change ?? 0) > 0 || week.newly_ranked;
	useEffect(() => {
		haptic(up ? "win" : "tap");
	}, [up]);
	const stats: { label: string; value: string; tone?: string }[] = [];
	if (week.rank !== null) {
		const change = week.rank_change ?? 0;
		stats.push({
			label: "Place",
			value:
				week.newly_ranked
					? `Now ${ordinal(week.rank)}`
					: change === 0
						? ordinal(week.rank)
						: `${change > 0 ? "Up" : "Down"} to ${ordinal(week.rank)}`,
			tone: week.newly_ranked || change > 0 ? "text-win" : change < 0 ? "text-loss" : undefined,
		});
	}
	stats.push({ label: "Points", value: formatSignedPoints(week.balance_change), tone: netTone(week.balance_change) });
	const rival = week.rival;

	return (
		<article className={cn(CARD, "border-accent/40")}>
			<div
				aria-hidden='true'
				className='pointer-events-none absolute inset-0 rounded-[inherit]'
				style={{
					background:
						"radial-gradient(90% 55% at 50% 28%, color-mix(in oklch, var(--accent) 18%, transparent), transparent 70%)",
				}}
			/>
			<p className='absolute inset-x-6 top-6 truncate text-xs font-medium text-muted-foreground'>{week.series_title}</p>
			<m.div
				className='relative flex size-14 items-center justify-center rounded-2xl bg-accent/15 text-accent'
				initial={{ scale: 0.4, rotate: -20, opacity: 0 }}
				animate={{ scale: 1, rotate: 0, opacity: 1 }}
				transition={{ type: "spring", stiffness: 320, damping: 14 }}
			>
				<CalendarDaysIcon className='size-7' aria-hidden='true' />
			</m.div>
			<m.p
				className='relative mt-4 text-sm font-semibold text-accent'
				initial={{ opacity: 0, y: 6 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.15 }}
			>
				Your week
			</m.p>
			<m.h2
				className='relative mt-1 text-3xl font-black tracking-tight'
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.25 }}
			>
				{week.week && week.week.picks > 0 ? `You called ${week.week.called} of ${week.week.picks}` : "A quiet week"}
			</m.h2>
			<m.div
				className='relative mt-5 w-full text-left'
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.4 }}
			>
				<StatStrip stats={stats} />
			</m.div>
			{week.best_call ? (
				<m.p
					className='relative mt-4 flex w-full items-baseline justify-between gap-3 text-left text-sm'
					initial={{ opacity: 0 }}
					animate={{ opacity: 1 }}
					transition={{ delay: 0.55 }}
				>
					<span className='min-w-0 truncate'>
						<span className='text-muted-foreground'>Best call: </span>
						{week.best_call.title}
					</span>
					<span className='shrink-0 font-semibold text-win tabular-nums'>{formatSignedPoints(week.best_call.net)}</span>
				</m.p>
			) : null}
			{rival ? (
				<m.p
					className='relative mt-2 w-full text-left text-sm text-muted-foreground'
					initial={{ opacity: 0 }}
					animate={{ opacity: 1 }}
					transition={{ delay: 0.65 }}
				>
					{rival.gap === 0
						? `Level with ${rival.username}.`
						: rival.ahead
							? `${rival.gap.toLocaleString()} ${rival.gap === 1 ? "point" : "points"} behind ${rival.username}.`
							: `${rival.gap.toLocaleString()} ${rival.gap === 1 ? "point" : "points"} ahead of ${rival.username}.`}
				</m.p>
			) : null}
		</article>
	);
}

// Last week in a series you sat out: what settled, the long shots and how
// many called them, and what's open now. Information, never a telling-off.
export function MissedCard({ missed }: Readonly<{ missed: MissedRecap }>) {
	useEffect(() => {
		haptic("tap");
	}, []);
	const { settled, questions, open_now: open } = missed;

	return (
		<article className={cn(CARD, "justify-start border-primary/30")}>
			<div
				aria-hidden='true'
				className='pointer-events-none absolute inset-0 rounded-[inherit]'
				style={{
					background:
						"radial-gradient(90% 45% at 50% 12%, color-mix(in oklch, var(--primary) 14%, transparent), transparent 70%)",
				}}
			/>
			<p className='relative w-full truncate text-xs font-medium text-muted-foreground'>{missed.series_title}</p>
			<m.div
				className='relative mt-4 flex size-12 items-center justify-center rounded-2xl bg-primary/12 text-primary [@media(max-height:600px)]:hidden'
				initial={{ scale: 0.5, y: 6, opacity: 0 }}
				animate={{ scale: 1, y: 0, opacity: 1 }}
				transition={{ type: "spring", stiffness: 320, damping: 16 }}
			>
				<BinocularsIcon className='size-6' aria-hidden='true' />
			</m.div>
			<m.p
				className='relative mt-3 text-sm font-semibold text-primary'
				initial={{ opacity: 0, y: 6 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.1 }}
			>
				Meanwhile in {missed.room_name}
			</m.p>
			<m.h2
				className='relative mt-1 text-3xl font-black tracking-tight [@media(max-height:600px)]:text-2xl'
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ delay: 0.2 }}
			>
				{settled === 1 ? "1 result in" : `${settled} results in`}
			</m.h2>
			{questions.length > 0 ? (
				<ul className='relative mt-5 flex w-full min-h-0 [@media(max-height:600px)]:mt-4 flex-col divide-y overflow-y-auto rounded-2xl border bg-card/60 text-left'>
					{questions.map((question, i) => (
						<m.li
							key={question.title + i}
							className='flex items-center gap-3 px-3.5 py-2.5 [@media(max-height:600px)]:py-2'
							initial={{ opacity: 0, x: -10 }}
							animate={{ opacity: 1, x: 0 }}
							transition={{ delay: 0.35 + i * 0.12 }}
						>
							<span className='min-w-0 flex-1'>
								<span className='block truncate text-sm font-medium'>{question.title}</span>
								<span className='block truncate text-xs text-muted-foreground'>
									{question.winning_label} ·{" "}
									{question.called === 0
										? "nobody called it"
										: `${question.called} of ${question.pickers} called it`}
								</span>
							</span>
							{question.multiple ? (
								<span className='shrink-0 text-sm font-semibold text-muted-foreground tabular-nums'>×{question.multiple}</span>
							) : null}
						</m.li>
					))}
				</ul>
			) : null}
			<m.p
				className='relative mt-auto pt-4 text-sm text-muted-foreground'
				initial={{ opacity: 0 }}
				animate={{ opacity: 1 }}
				transition={{ delay: 0.8 }}
			>
				{open > 0 ? (
					<>
						<span className='font-semibold text-foreground'>
							{open === 1 ? "1 question" : `${open} questions`} open now.
						</span>{" "}
						Jump in any time.
					</>
				) : (
					"Nothing open right now. New questions show up in the room."
				)}
			</m.p>
		</article>
	);
}

// Last week's awards in a series, dealt in one by one. Yours glow, with a
// burst once they've all landed.
export function AwardsCard({ awards }: Readonly<{ awards: AwardsRecap }>) {
	const mine = awards.awards.some((award) => award.is_me);
	const settle = 0.45 + awards.awards.length * 0.18;
	useEffect(() => {
		const timer = window.setTimeout(() => haptic(mine ? "win" : "tap"), settle * 1000);
		return () => window.clearTimeout(timer);
	}, [mine, settle]);

	return (
		<article className={cn(CARD, "border-primary/40")}>
			<div
				aria-hidden='true'
				className='pointer-events-none absolute inset-0 rounded-[inherit]'
				style={{
					background:
						"radial-gradient(90% 45% at 50% 18%, color-mix(in oklch, var(--primary) 16%, transparent), transparent 70%)",
				}}
			/>
			{mine ? <Burst count={40} spread={170} delay={settle} /> : null}
			<m.div
				className='relative flex w-full items-center gap-2.5 text-left'
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ type: "spring", stiffness: 320, damping: 18 }}
			>
				<span className='flex size-9 items-center justify-center rounded-xl bg-primary/15 text-primary'>
					<AwardIcon className='size-5' aria-hidden='true' />
				</span>
				<span className='flex flex-col items-start leading-tight'>
					<span className='text-xs font-medium text-muted-foreground'>{awards.series_title}</span>
					<h2 className='text-xl font-black tracking-tight'>Last week&rsquo;s awards</h2>
				</span>
			</m.div>
			<ul className='relative mt-4 flex w-full flex-col gap-1.5 text-left'>
				{awards.awards.map((award, index) => {
					const { name, Icon } = WEEK_AWARDS[award.award];
					return (
						<m.li
							key={award.award}
							className={cn(
								"flex items-center gap-3 rounded-xl border bg-card/80 px-3 py-2",
								award.is_me ? "border-2 border-primary" : "border-border",
							)}
							initial={{ opacity: 0, x: -24, rotate: -2 }}
							animate={{ opacity: 1, x: 0, rotate: 0 }}
							transition={{ type: "spring", stiffness: 380, damping: 24, delay: 0.35 + index * 0.18 }}
						>
							<span className='flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary'>
								<Icon className='size-4' aria-hidden='true' />
							</span>
							<span className='flex min-w-0 flex-1 flex-col leading-tight'>
								<span className='text-xs text-muted-foreground'>{name}</span>
								<span className='truncate text-sm font-semibold'>{award.username}</span>
								<span className='truncate text-xs text-muted-foreground'>{weekAwardLine(award)}</span>
							</span>
						</m.li>
					);
				})}
			</ul>
		</article>
	);
}
