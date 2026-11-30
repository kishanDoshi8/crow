import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { GoogleButton, GuestButton } from "@/features/auth";
import {
	Button,
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerHeader,
	DrawerTitle,
} from "@/shared/ui";
import { savePostAuthRedirect } from "@/shared/lib/postAuthRedirect";
import { cn } from "@/shared/lib/utils";

// Why someone looking around signed out is being asked to sign in, and
// where they land once they have.
export type SignInReason = {
	title: string;
	description: string;
	// A path in the app, e.g. the room or the question they tapped.
	redirectTo: string;
	// Offer to play as a guest, without an account (the room welcomes guests).
	guest?: boolean;
};

// Playing as a guest first where it's offered, then Google, then email,
// then a way to make an account.
export function SignInOptions({
	className,
	guest = false,
}: Readonly<{ className?: string; guest?: boolean }>) {
	const [error, setError] = useState<string | null>(null);
	return (
		<div className={cn("flex flex-col gap-3", className)}>
			{guest ? (
				<>
					<GuestButton onError={setError} />
					<p className='-mt-1 text-center text-xs text-muted-foreground'>
						No account needed. Save one later to keep your picks.
					</p>
					<div className='flex items-center gap-3 text-xs text-muted-foreground'>
						<span className='h-px flex-1 bg-border' />
						or sign in
						<span className='h-px flex-1 bg-border' />
					</div>
				</>
			) : null}
			<GoogleButton onError={setError} />
			<Button asChild variant='outline' size='lg' className='w-full'>
				<Link to='/login'>Sign in with email</Link>
			</Button>
			{error ? (
				<p className='text-sm text-destructive' role='alert'>
					{error}
				</p>
			) : null}
			<p className='text-center text-sm text-muted-foreground'>
				New to Crow?{" "}
				<Link to='/signup' className='text-accent hover:underline'>
					Create an account
				</Link>
			</p>
		</div>
	);
}

// The sheet every action opens for a signed-out visitor: picking, joining,
// tapping a player. Opening it remembers where to come back to, so signing
// in (Google included) lands them there.
export function SignInPrompt({
	reason,
	onClose,
}: Readonly<{ reason: SignInReason | null; onClose: () => void }>) {
	// Keep the last reason while the sheet slides away, so its text stays put.
	const [shown, setShown] = useState<SignInReason | null>(reason);
	if (reason && reason !== shown) setShown(reason);

	useEffect(() => {
		if (reason) savePostAuthRedirect(reason.redirectTo);
	}, [reason]);

	return (
		<Drawer open={!!reason} onOpenChange={(open) => (open ? undefined : onClose())}>
			<DrawerContent className='mx-auto max-w-md'>
				<DrawerHeader className='text-left group-data-[vaul-drawer-direction=bottom]/drawer-content:text-left'>
					<DrawerTitle>{shown?.title}</DrawerTitle>
					<DrawerDescription>{shown?.description}</DrawerDescription>
				</DrawerHeader>
				<SignInOptions className='px-4 pb-6' guest={shown?.guest} />
			</DrawerContent>
		</Drawer>
	);
}
