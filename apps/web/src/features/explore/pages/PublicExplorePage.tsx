// Explore for visitors who aren't signed in: the public rooms, each opening
// read only. Reached from the landing page. Signed in, Explore is a tab on
// Home, so this sends them there.
import { useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/features/auth";
import { Loading } from "@/shared/ui";
import { PublicHeader } from "@/features/explore/components/PublicHeader";
import { PublicRoomList } from "@/features/explore/components/PublicRoomList";
import { SignInPrompt, type SignInReason } from "@/features/explore/components/SignInPrompt";

const SIGN_IN: SignInReason = {
	title: "Sign in to Crow",
	description: "Then join a room, or start your own.",
	redirectTo: "/?tab=explore",
};

export default function PublicExplorePage() {
	const { user, isLoading } = useAuth();
	const [reason, setReason] = useState<SignInReason | null>(null);

	if (isLoading) {
		return (
			<div className='flex h-dvh items-center justify-center'>
				<Loading className='size-10 text-primary' />
			</div>
		);
	}

	if (user) {
		return <Navigate to='/?tab=explore' replace />;
	}

	return (
		<div className='min-h-dvh bg-background'>
			<PublicHeader onSignIn={() => setReason(SIGN_IN)} />
			<main className='mx-auto flex w-full max-w-lg flex-col gap-6 px-4 pt-6 pb-10 lg:max-w-2xl'>
				<header className='flex flex-col gap-1.5'>
					<h1 className='text-[1.75rem] font-bold leading-[1.15] tracking-[-0.02em]'>
						See what rooms are playing
					</h1>
					<p className='max-w-[60ch] text-sm text-muted-foreground'>
						Groups of friends predicting the things they watch. Look inside any room.
						Some let you play as a guest; others need an account.
					</p>
				</header>
				<PublicRoomList />
			</main>
			<SignInPrompt reason={reason} onClose={() => setReason(null)} />
		</div>
	);
}
