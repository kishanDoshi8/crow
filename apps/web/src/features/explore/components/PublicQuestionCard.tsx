import type { ReactNode } from "react";
import { CheckIcon } from "lucide-react";
import { PredictionStatusRow, optionTone } from "@/features/predictions";
import type { PublicRoomQuestion } from "@/shared/lib/api";
import { Button, StatStrip } from "@/shared/ui";
import { cn } from "@/shared/lib/utils";

function sortedOptions(question: PublicRoomQuestion) {
	return [...question.options].sort((a, b) => a.display_order - b.display_order);
}

function winnerLabel(question: PublicRoomQuestion) {
	return question.options.find((option) => option.id === question.winning_option_id)?.label ?? null;
}

// The options as chips in their colours, so a question reads at a glance.
// Never how the picks split.
function OptionChips({ question }: Readonly<{ question: PublicRoomQuestion }>) {
	return (
		<ul aria-label='Options' className='flex flex-wrap gap-1.5'>
			{sortedOptions(question).map((option, index) => (
				<li
					key={option.id}
					className='flex min-h-8 items-center gap-1.5 rounded-full border bg-background px-3 text-sm font-medium'
				>
					<span className={cn("size-2 shrink-0 rounded-full", optionTone(index).dot)} aria-hidden='true' />
					{option.label}
				</li>
			))}
		</ul>
	);
}

// An open question in a public room: how long is left, the question, its
// options, how many have picked, and the one thing to do about it.
export function PublicQuestionCard({
	question,
	canJoin,
	pickLabel,
	onPick,
}: Readonly<{
	question: PublicRoomQuestion;
	canJoin: boolean;
	// "Call it" where guests can play, else "Sign in to pick".
	pickLabel: string;
	onPick: () => void;
}>) {
	return (
		<article className='flex flex-col gap-3 rounded-2xl border border-live/30 bg-card p-4'>
			<PredictionStatusRow prediction={question} winnerLabel={null} />
			<div>
				<h3 className='text-base font-semibold leading-snug'>{question.title}</h3>
				{question.description ? (
					<p className='mt-1 line-clamp-2 text-sm text-muted-foreground'>{question.description}</p>
				) : null}
			</div>
			<OptionChips question={question} />
			<StatStrip
				stats={[
					{ label: "Picks", value: question.picks },
					{ label: "In play", value: question.points_in_play.toLocaleString() },
				]}
			/>
			{canJoin ? (
				<Button variant='outline' className='w-full' onClick={onPick}>
					{pickLabel}
				</Button>
			) : null}
		</article>
	);
}

// A locked or finished question, one row: what it asked and where it stands.
// The winner is the only coloured thing in it.
export function PublicQuestionRow({ question }: Readonly<{ question: PublicRoomQuestion }>) {
	const winner = winnerLabel(question);
	let outcome: ReactNode;
	if (question.status === "locked") {
		outcome = <span className='text-muted-foreground'>Locked</span>;
	} else if (question.status === "revealed" && winner) {
		outcome = (
			<span className='inline-flex min-w-0 items-center gap-1 rounded-full bg-win/15 px-2 py-0.5 font-semibold text-win'>
				<CheckIcon className='size-3 shrink-0' strokeWidth={3} aria-hidden='true' />
				<span className='truncate'>{winner}</span>
			</span>
		);
	} else {
		outcome = (
			<span className='text-muted-foreground'>
				{question.status === "cancelled" ? "Scrapped" : "No result"}
			</span>
		);
	}

	return (
		<div className='flex flex-col gap-1.5 px-4 py-3'>
			<p className='text-sm font-medium leading-snug'>{question.title}</p>
			<div className='flex items-center justify-between gap-3 text-xs'>
				{outcome}
				<span className='shrink-0 text-muted-foreground tabular-nums'>
					{question.picks} {question.picks === 1 ? "pick" : "picks"}
				</span>
			</div>
		</div>
	);
}
