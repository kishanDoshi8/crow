// A public room, read only, for visitors who aren't signed in: its open
// questions, recent results and standings. Reached from the signed-out
// Explore list, and from a link to a public room opened while signed out.
// Every action (picking, joining, a player's name) asks them to sign in and
// brings them back here. Private and unknown rooms show only a sign-in
// screen, the same for both. Signed in, the room's own pages take over.
import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useAuth } from "@/features/auth";
import type { PublicRoom, PublicRoomQuestion } from "@/shared/lib/api";
import {
	Button,
	CrowTile,
	Loading,
	Skeleton,
} from "@/shared/ui";
import { peekPostAuthRedirect, savePostAuthRedirect } from "@/shared/lib/postAuthRedirect";
import { isRoomNotFound, usePublicRoom } from "@/features/explore/hooks/publicRoom";
import { PublicHeader } from "@/features/explore/components/PublicHeader";
import {
	PublicQuestionCard,
	PublicQuestionRow,
} from "@/features/explore/components/PublicQuestionCard";
import { RoomScoreboard } from "@/features/explore/components/RoomScoreboard";
import {
	SignInOptions,
	SignInPrompt,
	type SignInReason,
} from "@/features/explore/components/SignInPrompt";

const BACK = { to: "/explore", label: "Public rooms" };

export default function PublicRoomPage() {
	const { roomCode = "" } = useParams<{ roomCode: string }>();
	const code = roomCode.toUpperCase();
	const { user, isLoading: isAuthLoading } = useAuth();
	const { data, isPending, error, refetch, isRefetching } = usePublicRoom(
		code,
		!isAuthLoading && !user && roomCode === code,
	);
	const [reason, setReason] = useState<SignInReason | null>(null);

	// Codes are upper case; a link typed in lower case still works.
	if (roomCode !== code) {
		return <Navigate to={`/explore/${code}`} replace />;
	}

	if (isAuthLoading) {
		return (
			<div className='flex h-dvh items-center justify-center'>
				<Loading className='size-10 text-primary' />
			</div>
		);
	}

	// Signed in (or just started as a guest): on to where they were heading,
	// else the join page, which lets them in or straight through.
	if (user) {
		return <Navigate to={peekPostAuthRedirect() ?? `/rooms/${code}/join?ref=explore`} replace />;
	}

	if (error && isRoomNotFound(error)) {
		return <RoomSignInScreen code={code} />;
	}

	const signInToRoom: SignInReason = {
		title: "Sign in to Crow",
		description: "You'll come straight back here.",
		redirectTo: `/rooms/${code}`,
	};

	return (
		<div className='min-h-dvh bg-background'>
			<PublicHeader back={BACK} onSignIn={() => setReason(signInToRoom)} />
			<main className='mx-auto flex w-full max-w-lg flex-col gap-6 px-4 pt-5 pb-28 lg:max-w-2xl'>
				{error ? (
					<div className='flex flex-col items-center gap-3 py-12 text-center'>
						<p className='text-sm text-muted-foreground'>Couldn't load this room. Try again.</p>
						<Button variant='outline' onClick={() => void refetch()} disabled={isRefetching}>
							Try again
						</Button>
					</div>
				) : isPending ? (
					<PublicRoomSkeleton />
				) : (
					<PublicRoomView data={data} onSignIn={setReason} />
				)}
			</main>
			<SignInPrompt reason={reason} onClose={() => setReason(null)} />
		</div>
	);
}

function PublicRoomView({
	data,
	onSignIn,
}: Readonly<{ data: PublicRoom; onSignIn: (reason: SignInReason) => void }>) {
	const { room, questions } = data;
	const isFull = room.member_count >= room.member_limit;
	const asksFirst = room.join_policy === "request";
	const guest = room.guests_welcome;
	const pickLabel = guest ? (asksFirst ? "Ask to join" : "Call it") : "Sign in to pick";

	const join = () =>
		onSignIn({
			title: guest
				? asksFirst ? "Ask to join" : "Join this room"
				: asksFirst ? "Sign in to ask to join" : "Sign in to join this room",
			description: guest
				? asksFirst
					? "Play as a guest with just a name, or sign in. The hosts let each new player in."
					: "Play as a guest with just a name, or sign in."
				: asksFirst
					? "The hosts of this room let each new player in. Sign in and ask them."
					: "Sign in and you can join straight away.",
			redirectTo: `/rooms/${room.code}/join?ref=explore`,
			guest,
		});
	const pick = (question: PublicRoomQuestion) =>
		onSignIn({
			title: guest ? (asksFirst ? "Ask to join" : "Call it") : "Sign in to pick",
			description: guest
				? asksFirst
					? "Play as a guest with just a name or sign in, then ask to join. The hosts let each new player in."
					: "Play as a guest with just a name, or sign in. Then this one's yours to call."
				: asksFirst
					? "Picks are for players in this room. Sign in and ask to join, and the hosts will let you in."
					: "Picks are for players in this room. Sign in and join, and this one's yours to call.",
			redirectTo: `/rooms/${room.code}/predictions/${question.id}`,
			guest,
		});
	const player = (username: string) =>
		onSignIn({
			title: username,
			description: isFull
				? "Only players in this room can see how they play."
				: "Sign in and join the room to see how they play.",
			redirectTo: `/rooms/${room.code}`,
		});

	const open = questions.filter((question) => question.status === "draft");
	const locked = questions.filter((question) => question.status === "locked");
	const results = questions.filter(
		(question) => question.status !== "draft" && question.status !== "locked",
	);

	const joinLabel = guest
		? asksFirst
			? "Ask to join"
			: "Join this room"
		: asksFirst
			? "Sign in to ask to join"
			: "Sign in to join this room";

	return (
		<>
			<header className='flex flex-col gap-1.5'>
				<h1
					id='public-room-name'
					className='text-[1.75rem] font-bold leading-[1.15] tracking-[-0.02em] wrap-anywhere'
				>
					{room.name}
				</h1>
				{room.description ? (
					<p className='max-w-[60ch] text-sm text-muted-foreground'>{room.description}</p>
				) : null}
			</header>

			<RoomScoreboard data={data} onPlayer={player} />

			{questions.length === 0 ? (
				<p className='py-6 text-center text-sm text-muted-foreground'>
					Nothing to call yet. The hosts are cooking something up.
				</p>
			) : null}

			{open.length > 0 ? (
				<section aria-labelledby='open-now' className='flex flex-col gap-3'>
					<SectionTitle id='open-now' count={open.length} live>
						Open now
					</SectionTitle>
					<ul className='flex flex-col gap-3 lg:grid lg:grid-cols-2'>
						{open.map((question) => (
							<li key={question.id}>
								<PublicQuestionCard
									question={question}
									canJoin={!isFull}
									pickLabel={pickLabel}
									onPick={() => pick(question)}
								/>
							</li>
						))}
					</ul>
				</section>
			) : null}

			<QuestionRows id='locked' title='Waiting on results' questions={locked} />
			<QuestionRows id='finished' title='Recently finished' questions={results} />

			{/* The one thing to do here, always in reach. */}
			<div className='fixed inset-x-0 bottom-0 z-10 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur'>
				<div className='mx-auto flex w-full max-w-lg items-center gap-3 px-4 py-3 lg:max-w-2xl'>
					{isFull ? (
						<p className='w-full py-2 text-center text-sm text-muted-foreground'>
							This room is full.
						</p>
					) : (
						<Button variant='linear' size='lg' className='w-full' onClick={join}>
							{joinLabel}
						</Button>
					)}
				</div>
			</div>
		</>
	);
}

function SectionTitle({
	id,
	count,
	live = false,
	children,
}: Readonly<{ id: string; count: number; live?: boolean; children: string }>) {
	return (
		<h2 id={id} className='flex items-center gap-2 text-base font-semibold'>
			{live ? <span className='size-2 rounded-full bg-live' aria-hidden='true' /> : null}
			{children}
			<span className='text-sm font-normal text-muted-foreground tabular-nums'>{count}</span>
		</h2>
	);
}

// Locked and finished questions as one ruled panel of rows, not more cards.
function QuestionRows({
	id,
	title,
	questions,
}: Readonly<{ id: string; title: string; questions: PublicRoomQuestion[] }>) {
	if (questions.length === 0) return null;
	return (
		<section aria-labelledby={id} className='flex flex-col gap-3'>
			<SectionTitle id={id} count={questions.length}>
				{title}
			</SectionTitle>
			<ul className='divide-y overflow-hidden rounded-2xl border bg-card'>
				{questions.map((question) => (
					<li key={question.id}>
						<PublicQuestionRow question={question} />
					</li>
				))}
			</ul>
		</section>
	);
}

function PublicRoomSkeleton() {
	return (
		<div aria-hidden='true' className='flex flex-col gap-5'>
			<div className='flex flex-col gap-2'>
				<Skeleton className='h-3 w-20' />
				<Skeleton className='h-7 w-2/3' />
			</div>
			<Skeleton className='h-14 rounded-xl' />
			<Skeleton className='h-10 rounded-md' />
			<Skeleton className='h-9 rounded-lg' />
			{[0, 1].map((row) => (
				<Skeleton key={row} className='h-56 rounded-xl' />
			))}
		</div>
	);
}

// A private room, a closed one or a wrong code: the same screen for all
// three, so a code can't be used to find out whether a room exists. Signing
// in brings them back to the room, which lets a member or invitee straight in.
function RoomSignInScreen({ code }: Readonly<{ code: string }>) {
	const [reason, setReason] = useState<SignInReason | null>(null);

	useEffect(() => {
		savePostAuthRedirect(`/rooms/${code}`);
	}, [code]);

	return (
		<div className='min-h-dvh bg-background'>
			<PublicHeader
				back={BACK}
				onSignIn={() =>
					setReason({
						title: "Sign in to Crow",
						description: "You'll come straight back here.",
						redirectTo: `/rooms/${code}`,
					})
				}
			/>
			<main className='mx-auto flex w-full max-w-sm flex-col items-center gap-6 px-4 pt-10 pb-10 text-center'>
				<CrowTile size={56} />
				<div>
					<h1 className='text-xl font-semibold'>Sign in to see this room</h1>
					<p className='mt-1 text-sm text-muted-foreground'>
						Either it's private or the code isn't right. If you were invited, sign in and you'll go straight there.
					</p>
				</div>
				<SignInOptions className='w-full' />
				<Link to='/explore' className='text-sm text-accent hover:underline'>
					Look inside public rooms
				</Link>
			</main>
			<SignInPrompt reason={reason} onClose={() => setReason(null)} />
		</div>
	);
}
