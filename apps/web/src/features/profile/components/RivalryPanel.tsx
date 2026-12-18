import { m } from "framer-motion";
import { SwordsIcon } from "lucide-react";
import { useHeadToHead, useMyRivals } from "@/features/profile/hooks/profile";
import { findNemesis, recordTone, type RecordTone } from "@/features/profile/lib/rivals";
import type { HeadToHead } from "@/shared/lib/api";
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
	const tone = recordTone(data.you, data.them);
	const meta = toneMeta[tone];
	const decided = data.you + data.them;
	// Even split until one of you has called something the other missed.
	const yourShare = decided > 0 ? (data.you / decided) * 100 : 50;
	const recent = data.recent ?? [];
	const standingText = standingLine(standing);

	return (
		<div className={cn("flex flex-col gap-3 rounded-xl border p-4", meta.card)}>
			<div className='flex items-center justify-between gap-2'>
				<p className='text-sm font-semibold'>{leadLine(data, username)}</p>
				{isNemesis ? (
					<m.span
						className='flex shrink-0 items-center gap-1 rounded-full bg-loss/15 px-2 py-0.5 text-xs font-semibold text-loss'
						initial={{ opacity: 0, scale: 0.6, rotate: -8 }}
						animate={{ opacity: 1, scale: 1, rotate: 0 }}
						transition={{ type: "spring", stiffness: 420, damping: 18, delay: 0.35 }}
					>
						<SwordsIcon className='size-3.5' aria-hidden='true' />
						Your nemesis
					</m.span>
				) : null}
			</div>

			<div
				className='flex items-end justify-between gap-3'
				role='img'
				aria-label={`You ${data.you}, ${username} ${data.them}`}
			>
				<Score label='You' value={data.you} className={meta.you} />
				<Score label={username} value={data.them} className={meta.them} align='right' delay={0.08} />
			</div>

			<div aria-hidden='true' className='flex h-2 gap-0.5 overflow-hidden rounded-full'>
				<m.div
					className={cn("rounded-full", tone === "behind" ? "bg-muted-foreground/40" : "bg-win")}
					initial={{ width: "50%" }}
					animate={{ width: `${yourShare}%` }}
					transition={{ duration: 0.7, ease: EASE_OUT, delay: 0.15 }}
				/>
				<div className={cn("flex-1 rounded-full", tone === "behind" ? "bg-loss" : "bg-muted-foreground/40")} />
			</div>

			{recent.length > 0 ? (
				<div className='flex items-center gap-3'>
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
									"size-2.5 rounded-full",
									meeting.you ? "bg-win" : "bg-loss",
									i === 0 && "ring-2 ring-offset-1 ring-offset-card ring-foreground/25",
								)}
								initial={{ opacity: 0, scale: 0 }}
								animate={{ opacity: 1, scale: 1 }}
								transition={{ type: "spring", stiffness: 500, damping: 22, delay: 0.3 + i * 0.06 }}
							/>
						))}
					</ol>
					{data.run ? (
						<p className='min-w-0 text-xs text-muted-foreground'>{runLine(data.run, username)}</p>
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

function Score({
	label,
	value,
	className,
	align = "left",
	delay = 0,
}: Readonly<{ label: string; value: number; className: string; align?: "left" | "right"; delay?: number }>) {
	return (
		<div className={cn("min-w-0", align === "right" && "text-right")}>
			<p className='truncate text-xs text-muted-foreground'>{label}</p>
			<m.p
				className={cn("text-3xl font-bold leading-none tabular-nums", className)}
				initial={{ opacity: 0, y: 8, scale: 0.85 }}
				animate={{ opacity: 1, y: 0, scale: 1 }}
				transition={{ type: "spring", stiffness: 380, damping: 20, delay }}
			>
				{value}
			</m.p>
		</div>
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
