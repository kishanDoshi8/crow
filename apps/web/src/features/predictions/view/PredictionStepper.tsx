import { useCallback } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import type { PredictionNeighbour } from "@/shared/lib/api";
import {
	usePredictionNeighbours,
	usePrefetchPrediction,
} from "@/features/predictions/hooks/prediction";
import type { Prediction } from "@/features/predictions/types/types";
import { cn } from "@/shared/lib/utils";

export type StepWay = "previous" | "next";

const stepPath = (roomCode: string, to: PredictionNeighbour) =>
	`/rooms/${roomCode}/predictions/${to.id}`;

// Stepping replaces the page in history, so Back still returns to wherever
// the reader came from, and keeps the scroll where it is, so someone scanning
// the picks on question after question stays on the picks.
const STEP_NAVIGATION = { replace: true, preventScrollReset: true } as const;

// The questions before and after this one in its series, loaded ahead so a
// step opens at once, and a way to step to them from code (the swipe).
export function usePredictionSteps(roomId: string, roomCode: string, prediction: Prediction) {
	const { data } = usePredictionNeighbours(roomId, prediction);
	const previous = data?.previous ?? null;
	const next = data?.next ?? null;
	usePrefetchPrediction(roomId, previous?.id);
	usePrefetchPrediction(roomId, next?.id);

	const navigate = useNavigate();
	const step = useCallback(
		(way: StepWay) => {
			const to = way === "previous" ? previous : next;
			if (!to) return false;
			navigate(stepPath(roomCode, to), STEP_NAVIGATION);
			return true;
		},
		[navigate, roomCode, previous, next],
	);

	return { previous, next, step };
}

const STEP =
	"flex items-center justify-center rounded-full text-muted-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

// The arrows beside where a prediction sits, at the top of the page.
export function PredictionStepper({
	prediction,
	roomId,
	roomCode,
}: Readonly<{ prediction: Prediction; roomId: string; roomCode: string }>) {
	const { previous, next } = usePredictionSteps(roomId, roomCode, prediction);
	if (!previous && !next) return null;

	return (
		<nav aria-label='More questions' className='-my-1.5 flex items-center'>
			<Step to={previous} roomCode={roomCode} way='previous' className='size-9' />
			<Step to={next} roomCode={roomCode} way='next' className='size-9' />
		</nav>
	);
}

// The same arrows in the bar along the bottom on phones, where a thumb is.
export function PredictionStepButtons({
	previous,
	next,
	roomCode,
}: Readonly<{
	previous: PredictionNeighbour | null;
	next: PredictionNeighbour | null;
	roomCode: string;
}>) {
	if (!previous && !next) return null;
	return (
		<nav aria-label='More questions' className='flex shrink-0 items-center rounded-full border bg-card'>
			<Step to={previous} roomCode={roomCode} way='previous' className='h-12 w-11' />
			<span className='h-6 w-px bg-border' aria-hidden />
			<Step to={next} roomCode={roomCode} way='next' className='h-12 w-11' />
		</nav>
	);
}

function Step({
	to,
	roomCode,
	way,
	className,
}: Readonly<{
	to: PredictionNeighbour | null;
	roomCode: string;
	way: StepWay;
	className?: string;
}>) {
	const Icon = way === "previous" ? ChevronLeftIcon : ChevronRightIcon;
	const word = way === "previous" ? "Previous" : "Next";

	if (!to) {
		return (
			<span className={cn(STEP, className, "opacity-35")} aria-hidden>
				<Icon className='size-5' />
			</span>
		);
	}

	const number = to.series_prediction_number ? `No. ${to.series_prediction_number}: ` : "";
	return (
		<Link
			to={stepPath(roomCode, to)}
			{...STEP_NAVIGATION}
			title={`${number}${to.title}`}
			aria-label={`${word} question: ${number}${to.title}`}
			className={cn(STEP, className, "hover:bg-secondary hover:text-foreground")}
		>
			<Icon className='size-5' />
		</Link>
	);
}
