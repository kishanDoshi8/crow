import { m, useInView, useReducedMotion } from "framer-motion";
import { ChevronLeftIcon, ChevronRightIcon, CrownIcon, FlameIcon, SwordsIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useHeadToHead, useMyRivals } from "@/features/profile/hooks/profile";
import { findNemesis, recordTone, type RecordTone } from "@/features/profile/lib/rivals";
import type { HeadToHead } from "@/shared/lib/api";
import { haptic } from "@/shared/lib/effects";
import { EASE_OUT } from "@/shared/lib/motion";
import { cn, initialsOf, ordinal } from "@/shared/lib/utils";
import { Avatar, AvatarFallback, Burst, Skeleton, StatStrip } from "@/shared/ui";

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
	// Both players slam in from the edges.
	enter: 0,
	// "VS" crashes down between them and the card jolts.
	slam: 0.5,
	// The first point of the battle.
	battle: 1.05,
};

const FACE_OFF_HEIGHT = "min-h-[20rem]";

const toneMeta: Record<
	RecordTone,
	{ border: string; you: string; them: string; glow: string }
> = {
	ahead: {
		border: "border-win/40",
		you: "text-win",
		them: "text-foreground/60",
		glow: "radial-gradient(70% 60% at 18% 40%, color-mix(in oklch, var(--win) 30%, transparent), transparent 70%)",
	},
	behind: {
		border: "border-loss/40",
		you: "text-foreground/60",
		them: "text-loss",
		glow: "radial-gradient(70% 60% at 82% 40%, color-mix(in oklch, var(--loss) 24%, transparent), transparent 70%)",
	},
	level: {
		border: "border-foreground/20",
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

	return (
		<div>
			<FaceOff data={data} username={username} standing={standing} isNemesis={isNemesis} />
			<p className='mt-2 text-center text-xs text-muted-foreground'>{scopeLine(data.rooms)}</p>
		</div>
	);
}

// The record spans every series, past and present, in every room you
// share: say so, so it isn't read as the series on screen.
function scopeLine(rooms: HeadToHead["rooms"]) {
	if (rooms.length === 1) return `All time in ${rooms[0].name}`;
	return `All time · ${rooms.length} rooms`;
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

type Side = "you" | "them";
// One beat of the battle: the score so far, and who just scored.
type Hit = { you: number; them: number; side: Side; at: number; recent: number | null };

// The battle, as timed beats: the questions only one of you called, spread
// evenly between you (so it stays close), then your real last five, oldest
// first, slower, so the end is the suspense. Long records are run in
// batches so the battle never drags.
function battle(data: HeadToHead): { hits: Hit[]; end: number } {
	const recent = [...(data.recent ?? [])].reverse(); // oldest first
	const recentYou = recent.filter((meeting) => meeting.you).length;
	const restYou = Math.max(0, data.you - recentYou);
	const restThem = Math.max(0, data.them - (recent.length - recentYou));
	const rest: Side[] = [];
	for (let y = 0, t = 0; y + t < restYou + restThem; ) {
		// Whoever is further behind their share scores next.
		const yourTurn = t >= restThem || (y < restYou && (y + 1) / restYou <= (t + 1) / restThem);
		if (yourTurn) y++;
		else t++;
		rest.push(yourTurn ? "you" : "them");
	}

	const hits: Hit[] = [];
	let you = 0;
	let them = 0;
	let at = T.battle;
	const frames = Math.min(rest.length, 14);
	for (let frame = 1; frame <= frames; frame++) {
		const upTo = Math.round((frame * rest.length) / frames);
		let side: Side = "you";
		while (you + them < upTo) {
			side = rest[you + them];
			if (side === "you") you++;
			else them++;
		}
		hits.push({ you, them, side, at, recent: null });
		// Quick, and quicker as it goes.
		at += Math.max(0.07, 0.16 - frame * 0.008);
	}
	recent.forEach((meeting, i) => {
		// Slowing down a little each time: the last one is the longest wait.
		at += i === 0 ? 0.22 : 0.26 + i * 0.05;
		const side: Side = meeting.you ? "you" : "them";
		if (side === "you") you++;
		else them++;
		// Index in newest-first order, for the form dots.
		hits.push({ you, them, side, at, recent: recent.length - 1 - i });
	});
	return { hits, end: at };
}

function FaceOffCard({
	data,
	username,
	standing,
	isNemesis,
	onReplay,
}: Readonly<FaceOffProps & { onReplay: () => void }>) {
	const reduceMotion = useReducedMotion();
	const tone = recordTone(data.you, data.them);
	const meta = toneMeta[tone];
	const recent = data.recent ?? [];
	const stats = rivalryStats(data, standing);
	const onFire = !!data.run && data.run.length >= 3;
	const { hits, end } = useMemo(() => battle(data), [data]);
	const verdictAt = end + 0.55;
	const afterAt = verdictAt + 0.45;

	// Where the battle has got to: -1 before the first hit.
	const [step, setStep] = useState(reduceMotion ? hits.length - 1 : -1);
	const [verdict, setVerdict] = useState(!!reduceMotion);

	useEffect(() => {
		if (reduceMotion) return;
		const timers = hits.map((hit, i) =>
			window.setTimeout(() => {
				setStep(i);
				haptic("tick");
			}, hit.at * 1000),
		);
		timers.push(window.setTimeout(() => haptic("tap"), T.slam * 1000));
		timers.push(
			window.setTimeout(() => {
				setVerdict(true);
				haptic(tone === "ahead" ? "win" : tone === "behind" ? "loss" : "neutral");
			}, verdictAt * 1000),
		);
		return () => timers.forEach((timer) => window.clearTimeout(timer));
	}, [hits, verdictAt, tone, reduceMotion]);

	const hit = step >= 0 ? hits[step] : null;
	const you = verdict ? data.you : (hit?.you ?? 0);
	const them = verdict ? data.them : (hit?.them ?? 0);
	const share = you + them > 0 ? (you / (you + them)) * 100 : 50;
	// Form dots light up as your last five land.
	const litFrom = verdict ? 0 : Math.min(...hits.slice(0, step + 1).map((h) => h.recent ?? recent.length));
	const lead = data.you - data.them;
	const delay = (seconds: number) => (reduceMotion ? 0 : seconds);

	return (
		<m.article
			className={cn(
				FACE_OFF_HEIGHT,
				"relative flex flex-col overflow-hidden rounded-2xl border-2 bg-card p-4 transition-colors duration-500",
				verdict ? meta.border : "border-border",
			)}
			aria-label={`Head to head: ${leadLine(data, username)}`}
			// The whole card jolts when "VS" lands.
			animate={{ x: [0, -8, 7, -5, 3, 0], rotate: [0, -1, 0.8, -0.4, 0, 0] }}
			transition={{ duration: 0.45, delay: T.slam + 0.05 }}
		>
			{/* The leader's side lights up once the result is in. */}
			<m.div
				aria-hidden='true'
				className='pointer-events-none absolute inset-0'
				style={{ background: meta.glow }}
				initial={{ opacity: 0 }}
				animate={{ opacity: verdict ? [0, 1, 0.8] : 0 }}
				transition={{ duration: 0.8 }}
			/>

			{isNemesis && verdict ? (
				<m.span
					className='absolute left-1/2 top-2.5 z-10 flex items-center gap-1 rounded-full bg-loss/15 px-2 py-0.5 text-xs font-semibold text-loss'
					initial={{ x: "-50%", opacity: 0, scale: 2.2, rotate: -20 }}
					animate={{ x: "-50%", opacity: 1, scale: 1, rotate: 0 }}
					transition={{ type: "spring", stiffness: 500, damping: 16, delay: delay(0.5) }}
				>
					<SwordsIcon className='size-3.5' aria-hidden='true' />
					Nemesis
				</m.span>
			) : null}

			<div className={cn("relative grid grid-cols-[1fr_auto_1fr] items-start", isNemesis ? "mt-8" : "mt-5")}>
				<Fighter
					name='You'
					value={you}
					from={-1}
					hitKey={hit?.side === "you" ? step : null}
					valueClass={verdict ? meta.you : "text-foreground"}
					outcome={!verdict ? null : tone === "ahead" ? "won" : tone === "behind" ? "lost" : "level"}
				/>

				{/* "VS": slams down, beats faster through the battle, then flips
				    like a coin to show the margin, pointing at the leader. */}
				<div className='relative flex h-16 w-16 items-center justify-center'>
					<Burst count={28} spread={110} delay={T.slam} colors={CLASH_COLORS} />
					{hit && !verdict ? <Shot key={step} side={hit.side} /> : null}
					<m.div
						initial={{ scale: 3.4, opacity: 0, rotate: -40 }}
						animate={{ scale: 1, opacity: 1, rotate: 0 }}
						transition={{ type: "spring", stiffness: 600, damping: 18, delay: delay(T.slam) }}
					>
						<m.button
							type='button'
							onClick={() => {
								haptic("tap");
								onReplay();
							}}
							aria-label='Replay head to head'
							className='relative z-10 block size-14 rounded-full [transform-style:preserve-3d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
							style={{ transformPerspective: 400 }}
							animate={
								verdict
									? { rotateY: 180, scale: [1, 1.3, 1] }
									: hit
										? { rotateY: 0, scale: [1, 1.12, 1] }
										: { rotateY: 0 }
							}
							transition={verdict ? { duration: 0.5, ease: EASE_OUT } : { duration: 0.18 }}
							whileTap={{ scale: 0.85 }}
						>
							<Coin face='front'>VS</Coin>
							<Coin face='back' tone={tone}>
								{lead === 0 ? (
									"="
								) : (
									<span className='flex items-center'>
										{lead > 0 ? <ChevronLeftIcon className='-ml-1 size-4' strokeWidth={3} /> : null}+
										{Math.abs(lead)}
										{lead < 0 ? <ChevronRightIcon className='-mr-1 size-4' strokeWidth={3} /> : null}
									</span>
								)}
							</Coin>
						</m.button>
					</m.div>
				</div>

				<Fighter
					name={username}
					value={them}
					from={1}
					hitKey={hit?.side === "them" ? step : null}
					valueClass={verdict ? meta.them : "text-foreground"}
					outcome={!verdict ? null : tone === "behind" ? "won" : tone === "ahead" ? "lost" : "level"}
					confetti={false}
				/>
			</div>

			{/* Tug of war: the rope jerks toward whoever just scored. */}
			<div aria-hidden='true' className='relative mt-6 flex h-2.5 gap-0.5'>
				<m.div
					className={cn(
						"relative rounded-full transition-colors duration-500",
						verdict && tone === "behind" ? "bg-muted-foreground/40" : "bg-win",
					)}
					initial={{ width: "50%" }}
					animate={{ width: `${share}%` }}
					transition={{ type: "spring", stiffness: 300, damping: 14 }}
				>
					<span className='absolute -right-2 top-1/2 size-4 -translate-y-1/2 rounded-full border-2 border-background bg-foreground' />
				</m.div>
				<div
					className={cn(
						"flex-1 rounded-full transition-colors duration-500",
						verdict && tone !== "behind" ? "bg-muted-foreground/40" : "bg-loss",
					)}
				/>
			</div>

			{recent.length > 0 ? (
				<div className='relative mt-4 flex items-center gap-3'>
					<ol
						className='flex shrink-0 gap-1.5'
						aria-label={`Last ${recent.length}, newest first: ${recent
							.map((meeting) => (meeting.you ? "you" : username))
							.join(", ")}`}
					>
						{recent.map((meeting, i) => {
							const lit = i >= litFrom;
							return (
								<m.li
									key={`${meeting.resolved_at}-${i}`}
									title={meeting.title}
									className={cn(
										"size-3 rounded-full transition-colors duration-200",
										!lit ? "bg-muted" : meeting.you ? "bg-win" : "bg-loss",
										i === 0 && "ring-2 ring-offset-1 ring-offset-card ring-foreground/25",
									)}
									animate={lit ? { scale: [1, 1.7, 1] } : { scale: 1 }}
									transition={{ duration: 0.3 }}
								/>
							);
						})}
					</ol>
					{data.run && verdict ? (
						<m.p
							className='flex min-w-0 items-center gap-1 text-xs text-muted-foreground'
							initial={{ opacity: 0, x: 8 }}
							animate={{ opacity: 1, x: 0 }}
							transition={{ delay: delay(0.3) }}
						>
							{onFire ? (
								<m.span
									aria-hidden='true'
									className='shrink-0 text-hot'
									animate={{ scale: [1, 1.35, 0.95, 1.2, 1], rotate: [0, -10, 8, -5, 0] }}
									transition={{ duration: 0.9, delay: delay(0.5), repeat: 3, repeatDelay: 1.2 }}
								>
									<FlameIcon className='size-4' />
								</m.span>
							) : null}
							<span>{runLine(data.run, username)}</span>
						</m.p>
					) : null}
				</div>
			) : null}

			<m.div
				className='relative mt-4'
				initial={{ opacity: 0, y: 6 }}
				animate={verdict ? { opacity: 1, y: 0 } : { opacity: 0, y: 6 }}
				transition={{ delay: delay(afterAt - verdictAt) }}
			>
				<StatStrip className='bg-card/60' stats={stats} />
			</m.div>
		</m.article>
	);
}

// One face of the "VS" coin.
function Coin({ face, tone, children }: Readonly<{ face: "front" | "back"; tone?: RecordTone; children: ReactNode }>) {
	return (
		<span
			className={cn(
				"absolute inset-0 flex items-center justify-center rounded-full border-2 text-lg font-black italic tracking-tight shadow-lg [backface-visibility:hidden]",
				face === "front" && "border-foreground/80 bg-background",
				face === "back" && "[transform:rotateY(180deg)] not-italic tabular-nums",
				tone === "ahead" && "border-win bg-win text-background",
				tone === "behind" && "border-loss bg-loss text-background",
				tone === "level" && "border-foreground/80 bg-muted text-foreground",
			)}
		>
			{children}
		</span>
	);
}

// A hit flying from "VS" into one side's score.
function Shot({ side }: Readonly<{ side: Side }>) {
	const dir = side === "you" ? -1 : 1;
	return (
		<m.span
			aria-hidden='true'
			className={cn("absolute z-20 size-3 rounded-full", side === "you" ? "bg-win" : "bg-loss")}
			style={{ boxShadow: `0 0 12px 3px ${side === "you" ? "var(--win)" : "var(--loss)"}` }}
			initial={{ x: 0, y: 0, scale: 0.6, opacity: 1 }}
			animate={{ x: dir * 92, y: [0, -26, 46], scale: [0.6, 1.1, 0.5], opacity: [1, 1, 0] }}
			transition={{ duration: 0.26, ease: "easeIn" }}
		/>
	);
}

// One side: the avatar slams in from its edge and recoils on every point,
// the score pops as it goes up; at the end the winner is crowned (and,
// when it's you, confetti) and the other side dims.
function Fighter({
	name,
	value,
	from,
	hitKey,
	valueClass,
	outcome,
	confetti = from === -1,
}: Readonly<{
	name: string;
	value: number;
	from: -1 | 1;
	// Changes on each point this side scores.
	hitKey: number | null;
	valueClass: string;
	outcome: "won" | "lost" | "level" | null;
	confetti?: boolean;
}>) {
	const won = outcome === "won";
	return (
		<m.div
			className='relative flex min-w-0 flex-col items-center text-center'
			animate={{ opacity: outcome === "lost" ? 0.55 : 1, scale: outcome === "lost" ? 0.92 : 1 }}
			transition={{ duration: 0.4 }}
		>
			<m.div
				className='relative'
				initial={{ x: from * 150, rotate: from * 40, scale: 1.4, opacity: 0 }}
				animate={{ x: [from * 150, from * -12, 0], rotate: [from * 40, from * -8, 0], scale: [1.4, 0.9, 1], opacity: 1 }}
				transition={{ duration: 0.5, delay: T.enter, times: [0, 0.7, 1], ease: EASE_OUT }}
			>
				{won && confetti ? <Burst count={56} spread={190} delay={0.15} colors={WIN_COLORS} /> : null}
				{won ? (
					<m.span
						aria-hidden='true'
						className='absolute -top-6 left-1/2 z-10 text-rank-1'
						initial={{ x: "-50%", y: -70, rotate: -35, opacity: 0 }}
						animate={{ x: "-50%", y: 0, rotate: -10, opacity: 1 }}
						transition={{ type: "spring", stiffness: 420, damping: 11 }}
					>
						<CrownIcon className='size-7 fill-current' strokeWidth={1.5} />
					</m.span>
				) : null}
				<m.div
					key={hitKey ?? "still"}
					// A recoil on every point, a big bounce for the winner.
					animate={
						won
							? { scale: [1, 1.25, 0.95, 1.08, 1] }
							: hitKey !== null
								? { scale: [1, 1.14, 1], rotate: [0, from * -6, 0] }
								: undefined
					}
					transition={{ duration: won ? 0.6 : 0.22 }}
				>
					<Avatar className={cn("size-16 border-2 transition-colors", won ? "border-rank-1" : "border-border")}>
						<AvatarFallback className='bg-muted/70 text-lg font-semibold text-foreground/85'>
							{from === -1 ? "You" : initialsOf(name)}
						</AvatarFallback>
					</Avatar>
				</m.div>
			</m.div>
			<p className='mt-2 max-w-full truncate text-xs font-medium text-muted-foreground'>{name}</p>
			<m.p
				key={value}
				className={cn("text-5xl font-black leading-none tabular-nums transition-colors duration-300", valueClass)}
				initial={{ scale: value === 0 ? 1 : 1.5, y: value === 0 ? 0 : -4 }}
				animate={{ scale: 1, y: 0 }}
				transition={{ type: "spring", stiffness: 700, damping: 18 }}
			>
				{value}
			</m.p>
		</m.div>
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

// The facts under the battle, two so each reads in full on a small phone:
// where you both stand in the series when you're both ranked, otherwise
// how many questions you've both picked and both called.
function rivalryStats(data: HeadToHead, standing: RivalryStanding | null | undefined) {
	if (standing && standing.yourRank !== null && standing.theirRank !== null) {
		const gap = Math.abs(standing.gap);
		return [
			{ label: "Places", value: `${ordinal(standing.yourRank)} v ${ordinal(standing.theirRank)}` },
			{ label: "Gap", value: gap === 0 ? "Level" : `${gap.toLocaleString()} pts` },
		];
	}
	return [
		{ label: "Questions", value: data.questions.toLocaleString() },
		{ label: "Both called", value: data.both_called.toLocaleString() },
	];
}
