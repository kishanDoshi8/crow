import { CheckIcon } from "lucide-react";
import { toast } from "sonner";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerHeader,
	DrawerTitle,
	Spinner,
} from "@/shared/ui";
import { cn } from "@/shared/lib/utils";
import { useOnline } from "@/shared/lib/offline";
import { usePostPhrase } from "../hooks";
import type { PredictionTalk, TalkPhrase, TalkStage } from "../types";

type Props = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	roomId: string;
	predictionId: string;
	talk: PredictionTalk | undefined;
};

const GROUP_TITLE = {
	called_alone: "You called it alone",
	winner: "You called it",
	loser: "You missed it",
	alone: "On your own",
	crowd: "With the crowd",
	sideline: "No pick on this one",
	any: "Anyone",
} as const satisfies Record<TalkPhrase["audience"], string>;

// One squawk per stage: what this one is, and what's still to come.
const THIS_SQUAWK: Record<TalkStage, string> = {
	open: "Tap one to squawk. You get one now, one once picks lock and one at the result.",
	locked: "Tap one to squawk. You get another once it's settled.",
	result: "Tap one to squawk.",
	void: "Tap one to squawk.",
};

// When the next squawk opens up, once this stage's is used.
const NEXT_SQUAWK: Record<TalkStage, string> = {
	open: "You've had your say for now. Another once picks lock.",
	locked: "You've had your say for now. Another once it's settled.",
	result: "You've had your say on this one.",
	void: "You've had your say on this one.",
};

// "Say something": the preset phrases for where the prediction is, one tap
// to post, one per stage (while picks are open, once they lock, at the
// result). Phrases for where you stand come first, in the server's order.
export function PhraseSheet({ open, onOpenChange, roomId, predictionId, talk }: Readonly<Props>) {
	const { mutate: post, isPending, variables } = usePostPhrase(roomId, predictionId);
	const online = useOnline();
	const left = talk ? Math.max(0, talk.post_limit - talk.my_post_count) : 0;
	const groups = groupPhrases(talk?.phrases ?? []);

	const handlePost = (phrase: TalkPhrase) => {
		post(phrase.id, {
			onSuccess: () => onOpenChange(false),
			onError: (error) => {
				// Someone squawked from another tab or device first: not worth
				// a retry.
				if (error.message.includes("had your say")) {
					toast("You've had your say for now.", { position: "top-center" });
					return;
				}
				toast.error("Couldn't squawk that. Try again.", {
					description: error.message,
					position: "top-center",
				});
			},
		});
	};

	return (
		<Drawer open={open} onOpenChange={onOpenChange}>
			<DrawerContent className='mx-auto sm:max-w-md'>
				<DrawerHeader className='text-left group-data-[vaul-drawer-direction=bottom]/drawer-content:text-left'>
					<DrawerTitle>Say something</DrawerTitle>
					<DrawerDescription>
						{!online
							? "You're offline. You can squawk once you're back."
							: !talk
								? "Tap one to squawk."
								: left > 0
									? THIS_SQUAWK[talk.stage]
									: NEXT_SQUAWK[talk.stage]}
					</DrawerDescription>
				</DrawerHeader>
				<div className='flex flex-col gap-4 px-4 pb-2'>
					{groups.map(([audience, phrases]) => (
						<section key={audience}>
							<h3 className='mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground'>
								{GROUP_TITLE[audience]}
							</h3>
							<div className='grid grid-cols-2 gap-2'>
								{phrases.map((phrase) => {
									const posting = isPending && variables === phrase.id;
									return (
										<button
											key={phrase.id}
											type='button'
											onClick={() => handlePost(phrase)}
											disabled={phrase.posted || left === 0 || isPending || !online}
											className={cn(
												"flex min-h-12 items-center gap-2 rounded-xl border bg-background px-3.5 text-left text-[15px] font-semibold transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
												(phrase.posted || left === 0) && "opacity-45",
											)}
										>
											{posting ? <Spinner className='size-4' /> : null}
											<span className='min-w-0 flex-1'>{phrase.text}</span>
											{phrase.posted ? (
												<>
													<CheckIcon className='size-4 shrink-0 text-muted-foreground' aria-hidden />
													<span className='sr-only'>posted</span>
												</>
											) : null}
										</button>
									);
								})}
							</div>
						</section>
					))}
					{groups.length === 0 ? (
						<p className='text-sm text-muted-foreground'>No squawks for this stage yet.</p>
					) : null}
				</div>
				{talk?.stage === "open" || talk?.stage === "locked" ? (
					<p className='px-4 pt-2 pb-6 text-xs text-muted-foreground'>
						Before the result? Your squawk gets stamped: aged well or aged badly.
					</p>
				) : (
					<div className='pb-4' />
				)}
			</DrawerContent>
		</Drawer>
	);
}

// Grouped by audience in the server's order (where you stand first, then
// everyone's).
function groupPhrases(phrases: TalkPhrase[]) {
	const groups = new Map<TalkPhrase["audience"], TalkPhrase[]>();
	for (const phrase of phrases) {
		groups.set(phrase.audience, [...(groups.get(phrase.audience) ?? []), phrase]);
	}
	return [...groups.entries()];
}
