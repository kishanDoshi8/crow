import { RoomNextSteps, useRoomRole } from "@/features/rooms";
import { useRoomCompetitions } from "@/features/fixtures";
import type { Prediction } from "@/features/predictions/types/types";
import { useActivePredictions } from "@/features/predictions/hooks/prediction";
import { useBets, useTally } from "@/features/predictions/hooks/bet";
import { pickProgress, useMyPicks } from "@/features/predictions/hooks/picks";
import { MatchCard } from "@/features/predictions/components/MatchCard";
import {
	type GroupProgress,
	type QuestionGroup,
	groupByMatch,
	groupProgress,
	groupQuestions,
} from "@/features/predictions/lib/matchGroups";
import { useRoomContext } from "@/shared/lib/roomContext";
import { Button, Reveal, Skeleton, StatStrip } from "@/shared/ui";
import type {
	CarouselApi} from "@/shared/ui/carousel";
import {
	Carousel,
	CarouselContent,
	CarouselItem,
} from "@/shared/ui/carousel";
import {
	CalendarDaysIcon,
	CheckIcon,
	ChevronLeftIcon,
	ChevronRightIcon,
	DotIcon,
	PlusIcon,
	TrophyIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import React from "react";
import { usePlayer } from "@/features/home";
import { useCurrentSeries } from "@/features/series";
import { useRoomActions } from "@/shared/lib/roomActions";
import { PredictionTags } from "@/features/predictions/components/PredictionTags";
import type { Bet } from "@/features/predictions/types/bet";
import { ReactionSummary, usePredictionTalk } from "@/features/talk";
import { PredictionStatusRow } from "@/features/predictions/view/PredictionStatusLine";
import {
	formatPoints,
	optionTone,
	shownWinnerId,
	splitHidden,
	type OptionTally,
} from "@/features/predictions/lib/predictionView";
import { cn } from "@/shared/lib/utils";
import { ClosesAt } from "@/features/predictions/components/ClosesAt";
import { ShareOpenPredictionsButton } from "@/features/predictions/components/ShareOpenPredictionsButton";

const PREDICTION_CARD_SHELL =
	"mb-4 flex flex-col rounded-xl border bg-card p-4 text-card-foreground";

// ── Per-card component ─────────────────────────────────────────────────────
// Fetches its own bets and room talk so each card in the carousel is
// self-contained. Reads top to bottom: where it stands, the question, the
// options, your stake, then what the room made of it.
function PredictionCard({
	prediction,
	roomId,
	roomCode,
	refetchPredictions,
}: Readonly<{
	prediction: Prediction;
	roomId: string;
	roomCode: string;
	refetchPredictions: () => void;
}>) {
	const { data: bets = [] } = useBets(roomId, prediction.id);
	const { data: player } = usePlayer();
	const { data: talk } = usePredictionTalk(roomId, prediction.id);

	const { options, pool, picks } = useTally(roomId, prediction, bets);
	const myBet = bets.find((b) => b.player_id === player?.id);
	const winnerLabel =
		prediction.prediction_options.find((o) => o.id === prediction.winning_option_id)?.label ?? null;
	const topReactions = talk
		? [...talk.reactions].sort((a, b) => b.count - a.count).slice(0, 3)
		: null;

	const getOptionLabel = (optionId: string) =>
		prediction.prediction_options.find((opt) => opt.id === optionId)?.label ?? "in";

	return (
		<Reveal className={cn(PREDICTION_CARD_SHELL, prediction.status === "draft" && "border-primary/40")}>
			<Link
				to={`/rooms/${roomCode}/predictions/${prediction.id}`}
				className='flex flex-col gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
			>
				<PredictionStatusRow
					prediction={prediction}
					winnerLabel={winnerLabel}
					onDeadline={refetchPredictions}
				/>

				<div>
					{prediction.series_title ? (
						<p className='flex items-baseline justify-between gap-3 text-xs text-muted-foreground'>
							<span className='truncate'>{prediction.series_title}</span>
							<span className='shrink-0 tabular-nums'>No. {prediction.series_prediction_number}</span>
						</p>
					) : null}
					<h3 className='text-lg font-semibold leading-snug'>{prediction.title}</h3>
					<PredictionTags tags={prediction.tags} className='mt-1.5' />
				</div>

				<CardOptions
					status={prediction.status}
					options={options}
					winningOptionId={prediction.winning_option_id ?? null}
					myOptionId={myBet?.option_id ?? null}
				/>

				<StatStrip
					stats={[
						{ label: "In play", value: formatPoints(pool) },
						{ label: "Picks", value: picks },
						...(prediction.status === "draft"
							? [
									{ label: "Closes", value: <ClosesAt deadline={prediction.deadline} /> },
								]
							: prediction.status === "locked"
								? [{ label: "Result", value: "Awaited" }]
								: []),
					]}
				/>

				<div className='flex flex-col gap-2.5 border-t pt-3'>
					<PredictionCardFooter
						prediction={prediction}
						myBet={myBet}
						optionLabel={getOptionLabel}
					/>
					<ReactionSummary
						topReactions={topReactions}
						myReaction={talk?.my_reaction}
						postCount={talk?.posts.length}
					/>
				</div>
			</Link>
		</Reveal>
	);
}

type CardOptionsProps = {
	status: Prediction["status"];
	options: OptionTally[];
	winningOptionId: string | null;
	myOptionId: string | null;
};

// A card shows every option up to this many; past it, the first few rows
// and a "+N more" row, so a long prediction doesn't stretch the card.
const CARD_OPTIONS_ALL_UP_TO = 5;
const CARD_OPTIONS_SHOWN = 4;

// The rows a card shows: in list order, always keeping your pick and the
// winner, which take the place of the last others.
function cardRows(options: OptionTally[], keep: (string | null)[]) {
	if (options.length <= CARD_OPTIONS_ALL_UP_TO) return { shown: options, hidden: [] };
	const kept = options.filter((tally) => keep.includes(tally.option.id));
	const others = options
		.filter((tally) => !keep.includes(tally.option.id))
		.slice(0, Math.max(0, CARD_OPTIONS_SHOWN - kept.length));
	const shownIds = new Set([...kept, ...others].map((tally) => tally.option.id));
	return {
		shown: options.filter((tally) => shownIds.has(tally.option.id)),
		hidden: options.filter((tally) => !shownIds.has(tally.option.id)),
	};
}

// One compact row per option: its colour, label, your pick, and its share of
// the points (not while picks are open). Once revealed the winner turns green
// and the rest go grey.
function CardOptions({ status, options, winningOptionId, myOptionId }: Readonly<CardOptionsProps>) {
	const hideSplit = splitHidden(status);
	const settled = status === "revealed";
	const voided = status === "no_result" || status === "cancelled";
	const { shown, hidden } = cardRows(options, [myOptionId, shownWinnerId(status, winningOptionId)]);

	return (
		<ul className='flex flex-col gap-2.5' aria-label='Options'>
			{shown.map(({ option, index, percent }) => {
				const isWinner = option.id === shownWinnerId(status, winningOptionId);
				const tone = optionTone(index);
				const muted = (settled && !isWinner) || voided;
				return (
					<li key={option.id} className={cn("flex flex-col gap-1", settled && !isWinner && "opacity-70")}>
						<span className='flex items-center gap-2 text-sm'>
							{isWinner ? (
								<CheckIcon className='size-3.5 shrink-0 text-win' strokeWidth={3} aria-label='Winner' />
							) : (
								<span
									className={cn("size-2 shrink-0 rounded-full", muted ? "bg-muted-foreground/60" : tone.dot)}
									aria-hidden
								/>
							)}
							<span className='min-w-0 truncate font-medium'>{option.label}</span>
							{option.id === myOptionId ? (
								<span className='shrink-0 rounded-full bg-primary/15 px-1.5 py-px text-[10px] font-semibold text-primary'>
									You
								</span>
							) : null}
							{hideSplit ? null : (
								<span
									className={cn(
										"ml-auto shrink-0 font-semibold tabular-nums",
										isWinner && settled && "text-win",
									)}
								>
									{percent}%
								</span>
							)}
						</span>
						{hideSplit ? null : (
							<span className='block h-1 overflow-hidden rounded-full bg-secondary' aria-hidden>
								<span
									className={cn(
										"block h-full rounded-full transition-[width] duration-500",
										isWinner && settled ? "bg-win" : muted ? "bg-muted-foreground/60" : tone.bar,
									)}
									style={{ width: `${percent}%` }}
								/>
							</span>
						)}
					</li>
				);
			})}
			{hidden.length > 0 ? (
				// The hidden options' colours, so the key still adds up; the
				// prediction page lists them all.
				<li className='flex items-center gap-2 text-xs text-muted-foreground'>
					<span className='flex shrink-0 -space-x-0.5' aria-hidden>
						{hidden.slice(0, 4).map(({ option, index }) => (
							<span
								key={option.id}
								className={cn(
									"size-2 rounded-full ring-2 ring-card",
									settled || voided ? "bg-muted-foreground/60" : optionTone(index).dot,
								)}
							/>
						))}
					</span>
					<span>
						{hidden.length} more {hidden.length === 1 ? "option" : "options"}
					</span>
				</li>
			) : null}
		</ul>
	);
}

type FooterProps = {
	prediction: Prediction;
	myBet: Bet | undefined;
	optionLabel: (optionId: string) => string | undefined;
};

// Where you stand on this one: your pick while it's open, how it turned out
// once it's settled. The fact is text; what you can do about it is a button
// (drawn as one: the whole card is the link).
function PredictionCardFooter({ prediction, myBet, optionLabel }: Readonly<FooterProps>) {
	const pts = (n: number) => `${Math.abs(n).toLocaleString()} pts`;
	const stake = myBet ? `${optionLabel(myBet.option_id)}, ${pts(myBet.amount)}` : null;
	let label = "Your pick";
	let value = stake ?? "You sat this one out";
	let tone = "";
	let action: { text: string; primary: boolean } | null = null;
	let amount: string | null = null;

	if (prediction.status === "draft") {
		value = stake ?? "None yet";
		action = myBet ? { text: "Change", primary: false } : { text: "Call it", primary: true };
	} else if (prediction.status === "revealed" && myBet) {
		label = "Your result";
		if (myBet.option_id === prediction.winning_option_id) {
			value = "You called it";
			tone = "text-win";
			amount = `+${((myBet.payout ?? 0) - myBet.amount).toLocaleString()}`;
		} else {
			value = "You missed it";
			tone = "text-loss";
			amount = `−${myBet.amount.toLocaleString()}`;
		}
	} else if (prediction.status === "cancelled" || prediction.status === "no_result") {
		label = "Points on it";
		value = myBet ? `${pts(myBet.amount)} back` : "No pick";
	}

	return (
		<span className='flex items-center justify-between gap-3'>
			<span className='flex min-w-0 flex-col'>
				<span className='text-xs text-muted-foreground'>{label}</span>
				<span className={cn("truncate text-sm font-semibold", tone)}>{value}</span>
			</span>
			{action ? (
				<span
					className={cn(
						"flex h-9 shrink-0 items-center gap-1 rounded-md px-3 text-sm font-semibold",
						action.primary
							? "bg-linear-to-r from-action-from to-action-to text-action-foreground"
							: "border",
					)}
				>
					{action.text}
					<ChevronRightIcon className='size-4' aria-hidden />
				</span>
			) : null}
			{amount ? (
				<span className={cn("shrink-0 text-lg font-bold tabular-nums", tone)}>{amount}</span>
			) : null}
		</span>
	);
}

// The card's shape while predictions load: status, series line, title, two
// options, the pool line and the footer.
function PredictionCardSkeleton() {
	return (
		<div aria-hidden='true' className={PREDICTION_CARD_SHELL}>
			<div className='flex flex-col gap-3'>
				<div className='flex h-5 items-center justify-between'>
					<Skeleton className='h-3.5 w-40' />
					<Skeleton className='h-3.5 w-12' />
				</div>
				<div>
					<div className='flex h-4 items-center'>
						<Skeleton className='h-3 w-32' />
					</div>
					<div className='flex h-7 items-center'>
						<Skeleton className='h-5 w-3/4' />
					</div>
				</div>
				<div className='flex flex-col gap-2.5'>
					{[0, 1].map((option) => (
						<div key={option} className='flex flex-col gap-1'>
							<div className='flex h-5 items-center justify-between'>
								<Skeleton className='h-3.5 w-24' />
								<Skeleton className='h-3.5 w-8' />
							</div>
							<Skeleton className='h-1 w-full rounded-full' />
						</div>
					))}
				</div>
				<div className='flex h-4 items-center'>
					<Skeleton className='h-3 w-36' />
				</div>
				<div className='flex h-8 items-center border-t pt-3'>
					<Skeleton className='h-3.5 w-44' />
				</div>
			</div>
		</div>
	);
}

// ── Section header ─────────────────────────────────────────────────────────
function SectionHeader({
	predictions,
	progress,
	action,
}: Readonly<{
	predictions: Prediction[];
	// Questions open for picks, and how many of them the player has picked.
	progress: { open: number; picked: number } | null;
	action?: React.ReactNode;
}>) {
	const activeCount = predictions.filter(
		(p) => p.status === "draft" || p.status === "locked",
	).length;

	const isLive = predictions.some((p) => p.status === "draft");

	if (activeCount > 0) {
		return (
			<div className={`flex items-center justify-between gap-2 my-4`}>
				<div className={`flex items-center gap-2`}>
					<h2 className={`flex items-center gap-2 text-lg font-semibold whitespace-nowrap`}>
						{/* Live while something's open for picks. */}
						{isLive ? (
							<span aria-hidden='true' className='relative flex size-2'>
								<span className='absolute inset-0 rounded-full bg-primary/60 motion-safe:animate-ping motion-reduce:hidden' />
								<span className='relative size-2 rounded-full bg-primary' />
							</span>
						) : null}
						What's hot
					</h2>
					<PickProgressChip progress={progress} activeCount={activeCount} />
				</div>
				{action}
			</div>
		);
	}

	// Fallback: completed prediction
	const fallback = predictions[0];
	if (!fallback) return null;

	if (action) {
		return (
			<div className={`flex items-center gap-2 my-4`}>
				<h2 className={`flex-1 text-lg font-semibold`}>Last played</h2>
				{action}
			</div>
		);
	}

	if (fallback.status === "revealed") {
		return (
			<h2
				className={`my-4 flex items-center gap-2 text-lg font-semibold`}
			>
				Last played
			</h2>
		);
	}
	if (fallback.status === "cancelled") {
		return (
			<h2
				className={`my-4 flex items-center gap-2 text-lg font-semibold text-muted-foreground`}
			>
				<DotIcon
					className={`inline-block text-muted-foreground animate-pulse`}
				/>
				Scrapped
			</h2>
		);
	}
	return (
		<h2
			className={`my-4 flex items-center gap-2 text-lg font-semibold text-muted-foreground`}
		>
			<DotIcon
				className={`inline-block text-muted-foreground animate-pulse`}
			/>
			No result
		</h2>
	);
}

// Where the player is with this round: "3 of 10 picked" while questions are
// open, a check once every open one has a pick, and the plain count when
// nothing is open for picks (everything's locked, waiting on results).
function PickProgressChip({
	progress,
	activeCount,
}: Readonly<{ progress: { open: number; picked: number } | null; activeCount: number }>) {
	const chip = "whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums";
	if (!progress || progress.open === 0) {
		return (
			<span className={cn(chip, "bg-primary/15 text-primary")}>
				{activeCount} {progress ? "locked" : "active"}
			</span>
		);
	}
	if (progress.picked >= progress.open) {
		return (
			<span className={cn(chip, "inline-flex items-center gap-1 bg-win/15 text-win")}>
				<CheckIcon aria-hidden='true' className='size-3.5' />
				{progress.open === 1 ? "Picked" : `All ${progress.open} picked`}
			</span>
		);
	}
	return (
		<span className={cn(chip, "bg-primary/15 text-primary")}>
			{progress.picked} of {progress.open} picked
		</span>
	);
}

const DOT_STYLE: Record<GroupProgress, string> = {
	none: "ring-[1.5px] ring-inset ring-muted-foreground/80",
	some: "bg-[linear-gradient(90deg,var(--accent)_50%,transparent_50%)] ring-[1.5px] ring-inset ring-accent",
	all: "bg-primary",
	closed: "bg-muted-foreground/40",
};

const DOT_LABEL: Record<GroupProgress, (group: QuestionGroup, picks: Map<string, Bet | undefined>) => string> = {
	none: () => "not picked yet",
	some: (group, picks) => {
		const open = groupQuestions(group).filter((p) => p.status === "draft");
		return `${open.filter((p) => picks.get(p.id)).length} of ${open.length} picked`;
	},
	all: () => "all picked",
	closed: () => "picks closed",
};

function dotName(group: QuestionGroup, index: number) {
	return group.kind === "set" ? group.title : `question ${index + 1}`;
}

type InPlayPredictionsProps = {
	predictionsOverride?: Prediction[];
	emptyMessage?: string;
	showSectionHeader?: boolean;
	// "grid": every card at once, one per row (desktop Home). Default: the
	// swipe carousel.
	layout?: "carousel" | "grid";
};

// ── Main component ─────────────────────────────────────────────────────────
function InPlayPredictions({
	predictionsOverride,
	emptyMessage,
	showSectionHeader = true,
	layout = "carousel",
}: Readonly<InPlayPredictionsProps> = {}) {
	const { room } = useRoomContext();
	// Home follows the series picked in the room header.
	const { currentSeries, currentSeriesId, seriesOptions } = useCurrentSeries(
		room.id,
	);
	const { openSeriesPicker } = useRoomActions();
	const {
		data: queriedPredictions = [],
		isPending: isQueriedPredictionLoading,
		refetch,
	} = useActivePredictions(
		room.id,
		currentSeriesId ?? undefined,
		predictionsOverride === undefined,
	);
	const isOrganizer = useRoomRole(room).can.organize;
	const hasActiveSeries = currentSeries?.status === "active";
	let newPredictionAction: React.ReactNode = null;
	if (isOrganizer && hasActiveSeries) {
		newPredictionAction = (
			<Button variant='linear' size='sm' asChild>
				<Link
					to={`/rooms/${room.code}/predictions/new`}
					state={{ seriesId: currentSeries.id }}
				>
					<PlusIcon />
					{/* Phones: the heading and count need the room. */}
					New<span className='max-sm:sr-only'> question</span>
				</Link>
			</Button>
		);
	} else if (isOrganizer && !currentSeries) {
		newPredictionAction = (
			<Button variant='linear' size='sm' asChild>
				<Link to={`/rooms/${room.code}/series/new`}>
					<PlusIcon />
					Start a series
				</Link>
			</Button>
		);
	}
	// Rooms that follow a competition get their quickest first question from
	// its fixtures, so an empty room leads with that for hosts.
	const { data: competitions } = useRoomCompetitions(
		room.id,
		isOrganizer && hasActiveSeries && predictionsOverride === undefined,
	);
	const followed = competitions?.filter((c) => c.following) ?? [];
	const matchesThisWeek = followed.reduce((sum, c) => sum + c.week_matches, 0);
	const leadWithFixtures = isOrganizer && hasActiveSeries && followed.length > 0;
	let defaultEmptyMessage =
		"Nothing to call yet. Your host is cooking something up.";
	const isSeriesFinished =
		currentSeries?.status === "completed" ||
		currentSeries?.status === "archived";
	const otherLiveSeries = seriesOptions.find(
		(series) => series.status === "active" && series.id !== currentSeriesId,
	);
	if (!currentSeries) {
		defaultEmptyMessage = isOrganizer
			? "Start a series to open the first questions."
			: "No series yet. Your host will start one soon.";
	} else if (isSeriesFinished) {
		defaultEmptyMessage = `${currentSeries.title} has finished.`;
	} else if (currentSeries.status === "draft") {
		defaultEmptyMessage = "This series hasn't started yet.";
	} else if (leadWithFixtures) {
		defaultEmptyMessage =
			matchesThisWeek > 0
				? `Nothing to call yet. ${matchesThisWeek} ${matchesThisWeek === 1 ? "match" : "matches"} this week in ${followed.length === 1 ? followed[0].name : "your competitions"}.`
				: "Nothing to call yet. Add questions from your competitions, or write your own.";
	}
	// A finished series points to its final standings, and to the live one.
	const finishedSeriesActions = isSeriesFinished ? (
		<div className='flex flex-wrap justify-center gap-2 pb-2'>
			<Button
				size='sm'
				variant='outline'
				className='text-foreground'
				asChild
			>
				<Link to={`/rooms/${room.code}/leaderboard`}>
					<TrophyIcon />
					Final standings
				</Link>
			</Button>
			{otherLiveSeries ? (
				<Button size='sm' variant='linear' onClick={openSeriesPicker}>
					Switch series
				</Button>
			) : null}
		</div>
	) : null;
	const predictions = predictionsOverride ?? queriedPredictions;
	const isPredictionLoading =
		predictionsOverride === undefined ? isQueriedPredictionLoading : false;
	// The player's picks, for the progress chip and the dots under the cards.
	const { data: me } = usePlayer();
	const { picks, isPending: isPicksPending } = useMyPicks(room.id, predictions, me?.id);
	const progress = me && !isPicksPending ? pickProgress(predictions, picks) : null;
	// A set of questions about one match is one card; others stand alone.
	const groups = groupByMatch(predictions);
	const isLiveSection =
		showSectionHeader &&
		predictionsOverride === undefined &&
		!isPredictionLoading &&
		predictions.some((p) => p.status === "draft");
	const refetchPredictions =
		predictionsOverride === undefined ? refetch : () => {};

	// Organizers get a share button for nudging the group chat while
	// something is open, beside "New prediction".
	const hasOpenPrediction = predictions.some((p) => p.status === "draft");
	const headerAction =
		isOrganizer && hasOpenPrediction ? (
			<div className='flex items-center gap-2'>
				<ShareOpenPredictionsButton
					roomName={room.name}
					roomCode={room.code}
					predictions={predictions}
				/>
				{newPredictionAction}
			</div>
		) : (
			newPredictionAction
		);

	const [api, setApi] = React.useState<CarouselApi>();
	const [current, setCurrent] = React.useState(0);

	React.useEffect(() => {
		if (!api) return;

		const storageKey = `room-${room.id}-predictions-carousel-index`;
		const maxIndex = Math.max(groups.length - 1, 0);

		let initialIndex = 0;

		try {
			const raw = localStorage.getItem(storageKey);
			const parsed = raw === null ? Number.NaN : Number.parseInt(raw, 10);

			if (Number.isInteger(parsed)) {
				// Clamp to valid range [0, maxIndex]
				initialIndex = Math.min(Math.max(parsed, 0), maxIndex);
			}
		} catch {
			initialIndex = 0;
		}

		api.scrollTo(initialIndex);
		setCurrent(initialIndex);

		const onSelect = () => {
			const selected = api.selectedScrollSnap();
			setCurrent(selected);
			try {
				localStorage.setItem(storageKey, String(selected));
			} catch {
				// ignore storage errors
			}
		};

		api.on("select", onSelect);

		return () => {
			api.off("select", onSelect);
		};
	}, [api, room.id, groups.length]);

	const renderGroup = (group: QuestionGroup) =>
		group.kind === "set" ? (
			<MatchCard
				title={group.title}
				predictions={group.predictions}
				picks={picks}
				roomId={room.id}
				roomCode={room.code}
				playerId={me?.id}
			/>
		) : (
			<PredictionCard
				prediction={group.prediction}
				roomId={room.id}
				roomCode={room.code}
				refetchPredictions={refetchPredictions}
			/>
		);

	let carouselContent;
	if (isPredictionLoading) {
		carouselContent = (
			<CarouselItem>
				<PredictionCardSkeleton />
			</CarouselItem>
		);
	} else if (predictions.length === 0) {
		carouselContent = (
			<CarouselItem>
				<div
					className={`border-2 border-activity/30 rounded-xl p-4 flex flex-col gap-2 bg-secondary text-accent-foreground w-full`}
				>
					<p className={`text-muted-foreground text-center py-4`}>
						{emptyMessage ?? defaultEmptyMessage}
					</p>
					{predictionsOverride === undefined
						? (finishedSeriesActions ??
							(newPredictionAction ? (
								<div className='flex flex-wrap justify-center gap-2 pb-2'>
									{leadWithFixtures ? (
										<>
											<Button size='sm' asChild>
												<Link to={`/rooms/${room.code}/manage/fixtures`}>
													<CalendarDaysIcon />
													Add from fixtures
												</Link>
											</Button>
											<Button variant='outline' size='sm' asChild>
												<Link
													to={`/rooms/${room.code}/predictions/new`}
													state={{ seriesId: currentSeries?.id }}
												>
													<PlusIcon />
													Write your own
												</Link>
											</Button>
										</>
									) : (
										<>
											{newPredictionAction}
											{isOrganizer && hasActiveSeries ? (
												<Button variant='outline' size='sm' asChild>
													<Link to={`/rooms/${room.code}/manage/fixtures`}>
														<CalendarDaysIcon />
														From fixtures
													</Link>
												</Button>
											) : null}
										</>
									)}
								</div>
							) : (
								<RoomNextSteps className='pb-2' />
							)))
						: null}
				</div>
			</CarouselItem>
		);
	} else {
		// With more than one card, each takes most of the width so the next
		// one peeks in from the side: a hint that there's more to swipe to.
		// The cards you're not on fade back a little.
		const hasMore = groups.length > 1;
		carouselContent = groups.map((group, index) => (
			<CarouselItem
				key={group.key}
				aria-label={`${group.kind === "set" ? group.title : "Question"}, ${index + 1} of ${groups.length}`}
				className={cn(
					hasMore && "basis-[88%] transition-opacity duration-300 sm:basis-[85%]",
					hasMore && index !== current && "opacity-50",
				)}
				// Tapping the peeking card brings it into view instead of
				// opening something on a card you can barely see.
				onClickCapture={(event) => {
					if (!hasMore || index === current) return;
					event.preventDefault();
					event.stopPropagation();
					api?.scrollTo(index);
				}}
			>
				{renderGroup(group)}
			</CarouselItem>
		));
	}

	return (
		// While something's open for picks, the section sits on a faint rose wash
		// with the logo's sunset line along its top: the one live part of Home,
		// marked without shouting. The cards themselves stay as they are.
		<section
			aria-label="What's hot"
			className={cn(
				"relative",
				isLiveSection &&
					"-mx-4 bg-linear-to-b from-primary/8 via-primary/2 to-transparent px-4 pt-1 pb-2 before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-linear-to-r before:from-primary/70 before:via-accent/50 before:to-transparent lg:mx-0 lg:rounded-2xl lg:px-5 lg:before:inset-x-5",
			)}
		>
		<div className={layout === "grid" ? "w-full" : "max-w-lg mx-auto lg:max-w-none"}>
			{showSectionHeader && isPredictionLoading && (
				<div
					aria-hidden='true'
					className={`flex items-center justify-between gap-2 my-4`}
				>
					<div className={`flex flex-col gap-1.5`}>
						<Skeleton className={`h-5.5 w-28`} />
						<Skeleton className={`h-3 w-14`} />
					</div>
				</div>
			)}

			{showSectionHeader &&
				!isPredictionLoading &&
				predictions.length > 0 && (
					<SectionHeader
						predictions={predictions}
						progress={progress}
						action={predictionsOverride === undefined ? headerAction : undefined}
					/>
				)}

			{layout === "grid" && !isPredictionLoading && predictions.length > 0 ? (
				<div className='grid gap-4'>
					{groups.map((group) => (
						<React.Fragment key={group.key}>{renderGroup(group)}</React.Fragment>
					))}
				</div>
			) : (
				<>
					<Carousel
						opts={{ align: "start" }}
						className={`w-full`}
						setApi={setApi}
					>
						<CarouselContent>{carouselContent}</CarouselContent>
					</Carousel>

					<div className={`flex justify-between items-center  px-2`}>
						{groups.length > 1 && (
							<button
								onClick={() => api?.scrollPrev()}
								aria-label='Previous'
							>
								<ChevronLeftIcon className={`text-foreground/75`} />
							</button>
						)}

						{/* Dot indicators */}
						<div className='flex justify-center gap-2 mt-2 mx-auto'>
							{isPredictionLoading && (
								<Skeleton className={`h-2 w-6 rounded-full`} />
							)}
							{/* The dots double as progress, one per card: a ring while
							    nothing's picked, half filled (amber) part way through a
							    match, filled once it's all picked. Wide on the card
							    you're on. Shape carries it as much as colour. */}
							{groups.map((group, index) => {
								const state = groupProgress(group, picks);
								return (
									<button
										key={group.key}
										onClick={() => api?.scrollTo(index)}
										className={cn(
											"h-2 rounded-full transition-all duration-300 motion-reduce:transition-none",
											index === current ? "w-6" : "w-2",
											DOT_STYLE[state],
										)}
										aria-label={`Go to ${dotName(group, index)}, ${DOT_LABEL[state](group, picks)}`}
										aria-current={index === current ? "true" : undefined}
									/>
								);
							})}
						</div>

						{groups.length > 1 && (
							<button onClick={() => api?.scrollNext()} aria-label='Next'>
								<ChevronRightIcon className={`text-foreground/75`} />
							</button>
						)}
					</div>
				</>
			)}
		</div>
		</section>
	);
}

export default InPlayPredictions;
