import { animate, m, useReducedMotion } from "framer-motion";
import { FlameIcon, SwordsIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useHeadToHead, useMyRivals } from "@/features/profile/hooks/profile";
import { findNemesis, recordTone, type RecordTone } from "@/features/profile/lib/rivals";
import type { HeadToHead } from "@/shared/lib/api";
import { haptic } from "@/shared/lib/effects";
import { EASE_OUT } from "@/shared/lib/motion";
import { cn, ordinal } from "@/shared/lib/utils";
import { Skeleton } from "@/shared/ui";

// Where you both stand in the series running now, when you're both in it.
export type RivalryStanding = {
	yourRank: number | null;
	theirRank: number | null;
	// Their net points minus yours.
	gap: number;
};

type Props = {
	playerId: string;
	username: string;
	standing?: RivalryStanding | null;
	enabled?: boolean;
};

const toneMeta: Record<RecordTone, { card: string; you: string; them: string }> = {
	ahead: { card: "border-win/30 bg-win/5", you: "text-win", them: "text-foreground/70" },
	behind: { card: "border-loss/30 bg-loss/5", you: "text-foreground/70", them: "text-loss" },
	level: { card: "border-border bg-card", you: "text-foreground", them: "text-foreground" },
};

// You against another player: the questions only one of you called, who's
// ahead, the last five of them and the run you're on.
export function RivalryPanel({ playerId, username, standing, enabled = true }: Readonly<Props>) {
	const { data, isPending, error } = useHeadToHead(playerId, enabled);
	const { data: rivals = [] } = useMyRivals(enabled);
	const isNemesis = findNemesis(rivals)?.player_id === playerId;

	if (isPending) return <Skeleton aria-hidden='true' className='h-36 rounded-xl' />;
	if (error) {
		return <p className='text-sm text-muted-foreground'>Couldn't load head to head. Try again.</p>;
	}
	if (data.questions === 0) {
		return (
			<p className='rounded-xl border border-dashed border-border/80 px-4 py-5 text-center text-sm text-muted-foreground'>
				No questions you've both picked yet. Once you have, this is where you'll see who's ahead.
			</p>
		);
	}

	return <Rivalry data={data} username={username} standing={standing} isNemesis={isNemesis} />;
}

// Spark directions for the clash, in degrees.
const SPARKS = [-150, -110, -70, -30, 30, 70, 110, 150, 180, 0];
const sparkTone = ["bg-win", "bg-loss", "bg-accent"] as const;
// When the two scores meet in the middle.
const CLASH_AT = 0.32;

function Rivalry({
	data,
	username,
	standing,
	isNemesis,
}: Readonly<{
	data: HeadToHead;
	username: string;
	standing?: RivalryStanding | null;
	isNemesis: boolean;
}>) {
	// Bumped to play the face-off again.
	const [round, setRound] = useState(0);
	const tone = recordTone(data.you, data.them);
	const meta = toneMeta[tone];
	const decided = data.you + data.them;
	// Even split until one of you has called something the other missed.
	const yourShare = decided > 0 ? (data.you / decided) * 100 : 50;
	const recent = data.recent ?? [];
	const standingText = standingLine(standing);
	const onFire = !!data.run && data.run.length >= 3;

	return (
		<div className={cn("flex flex-col gap-3 rounded-xl border p-4", meta.card)}>
			<div className='flex items-center justify-between gap-2'>
				<p className='text-sm font-semibold'>{leadLine(data, username)}</p>
				{isNemesis ? (
					<m.span
						key={`nemesis-${round}`}
						className='flex shrink-0 items-center gap-1 rounded-full bg-loss/15 px-2 py-0.5 text-xs font-semibold text-loss'
						initial={{ opacity: 0, scale: 0.6, rotate: -8 }}
						animate={{ opacity: 1, scale: 1, rotate: [0, -10, 9, -6, 3, 0] }}
						transition={{
							opacity: { delay: 0.5 },
							scale: { type: "spring", stiffness: 420, damping: 18, delay: 0.5 },
							rotate: { duration: 0.6, delay: 0.75 },
						}}
					>
						<SwordsIcon className='size-3.5' aria-hidden='true' />
						Nemesis
					</m.span>
				) : null}
			</div>

			{/* The face-off: both scores rush in and meet at "vs". */}
			<div
				key={`clash-${round}`}
				className='grid grid-cols-[1fr_auto_1fr] items-end gap-3'
			>
				<Score label='You' value={data.you} className={meta.you} from={-1} lead={tone === "ahead"} />
				<div className='relative mb-0.5 flex items-center justify-center'>
					{SPARKS.map((angle, i) => (
						<m.span
							key={angle}
							aria-hidden='true'
							className={cn("absolute size-1 rounded-full", sparkTone[i % sparkTone.length])}
							initial={{ opacity: 0, x: 0, y: 0, scale: 1 }}
							animate={{
								opacity: [0, 1, 0],
								x: Math.cos((angle * Math.PI) / 180) * (18 + (i % 3) * 6),
								y: Math.sin((angle * Math.PI) / 180) * (14 + (i % 2) * 6),
								scale: [1, 1, 0.4],
							}}
							transition={{ duration: 0.55, ease: EASE_OUT, delay: CLASH_AT }}
						/>
					))}
					<m.button
						type='button'
						onClick={() => {
							haptic("tap");
							setRound((n) => n + 1);
						}}
						aria-label='Replay head to head'
						className='relative z-10 flex size-8 items-center justify-center rounded-full border bg-background text-[11px] font-bold uppercase tracking-wide text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
						initial={{ scale: 0, rotate: -30 }}
						animate={{ scale: [0, 1.35, 1], rotate: [-30, 12, 0] }}
						transition={{ duration: 0.45, delay: CLASH_AT, ease: EASE_OUT }}
						whileTap={{ scale: 0.85 }}
						onAnimationStart={() => window.setTimeout(() => haptic("tick"), CLASH_AT * 1000)}
					>
						vs
					</m.button>
				</div>
				<Score label={username} value={data.them} className={meta.them} from={1} lead={tone === "behind"} />
			</div>

			{/* Tug of war: the rope pulls from the middle to the split, past it and back. */}
			<div key={`rope-${round}`} aria-hidden='true' className='relative flex h-2 gap-0.5'>
				<m.div
					className={cn("relative rounded-full", tone === "behind" ? "bg-muted-foreground/40" : "bg-win")}
					initial={{ width: "50%" }}
					animate={{ width: `${yourShare}%` }}
					transition={{ type: "spring", stiffness: 140, damping: 9, delay: CLASH_AT + 0.15 }}
				>
					<m.span
						className='absolute -right-1.5 top-1/2 size-3 -translate-y-1/2 rounded-full border-2 border-background bg-foreground'
						initial={{ scale: 0 }}
						animate={{ scale: [0, 1.4, 1] }}
						transition={{ duration: 0.35, delay: CLASH_AT + 0.1 }}
					/>
				</m.div>
				<div className={cn("flex-1 rounded-full", tone === "behind" ? "bg-loss" : "bg-muted-foreground/40")} />
			</div>

			{recent.length > 0 ? (
				<div className='flex items-center gap-3'>
					<ol
						key={`dots-${round}`}
						className='flex shrink-0 gap-1.5'
						aria-label={`Last ${recent.length}, newest first: ${recent
							.map((meeting) => (meeting.you ? "you" : username))
							.join(", ")}`}
					>
						{recent.map((meeting, i) => (
							<m.li
								key={`${meeting.resolved_at}-${i}`}
								title={meeting.title}
								className={cn(
									"size-2.5 rounded-full",
									meeting.you ? "bg-win" : "bg-loss",
									i === 0 && "ring-2 ring-offset-1 ring-offset-card ring-foreground/25",
								)}
								initial={{ opacity: 0, scale: 0, y: -10 }}
								animate={{ opacity: 1, scale: 1, y: 0 }}
								// Dropped in oldest first, so the newest lands last.
								transition={{
									type: "spring",
									stiffness: 600,
									damping: 14,
									delay: 0.75 + (recent.length - 1 - i) * 0.08,
								}}
							/>
						))}
					</ol>
					{data.run ? (
						<p className='flex min-w-0 items-center gap-1 text-xs text-muted-foreground'>
							{onFire ? (
								<m.span
									aria-hidden='true'
									className='shrink-0 text-hot'
									animate={{ scale: [1, 1.25, 0.95, 1.15, 1], rotate: [0, -8, 6, -4, 0] }}
									transition={{ duration: 0.9, delay: 1.2, repeat: 2, repeatDelay: 1.6 }}
								>
									<FlameIcon className='size-3.5' />
								</m.span>
							) : null}
							<span>{runLine(data.run, username)}</span>
						</p>
					) : null}
				</div>
			) : null}

			<p className='text-xs text-muted-foreground'>
				{standingText ? `${standingText} · ` : ""}
				{data.questions} {data.questions === 1 ? "question" : "questions"} together
			</p>
		</div>
	);
}

// One side's score: rushes in from its edge, counts up, and the leader's
// number gives a little hop once the two meet.
function Score({
	label,
	value,
	className,
	from,
	lead,
}: Readonly<{ label: string; value: number; className: string; from: -1 | 1; lead: boolean }>) {
	return (
		<div className={cn("min-w-0", from === 1 && "text-right")}>
			<p className='truncate text-xs text-muted-foreground'>{label}</p>
			<m.p
				className={cn("text-3xl font-bold leading-none tabular-nums", className)}
				initial={{ opacity: 0, x: from * 56, rotate: from * 10 }}
				animate={{
					opacity: 1,
					x: [from * 56, from * -6, 0],
					rotate: [from * 10, 0, 0],
					y: lead ? [0, 0, -7, 0] : 0,
				}}
				transition={{
					opacity: { duration: 0.15 },
					x: { duration: CLASH_AT + 0.25, times: [0, 0.6, 1], ease: EASE_OUT },
					rotate: { duration: CLASH_AT, ease: EASE_OUT },
					y: { duration: 0.5, delay: CLASH_AT + 0.2, times: [0, 0.2, 0.55, 1] },
				}}
			>
				<CountUp value={value} />
			</m.p>
		</div>
	);
}

// Counts from 0 to the score; straight to it with reduced motion.
function CountUp({ value }: Readonly<{ value: number }>) {
	const reduceMotion = useReducedMotion();
	const [shown, setShown] = useState(reduceMotion ? value : 0);
	useEffect(() => {
		if (reduceMotion) {
			setShown(value);
			return;
		}
		const controls = animate(0, value, {
			duration: Math.min(0.9, 0.25 + value * 0.04),
			ease: EASE_OUT,
			onUpdate: (latest) => setShown(Math.round(latest)),
		});
		return () => controls.stop();
	}, [value, reduceMotion]);
	return <>{shown}</>;
}

// "You lead by 3", "Level at 5", "Maya leads by 2".
export function leadLine(record: { you: number; them: number }, username: string) {
	const gap = record.you - record.them;
	if (gap > 0) return `You lead by ${gap}`;
	if (gap < 0) return `${username} leads by ${-gap}`;
	return `Level at ${record.you}`;
}

// "You've taken the last 3", "Maya's taken the last 2", "You took the last one".
function runLine(run: NonNullable<HeadToHead["run"]>, username: string) {
	if (run.length === 1) return run.you ? "You took the last one" : `${username} took the last one`;
	return run.you ? `You've taken the last ${run.length}` : `${username}'s taken the last ${run.length}`;
}

// "2nd vs 4th · 35 pts apart".
function standingLine(standing: RivalryStanding | null | undefined) {
	if (!standing || standing.yourRank === null || standing.theirRank === null) return null;
	const places = `${ordinal(standing.yourRank)} vs ${ordinal(standing.theirRank)}`;
	const gap = Math.abs(standing.gap);
	return gap === 0 ? `${places} · level on points` : `${places} · ${gap.toLocaleString()} pts apart`;
}
