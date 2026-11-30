// Explore for visitors who aren't signed in: the public rooms, each opening
// read only. Reached from the landing page. Signed in, Explore is a tab on
// Home, so this sends them there.
import { useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/features/auth";
import { ExploreRooms } from "@/features/rooms";
import { Loading } from "@/shared/ui";
import { PublicHeader } from "@/features/explore/components/PublicHeader";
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
			<main className='mx-auto flex w-full max-w-lg flex-col gap-4 px-4 pt-5 pb-10 lg:max-w-2xl'>
				<div>
					<h1 className='text-2xl font-semibold tracking-tight'>Public rooms</h1>
					<p className='mt-1 text-sm text-muted-foreground'>
						Look inside any of them. You'll need an account to join or pick.
					</p>
				</div>
				<ExploreRooms signedOut />
			</main>
			<SignInPrompt reason={reason} onClose={() => setReason(null)} />
		</div>
	);
}
