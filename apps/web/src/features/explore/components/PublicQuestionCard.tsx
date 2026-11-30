import { ChevronRightIcon } from "lucide-react";
import { CardOptions, ClosesAt, PredictionStatusRow } from "@/features/predictions";
import type { PublicRoomQuestion } from "@/shared/lib/api";
import { Button, StatStrip } from "@/shared/ui";
import { cn } from "@/shared/lib/utils";

// One question in a public room, read only: where it stands, the question,
// its options (the winner once revealed), and how many picks it has. Never
// who picked what, or how the points split. An open one offers to sign in
// to pick, unless the room is full and there's no way in.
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
	const options = [...question.options]
		.sort((a, b) => a.display_order - b.display_order)
		.map((option, index) => ({
			option: { ...option, prediction_id: question.id },
			index,
			points: 0,
			picks: 0,
			percent: 0,
		}));
	const winnerLabel =
		question.options.find((option) => option.id === question.winning_option_id)?.label ?? null;
	const isOpen = question.status === "draft";

	return (
		<article
			className={cn(
				"flex flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground",
				isOpen && "border-primary/40",
			)}
		>
			<PredictionStatusRow prediction={question} winnerLabel={winnerLabel} />

			<div>
				{question.series_prediction_number ? (
					<p className='text-xs text-muted-foreground tabular-nums'>
						No. {question.series_prediction_number}
					</p>
				) : null}
				<h3 className='text-lg font-semibold leading-snug'>{question.title}</h3>
				{question.description ? (
					<p className='mt-1 line-clamp-2 text-sm text-muted-foreground'>{question.description}</p>
				) : null}
			</div>

			<CardOptions
				status={question.status}
				options={options}
				winningOptionId={question.winning_option_id}
				myOptionId={null}
				hideSplit
			/>

			<StatStrip
				stats={[
					{ label: "In play", value: question.points_in_play.toLocaleString() },
					{ label: "Picks", value: question.picks },
					...(isOpen
						? [{ label: "Closes", value: <ClosesAt deadline={question.deadline} /> }]
						: question.status === "locked"
							? [{ label: "Result", value: "Awaited" }]
							: []),
				]}
			/>

			{isOpen && canJoin ? (
				<Button variant='linear' className='w-full' onClick={onPick}>
					{pickLabel}
					<ChevronRightIcon className='size-4' aria-hidden='true' />
				</Button>
			) : null}
		</article>
	);
}
