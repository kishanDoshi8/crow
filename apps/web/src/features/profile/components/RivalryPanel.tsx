import { animate, m, useInView, useReducedMotion } from "framer-motion";
import { CrownIcon, FlameIcon, SwordsIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useHeadToHead, useMyRivals } from "@/features/profile/hooks/profile";
import { findNemesis, recordTone, type RecordTone } from "@/features/profile/lib/rivals";
import type { HeadToHead } from "@/shared/lib/api";
import { haptic } from "@/shared/lib/effects";
import { EASE_OUT } from "@/shared/lib/motion";
import { cn, initialsOf, ordinal } from "@/shared/lib/utils";
import { Avatar, AvatarFallback, Burst, Skeleton } from "@/shared/ui";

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

// The face-off's beats, in seconds from when it starts.
const T = {
	// Both players fly in from the edges.
	enter: 0,
	// "VS" slams down between them and the card jolts.
	slam: 0.5,
	// The scores count up.
	count: 0.85,
	countFor: 1,
	// The leader is crowned and the lead stamp lands.
	verdict: 2,
	// The rope, the dots and the rest.
	after: 2.35,
};

const FACE_OFF_HEIGHT = "min-h-[22rem]";

const toneMeta: Record<
	RecordTone,
	{ border: string; stamp: string; you: string; them: string; glow: string }
> = {
	ahead: {
		border: "border-win/40",
		stamp: "border-win bg-win/15 text-win",
		you: "text-win",
		them: "text-foreground/60",
		glow: "radial-gradient(70% 60% at 18% 40%, color-mix(in oklch, var(--win) 30%, transparent), transparent 70%)",
	},
	behind: {
		border: "border-loss/40",
		stamp: "border-loss bg-loss/10 text-loss",
		you: "text-foreground/60",
		them: "text-loss",
		glow: "radial-gradient(70% 60% at 82% 40%, color-mix(in oklch, var(--loss) 24%, transparent), transparent 70%)",
	},
	level: {
		border: "border-foreground/20",
		stamp: "border-border bg-muted text-foreground",
		you: "text-foreground",
		them: "text-foreground",
		glow: "radial-gradient(60% 55% at 50% 35%, color-mix(in oklch, var(--foreground) 9%, transparent), transparent 70%)",
	},
};

const WIN_COLORS = ["var(--win)", "var(--accent)", "var(--rank-1)", "var(--primary)"];
const CLASH_COLORS = ["var(--win)", "var(--loss)", "var(--accent)"];

// You against another player: the questions only one of you called, who's
// ahead, the last five of them and the run you're on.
export function RivalryPanel({ playerId, username, standing, enabled = true }: Readonly<Props>) {
	const { data, isPending, error } = useHeadToHead(playerId, enabled);
	const { data: rivals = [] } = useMyRivals(enabled);
	const isNemesis = findNemesis(rivals)?.player_id === playerId;

	if (isPending) return <Skeleton aria-hidden='true' className={cn(FACE_OFF_HEIGHT, "rounded-2xl")} />;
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

	return <FaceOff data={data} username={username} standing={standing} isNemesis={isNemesis} />;
}

type FaceOffProps = {
	data: HeadToHead;
	username: string;
	standing?: RivalryStanding | null;
	isNemesis: boolean;
};

// Plays once it's well in view (not while a sheet is still sliding up), and
// again on a tap of "VS".
function FaceOff(props: Readonly<FaceOffProps>) {
	const ref = useRef<HTMLDivElement>(null);
	const inView = useInView(ref, { once: true, amount: 0.6 });
	const [started, setStarted] = useState(false);
	const [round, setRound] = useState(0);

	// A beat after it comes into view, so the sheet has stopped moving.
	useEffect(() => {
		if (!inView || started) return;
		const timer = window.setTimeout(() => setStarted(true), 250);
		return () => window.clearTimeout(timer);
	}, [inView, started]);

	return (
		<div ref={ref} className={FACE_OFF_HEIGHT}>
			{started ? (
				<FaceOffCard key={round} {...props} onReplay={() => setRound((n) => n + 1)} />
			) : (
				<div aria-hidden='true' className={cn(FACE_OFF_HEIGHT, "rounded-2xl border-2 bg-card")} />
			)}
		</div>
	);
}

function FaceOffCard({
	data,
	username,
	standing,
	isNemesis,
	onReplay,
}: Readonly<FaceOffProps & { onReplay: () => void }>) {
	const tone = recordTone(data.you, data.them);
	const meta = toneMeta[tone];
	const decided = data.you + data.them;
	// Even split until one of you has called something the other missed.
	const yourShare = decided > 0 ? (data.you / decided) * 100 : 50;
	const recent = data.recent ?? [];
	const standingText = standingLine(standing);
	const onFire = !!data.run && data.run.length >= 3;

	// The slam and the verdict are felt as well as seen.
	useEffect(() => {
		const verdict = tone === "ahead" ? "win" : tone === "behind" ? "loss" : "neutral";
		const timers = [
			window.setTimeout(() => haptic("tap"), T.slam * 1000),
			window.setTimeout(() => haptic(verdict), T.verdict * 1000),
		];
		return () => timers.forEach((timer) => window.clearTimeout(timer));
	}, [tone]);

	return (
		<m.article
			className={cn(
				FACE_OFF_HEIGHT,
				"relative flex flex-col overflow-hidden rounded-2xl border-2 bg-card p-4",
				meta.border,
			)}
			// The whole card jolts when "VS" lands.
			animate={{ x: [0, -7, 6, -4, 2, 0], rotate: [0, -0.8, 0.6, -0.3, 0, 0] }}
			transition={{ duration: 0.45, delay: T.slam + 0.05 }}
		>
			{/* The leader's side lights up once the verdict is in. */}
			<m.div
				aria-hidden='true'
				className='pointer-events-none absolute inset-0'
				style={{ background: meta.glow }}
				initial={{ opacity: 0 }}
				animate={{ opacity: [0, 1, 0.75] }}
				transition={{ duration: 0.9, delay: T.verdict }}
			/>

			{isNemesis ? (
				<m.span
					className='absolute left-1/2 top-2.5 z-10 flex items-center gap-1 rounded-full bg-loss/15 px-2 py-0.5 text-xs font-semibold text-loss'
					initial={{ x: "-50%", opacity: 0, scale: 2.2, rotate: -20 }}
					animate={{ x: "-50%", opacity: 1, scale: 1, rotate: 0 }}
					transition={{ type: "spring", stiffness: 500, damping: 16, delay: T.after + 0.4 }}
				>
					<SwordsIcon className='size-3.5' aria-hidden='true' />
					Nemesis
				</m.span>
			) : null}

			{/* The two players, and "VS" between them. */}
			<div className={cn("relative grid grid-cols-[1fr_auto_1fr] items-start", isNemesis ? "mt-8" : "mt-5")}>
				<Fighter
					name='You'
					value={data.you}
					from={-1}
					valueClass={meta.you}
					crowned={tone === "ahead"}
					confetti={tone === "ahead"}
				/>

				<div className='relative flex h-16 w-14 items-center justify-center'>
					<Burst count={28} spread={110} delay={T.slam} colors={CLASH_COLORS} />
					<m.button
						type='button'
						onClick={() => {
							haptic("tap");
							onReplay();
						}}
						aria-label='Replay head to head'
						className='relative z-10 flex size-12 items-center justify-center rounded-full border-2 border-foreground/80 bg-background text-base font-black italic tracking-tight shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
						initial={{ scale: 3.2, opacity: 0, rotate: -40 }}
						animate={{ scale: 1, opacity: 1, rotate: -8 }}
						transition={{ type: "spring", stiffness: 600, damping: 20, delay: T.slam }}
						whileTap={{ scale: 0.85 }}
					>
						VS
					</m.button>
				</div>

				<Fighter
					name={username}
					value={data.them}
					from={1}
					valueClass={meta.them}
					crowned={tone === "behind"}
					confetti={false}
				/>
			</div>

			{/* The verdict, stamped like a result. */}
			<div className='relative mt-4 flex justify-center'>
				<m.p
					className={cn(
						"flex max-w-full items-center gap-[0.4em] whitespace-nowrap rounded-full border-2 px-4 py-1.5 text-base font-extrabold tracking-wide",
						meta.stamp,
					)}
					initial={{ scale: 2.6, opacity: 0, rotate: -14 }}
					animate={{ scale: 1, opacity: 1, rotate: -3 }}
					transition={{ type: "spring", stiffness: 520, damping: 22, delay: T.verdict }}
				>
					<LeadStamp record={data} username={username} />
				</m.p>
			</div>

			{/* Tug of war: the rope pulls from the middle to the split, past it and back. */}
			<div aria-hidden='true' className='relative mt-5 flex h-2.5 gap-0.5'>
				<m.div
					className={cn("relative rounded-full", tone === "behind" ? "bg-muted-foreground/40" : "bg-win")}
					initial={{ width: "50%" }}
					animate={{ width: `${yourShare}%` }}
					transition={{ type: "spring", stiffness: 120, damping: 7, delay: T.after }}
				>
					<span className='absolute -right-2 top-1/2 size-4 -translate-y-1/2 rounded-full border-2 border-background bg-foreground' />
				</m.div>
				<div className={cn("flex-1 rounded-full", tone === "behind" ? "bg-loss" : "bg-muted-foreground/40")} />
			</div>

			{recent.length > 0 ? (
				<div className='relative mt-4 flex items-center gap-3'>
					<ol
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
									"size-3 rounded-full",
									meeting.you ? "bg-win" : "bg-loss",
									i === 0 && "ring-2 ring-offset-1 ring-offset-card ring-foreground/25",
								)}
								initial={{ opacity: 0, scale: 0, y: -24 }}
								animate={{ opacity: 1, scale: 1, y: 0 }}
								// Dropped in oldest first, so the newest lands last.
								transition={{
									type: "spring",
									stiffness: 600,
									damping: 12,
									delay: T.after + 0.3 + (recent.length - 1 - i) * 0.09,
								}}
							/>
						))}
					</ol>
					{data.run ? (
						<m.p
							className='flex min-w-0 items-center gap-1 text-xs text-muted-foreground'
							initial={{ opacity: 0, x: 8 }}
							animate={{ opacity: 1, x: 0 }}
							transition={{ delay: T.after + 0.8 }}
						>
							{onFire ? (
								<m.span
									aria-hidden='true'
									className='shrink-0 text-hot'
									animate={{ scale: [1, 1.35, 0.95, 1.2, 1], rotate: [0, -10, 8, -5, 0] }}
									transition={{ duration: 0.9, delay: T.after + 1, repeat: 3, repeatDelay: 1.2 }}
								>
									<FlameIcon className='size-4' />
								</m.span>
							) : null}
							<span>{runLine(data.run, username)}</span>
						</m.p>
					) : null}
				</div>
			) : null}

			<m.p
				className='relative mt-auto pt-3 text-xs text-muted-foreground'
				initial={{ opacity: 0 }}
				animate={{ opacity: 1 }}
				transition={{ delay: T.after + 0.9 }}
			>
				{standingText ? `${standingText} · ` : ""}
				{data.questions} {data.questions === 1 ? "question" : "questions"} together
			</m.p>
		</m.article>
	);
}

// One side: the avatar flies in from its edge, the score counts up under
// it, and the leader gets a crown (and, when it's you, confetti).
function Fighter({
	name,
	value,
	from,
	valueClass,
	crowned,
	confetti,
}: Readonly<{
	name: string;
	value: number;
	from: -1 | 1;
	valueClass: string;
	crowned: boolean;
	confetti: boolean;
}>) {
	return (
		<div className='relative flex min-w-0 flex-col items-center text-center'>
			<m.div
				className='relative'
				initial={{ x: from * 140, rotate: from * 35, opacity: 0 }}
				animate={{ x: [from * 140, from * -10, 0], rotate: [from * 35, from * -6, 0], opacity: 1 }}
				transition={{ duration: 0.5, delay: T.enter, times: [0, 0.75, 1], ease: EASE_OUT }}
			>
				{confetti ? <Burst count={44} spread={170} delay={T.verdict} colors={WIN_COLORS} /> : null}
				{crowned ? (
					<m.span
						aria-hidden='true'
						className='absolute -top-6 left-1/2 z-10 text-rank-1'
						initial={{ x: "-50%", y: -60, rotate: -30, opacity: 0 }}
						animate={{ x: "-50%", y: 0, rotate: -10, opacity: 1 }}
						transition={{ type: "spring", stiffness: 420, damping: 12, delay: T.verdict }}
					>
						<CrownIcon className='size-7 fill-current' strokeWidth={1.5} />
					</m.span>
				) : null}
				<m.div
					// The leader's avatar bounces as the crown lands.
					animate={crowned ? { scale: [1, 1.15, 0.95, 1] } : undefined}
					transition={{ duration: 0.5, delay: T.verdict + 0.1 }}
				>
					<Avatar className={cn("size-16 border-2", crowned ? "border-rank-1" : "border-border")}>
						<AvatarFallback className='bg-muted/70 text-lg font-semibold text-foreground/85'>
							{from === -1 ? "You" : initialsOf(name)}
						</AvatarFallback>
					</Avatar>
				</m.div>
			</m.div>
			<p className='mt-2 max-w-full truncate text-xs font-medium text-muted-foreground'>{name}</p>
			<p className={cn("text-5xl font-black leading-none tabular-nums", valueClass)}>
				<CountUp value={value} />
			</p>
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
			delay: T.count,
			duration: T.countFor,
			ease: "easeOut",
			onUpdate: (latest) => setShown(Math.round(latest)),
		});
		return () => controls.stop();
	}, [value, reduceMotion]);
	return <>{shown}</>;
}

// The lead line, with a long name cut short rather than the whole line.
function LeadStamp({ record, username }: Readonly<{ record: { you: number; them: number }; username: string }>) {
	const gap = record.you - record.them;
	if (gap >= 0) return <>{leadLine(record, username)}</>;
	return (
		<>
			<span className='min-w-0 max-w-[9rem] truncate'>{username}</span>
			<span>leads by {-gap}</span>
		</>
	);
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
