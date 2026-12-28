import { useState, type ReactNode } from "react";
import { EyeOffIcon, MessageCircleIcon } from "lucide-react";
import { Button, Skeleton, StepIn } from "@/shared/ui";
import { usePlayer } from "@/features/home";
import { PlayerProfileDialog } from "@/features/leaderboard";
import {
	roomPlayerName,
	useRoomBetRealtime,
	useRoomRole,
} from "@/features/rooms";
import { useSeriesWallet } from "@/features/series";
import type { ResultCardData } from "@/features/share";
import {
	PhraseSheet,
	RoomTalk,
	usePredictionTalk,
	useSetReaction,
} from "@/features/talk";
import { useRoomContext } from "@/shared/lib/roomContext";
import { useOnline } from "@/shared/lib/offline";
import { useIsDesktop } from "@/shared/lib/useMediaQuery";
import { cn } from "@/shared/lib/utils";
import type { StepDirection } from "@/shared/lib/motion";
import { useBets, usePickers, useTally } from "@/features/predictions/hooks/bet";
import { ResolvePredictionDrawer } from "@/features/predictions/components/ResolvePredictionDrawer";
import { MatchResultCard } from "@/features/predictions/components/MatchResultCard";
import { usePredictionMatchResult } from "@/features/predictions/hooks/prediction";
import { summarizeMatch } from "@/shared/lib/matchScore";
import type { Prediction } from "@/features/predictions/types/types";
import { formatPoints } from "@/features/predictions/lib/predictionView";
import { PredictionHeading } from "./PredictionHeading";
import { PredictionStatusLine } from "./PredictionStatusLine";
import { OptionsBoard } from "./OptionsBoard";
import { YourCall } from "./YourCall";
import { PicksList } from "./PicksList";
import { BetSheet } from "./BetSheet";
import { PredictionStaffMenu } from "./PredictionStaffMenu";
import {
	PredictionStepButtons,
	PredictionStepper,
	usePredictionSteps,
} from "./PredictionStepper";
import { SwipeToStep } from "./SwipeToStep";

type Props = {
	prediction: Prediction | null | undefined;
	isLoading: boolean;
	onDeadline: () => void;
};

// One page for a prediction in every state, top to bottom: the question, its
// status strip and your call, the options, who picked what, Room talk, and
// one action at the bottom. Each part has its own look: the status tinted in
// the state's colour, your own stake on a filled panel, options as cards
// only while you can tap them.
export function PredictionView({
	prediction,
	isLoading,
	onDeadline,
}: Readonly<Props>) {
	// Which way the reader moved from the question shown before (Next, the
	// arrows), so the new one steps in from that side. Kept from render to
	// render here, since the page below remounts for each question.
	const [shown, setShown] = useState<{ id: string; order: number; direction: StepDirection } | null>(null);
	if (prediction && prediction.id !== shown?.id) {
		const order = predictionOrder(prediction);
		setShown({
			id: prediction.id,
			order,
			direction: shown ? (Math.sign(order - shown.order) as StepDirection) : 0,
		});
	}

	if (!prediction) {
		return isLoading ? (
			<PredictionViewSkeleton />
		) : (
			<p className='p-6 text-center text-muted-foreground'>
				This question isn't here any more.
			</p>
		);
	}
	// Keyed, so stepping to another prediction starts with nothing open.
	return (
		<LoadedPrediction
			key={prediction.id}
			prediction={prediction}
			direction={shown?.id === prediction.id ? shown.direction : 0}
			onDeadline={onDeadline}
		/>
	);
}

function MainColumn({
	isDesktop,
	steps,
	children,
}: Readonly<{
	isDesktop: boolean;
	steps: ReturnType<typeof usePredictionSteps>;
	children: ReactNode;
}>) {
	if (isDesktop) return <div className='flex min-w-0 flex-col gap-7'>{children}</div>;
	return (
		<SwipeToStep
			canPrevious={!!steps.previous}
			canNext={!!steps.next}
			onStep={steps.step}
			className='mx-auto flex w-full max-w-md flex-1 flex-col gap-7 px-4 pt-4 pb-8'
		>
			{children}
		</SwipeToStep>
	);
}

// Where a prediction sits in the room's run of questions: its number in the
// series, or when it was made.
function predictionOrder(prediction: Prediction) {
	return (
		prediction.seriesPredictionNumber ??
		prediction.series_prediction_number ??
		Date.parse(prediction.created_at ?? "")
	) || 0;
}

function LoadedPrediction({
	prediction,
	direction,
	onDeadline,
}: Readonly<{ prediction: Prediction; direction: StepDirection; onDeadline: () => void }>) {
	const { room } = useRoomContext();
	const { can } = useRoomRole(room);
	const { data: player } = usePlayer();
	const { data: bets = [], isPending: isBetsLoading } = useBets(
		room.id,
		prediction.id,
	);
	const { wallet } = useSeriesWallet(room.id, prediction.seriesId ?? null);
	useRoomBetRealtime(room.id, prediction.id);

	const [sheetOptionId, setSheetOptionId] = useState<string | null>(null);
	const [isSheetOpen, setIsSheetOpen] = useState(false);
	const [isRevealOpen, setIsRevealOpen] = useState(false);
	const [profileId, setProfileId] = useState<string | null>(null);
	const [isTalkOpen, setIsTalkOpen] = useState(false);
	const { data: talk } = usePredictionTalk(room.id, prediction.id);
	const { mutate: react } = useSetReaction(room.id, prediction.id);
	const phrasesLeft = talk
		? Math.max(0, talk.post_limit - talk.my_post_count)
		: 0;
	// One squawk per stage: once it's used, when the next one opens.
	const talkHint =
		phrasesLeft > 0 || !talk
			? `${phrasesLeft} left`
			: talk.stage === "open"
				? "Next at lock"
				: talk.stage === "locked"
					? "Next at result"
					: "0 left";

	// While picks are open the bets hold only your own pick, so the pool and
	// pick count come from the server and the split stays hidden.
	const { options, pool, picks } = useTally(room.id, prediction, bets);
	const labelOf = (optionId: string | null | undefined) =>
		options.find((tally) => tally.option.id === optionId)?.option.label ??
		"";
	const myBet = bets.find((bet) => bet.player_id === player?.id) ?? null;
	const nameOf = (playerId: string) => {
		if (player?.id === playerId) return player.username;
		return roomPlayerName(room, playerId) ?? "Unknown";
	};
	const status = prediction.status;
	const winnerLabel = labelOf(prediction.winning_option_id) || null;

	const openSheet = (optionId: string) => {
		setSheetOptionId(optionId);
		setIsSheetOpen(true);
	};

	// An event pack question with a result: the match it came from, once
	// Crow has confirmed it, for the card under the result and the share card.
	const hasMatch =
		!!prediction.fixture_question_id &&
		(status === "revealed" || status === "no_result");
	const { data: match } = usePredictionMatchResult(room.id, prediction.id, hasMatch);
	const matchLine = match ? (summarizeMatch(match)?.shareLine ?? null) : null;

	const resultCard: ResultCardData | null =
		status === "revealed" && prediction.winning_option_id && !isBetsLoading
			? {
					roomName: room.name,
					roomCode: room.code,
					host: "",
					seriesTitle: prediction.seriesTitle ?? null,
					predictionNumber: prediction.seriesPredictionNumber ?? null,
					question: prediction.title,
					matchLine,
					winner: winnerLabel ?? "",
					calledIt: bets.filter(
						(bet) => bet.option_id === prediction.winning_option_id,
					).length,
					participants: bets.length,
					playerName: player?.username ?? "",
					options: options.map((tally) => ({
						label: tally.option.label,
						pool: tally.points,
						isWinner:
							tally.option.id === prediction.winning_option_id,
						isMine: tally.option.id === myBet?.option_id,
					})),
					call: myBet
						? {
								pick: labelOf(myBet.option_id),
								stake: myBet.amount,
								net: (myBet.payout ?? 0) - myBet.amount,
							}
						: null,
				}
			: null;

	// Offline the screen is read-only: what's saved, no picks or posts.
	const online = useOnline();
	const isDesktop = useIsDesktop();
	const isOpen = status === "draft";
	// Who's in (and in what order), for the face-down cards and the flip.
	const { data: pickers } = usePickers(
		room.id,
		[prediction.id],
		status === "draft" || status === "locked",
	);
	const pickerIds = pickers?.map((picker) => picker.player_id);
	const showRevealBar = status === "locked" && can.resolve;
	const showBetBar = isOpen && !!player;
	// Everyone else gets "Say something" as the bar.
	// Scheduled: only organizers see it, nobody can bet or talk yet.
	const isScheduled = status === "scheduled";
	const showTalkBar = !showBetBar && !showRevealBar && !!player && !isScheduled;
	// The questions either side, for the swipe and the arrows by your thumb.
	const steps = usePredictionSteps(room.id, room.code, prediction);
	const sayButton = (
		<Button
			variant='outline'
			size='icon'
			className='size-12 shrink-0 rounded-full'
			aria-label={`Say something, ${talkHint}`}
			onClick={() => setIsTalkOpen(true)}
			disabled={!talk || !online}
		>
			<MessageCircleIcon />
		</Button>
	);

	const roomTalk = !isScheduled ? (
		<RoomTalk
			talk={talk}
			moments={{
				status,
				deadline: prediction.deadline,
				resolvedAt: prediction.resolved_at,
				winnerLabel,
			}}
			viewerId={player?.id ?? null}
			onReact={(reaction) => react(reaction)}
			readOnly={!online}
		/>
	) : null;

	// Desktop: a control pinned to the bottom of the main column. Phones: the
	// bar along the bottom of the screen.
	const actionBar =
		showBetBar || showRevealBar || showTalkBar ? (
			<div
				className={
					isDesktop
						? "sticky bottom-4 z-10 rounded-xl border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85"
						: "sticky bottom-0 z-10 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80"
				}
			>
				<div
					className={
						isDesktop
							? "flex w-full items-center gap-3 px-4 py-3"
							: "mx-auto flex w-full max-w-md items-center gap-3 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]"
					}
				>
					{showTalkBar ? (
						<>
						<button
							type='button'
							onClick={() => setIsTalkOpen(true)}
							disabled={!talk || !online}
							className='flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-full border bg-card px-4 text-left text-sm text-foreground/85 transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60'
						>
							<MessageCircleIcon
								className='size-4.5'
								aria-hidden
							/>
							<span className='min-w-0 flex-1 truncate'>Say something</span>
							<span className='shrink-0 text-xs whitespace-nowrap text-muted-foreground tabular-nums'>
								{talkHint}
							</span>
						</button>
						{/* Nothing left to pick here, so the arrows come down to the
						    thumb for scanning question after question. */}
						{isDesktop ? null : (
							<PredictionStepButtons
								previous={steps.previous}
								next={steps.next}
								roomCode={room.code}
							/>
						)}
						</>
					) : showRevealBar ? (
						<>
							{sayButton}
							<span className='min-w-0 flex-1 text-xs text-muted-foreground'>
								Waiting on you for the result
							</span>
							<Button
								variant='linear'
								size='lg'
								className='shrink-0'
								onClick={() => setIsRevealOpen(true)}
								disabled={!online}
							>
								Reveal result
							</Button>
						</>
					) : myBet ? (
						<>
							{sayButton}
							{/* The same filled panel as Your pick. min-w-0 lets it shrink, so
							    a long option name truncates instead of pushing "Change" off
							    the screen. */}
							<span className='flex min-w-0 flex-1 items-center gap-3 rounded-xl bg-secondary px-3 py-1.5 leading-tight'>
								<span className='min-w-0 flex-1'>
									<span className='block text-[11px] text-muted-foreground'>
										Your pick
									</span>
									<span
										className='block truncate text-sm font-semibold'
										title={labelOf(myBet.option_id)}
									>
										{labelOf(myBet.option_id)}
									</span>
								</span>
								<span className='shrink-0 text-sm font-semibold tabular-nums'>
									{formatPoints(myBet.amount)} pts
								</span>
							</span>
							<Button
								variant='outline'
								size='lg'
								className='shrink-0'
								onClick={() => openSheet(myBet.option_id)}
								disabled={!online}
							>
								Change
							</Button>
						</>
					) : (
						<>
							{sayButton}
							<div className='min-w-0 flex-1 text-xs'>
								<p className='flex-1 text-muted-foreground'>
									{online
										? "Tap an option to pick"
										: "You're offline · picks are paused"}
								</p>
								<p>
									<span className='font-semibold text-foreground tabular-nums'>
										{formatPoints(
											wallet?.available ?? 0,
										)}{" "}
										pts
									</span>{" "}
									free to use
								</p>
							</div>
						</>
					)}
				</div>
			</div>
		) : null;

	return (
		// Clipped sideways so sections stepping in don't widen the page for a
		// moment (clip, unlike hidden, keeps the sticky action bar working).
		<div className='flex min-h-[calc(100dvh-3.5rem)] flex-col overflow-x-clip'>
			{/* Desktop: the prediction on the left, Room talk on the right. */}
			<div
				className={
					isDesktop
						? "mx-auto grid w-full max-w-260 grid-cols-[minmax(0,1fr)_22rem] items-start gap-8 px-8 pt-6 pb-8"
						: "flex flex-1 flex-col"
				}
			>
				{/* Phones: swipe sideways to step to the next or previous question. */}
				<MainColumn isDesktop={isDesktop} steps={steps}>
					{/* The question, where it stands, and your stake in it, close together.
					    Each section steps in, a beat apart, when the question changes. */}
					<StepIn direction={direction} index={0} className='flex flex-col gap-4'>
						<PredictionHeading
							prediction={prediction}
							roomCode={room.code}
							nav={
								<PredictionStepper
									prediction={prediction}
									roomId={room.id}
									roomCode={room.code}
								/>
							}
							menu={
								<PredictionStaffMenu
									prediction={prediction}
									roomId={room.id}
									roomCode={room.code}
									can={can}
								/>
							}
						/>

						<PredictionStatusLine
							prediction={prediction}
							winnerLabel={winnerLabel}
							resolvedByName={
								prediction.resolved_by
									? nameOf(prediction.resolved_by)
									: prediction.revealed_by_crow
										? "Crow"
										: null
							}
							correctedByName={
								prediction.corrected_by
									? nameOf(prediction.corrected_by)
									: prediction.revealed_by_crow && prediction.corrected_at
										? "Crow"
										: null
							}
							onDeadline={onDeadline}
						/>

						{isScheduled ? (
							<p className='flex items-start gap-2.5 rounded-xl border border-dashed border-foreground/15 px-3.5 py-3 text-xs leading-relaxed text-muted-foreground'>
								<EyeOffIcon className='mt-px size-4 shrink-0' aria-hidden />
								Only the owner and hosts can see this until it goes live.
							</p>
						) : null}

						{player && !isBetsLoading ? (
							<YourCall
								prediction={prediction}
								bets={bets}
								myBet={myBet}
								viewerId={player.id}
								options={options}
								roomId={room.id}
								resultCard={resultCard}
							/>
						) : null}

						<MatchResultCard
							roomId={room.id}
							predictionId={prediction.id}
							enabled={hasMatch}
						/>
					</StepIn>

					<StepIn as='section' direction={direction} index={1}>
						<h2 className='mb-2.5 flex items-baseline justify-between gap-3 text-sm font-semibold'>
							{isOpen ? "Make your pick" : isScheduled ? "Options" : "The split"}
							<span className='text-xs font-normal text-muted-foreground tabular-nums'>
								{isScheduled
									? null
									: status === "revealed"
									? `${bets.filter((bet) => bet.option_id === prediction.winning_option_id).length} of ${picks} called it`
									: isOpen
									? null
									: `${formatPoints(pool)} pts from ${picks} ${picks === 1 ? "pick" : "picks"}`}
							</span>
						</h2>
						{isBetsLoading ? (
							<OptionsSkeleton count={options.length || 2} />
						) : (
							<OptionsBoard
								status={status}
								options={options}
								winningOptionId={prediction.winning_option_id}
								myOptionId={myBet?.option_id ?? null}
								selectedOptionId={
									isSheetOpen ? sheetOptionId : null
								}
								onPick={showBetBar && online ? openSheet : undefined}
							/>
						)}
					</StepIn>

					{isScheduled ? null : (
						<StepIn direction={direction} index={2}>
							{isBetsLoading ? (
								<PicksSkeleton />
							) : (
								<PicksList
									predictionId={prediction.id}
									pickerIds={pickerIds}
									status={status}
									bets={bets}
									pickCount={picks}
									options={options}
									winningOptionId={prediction.winning_option_id}
									viewerId={player?.id ?? null}
									nameOf={nameOf}
									onOpenPlayer={setProfileId}
								/>
							)}
						</StepIn>
					)}

					{isDesktop || !roomTalk ? null : (
						<StepIn direction={direction} index={3}>
							{roomTalk}
						</StepIn>
					)}
					{isDesktop ? actionBar : null}
				</MainColumn>
				{isDesktop && roomTalk ? (
					<aside aria-label='Room talk' className='sticky top-20 rounded-2xl border bg-card p-4'>
						{roomTalk}
					</aside>
				) : null}
			</div>

			{isDesktop ? null : actionBar}

			{showBetBar && player ? (
				<BetSheet
					open={isSheetOpen}
					onOpenChange={setIsSheetOpen}
					roomId={room.id}
					playerId={player.id}
					predictionId={prediction.id}
					seriesId={prediction.seriesId ?? null}
					optionId={sheetOptionId}
					optionLabel={labelOf(sheetOptionId)}
					myBet={myBet}
					myBetLabel={labelOf(myBet?.option_id)}
					available={wallet?.available ?? 0}
				/>
			) : null}

			{showRevealBar ? (
				<ResolvePredictionDrawer
					prediction={prediction}
					roomId={room.id}
					open={isRevealOpen}
					onOpenChange={setIsRevealOpen}
				/>
			) : null}

			{player && !isScheduled ? (
				<PhraseSheet
					open={isTalkOpen}
					onOpenChange={setIsTalkOpen}
					roomId={room.id}
					predictionId={prediction.id}
					talk={talk}
				/>
			) : null}

			<PlayerProfileDialog
				playerId={profileId}
				open={!!profileId}
				onOpenChange={(next) => !next && setProfileId(null)}
				roomId={room.id}
			/>
		</div>
	);
}

// Placeholders the size of what replaces them, so nothing jumps on load.
// An option card: label row, bar and points, inside py-3 and a border.
function OptionsSkeleton({ count }: Readonly<{ count: number }>) {
	return (
		<div className='flex flex-col gap-2'>
			{Array.from({ length: count }, (_, index) => (
				<Skeleton key={index} className='h-[5.5rem] w-full rounded-xl' />
			))}
		</div>
	);
}

// A section heading: the title on the left, its count on the right.
function SectionHeadingSkeleton({ title }: Readonly<{ title: string }>) {
	return (
		<div className='mb-2.5 flex h-5 items-center justify-between gap-3'>
			<Skeleton className={cn("h-3.5", title)} />
			<Skeleton className='h-3 w-28' />
		</div>
	);
}

// Picks while the bets load: the heading and one short panel.
function PicksSkeleton() {
	return (
		<div aria-hidden>
			<SectionHeadingSkeleton title='w-12' />
			<Skeleton className='h-16 w-full rounded-xl' />
		</div>
	);
}

// The whole page before the prediction arrives, laid out like it: the same
// shell, columns and gaps, the bottom bar on phones and Room talk beside it
// on desktop.
function PredictionViewSkeleton() {
	const isDesktop = useIsDesktop();

	const main = (
		<>
			<div className='flex flex-col gap-4'>
				<div>
					<div className='flex min-h-6 items-center justify-between gap-2'>
						<Skeleton className='h-3 w-36' />
						<Skeleton className='h-6 w-16 rounded-full' />
					</div>
					{/* Two lines of the 22px question at its line height. */}
					<div className='mt-1'>
						<div className='flex h-[1.9rem] items-center'>
							<Skeleton className='h-5 w-full' />
						</div>
						<div className='flex h-[1.9rem] items-center'>
							<Skeleton className='h-5 w-3/5' />
						</div>
					</div>
				</div>
				{/* The status strip: icon, two lines and the time. */}
				<Skeleton className='h-15 w-full rounded-xl' />
			</div>
			<div>
				<SectionHeadingSkeleton title='w-28' />
				<OptionsSkeleton count={2} />
			</div>
			<PicksSkeleton />
		</>
	);

	return (
		<div className='flex min-h-[calc(100dvh-3.5rem)] flex-col' aria-busy='true' aria-label='Loading question'>
			{isDesktop ? (
				<div className='mx-auto grid w-full max-w-260 grid-cols-[minmax(0,1fr)_22rem] items-start gap-8 px-8 pt-6 pb-8'>
					<div className='flex min-w-0 flex-col gap-7' aria-hidden>
						{main}
					</div>
					<Skeleton className='h-64 rounded-2xl' />
				</div>
			) : (
				<>
					<div className='mx-auto flex w-full max-w-md flex-1 flex-col gap-7 px-4 pt-4 pb-8' aria-hidden>
						{main}
					</div>
					<div className='sticky bottom-0 border-t bg-background' aria-hidden>
						<div className='mx-auto flex w-full max-w-md items-center gap-3 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]'>
							<Skeleton className='size-12 shrink-0 rounded-full' />
							<Skeleton className='h-12 flex-1 rounded-full' />
						</div>
					</div>
				</>
			)}
		</div>
	);
}
