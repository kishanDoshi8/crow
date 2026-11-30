import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/context/AuthContext";
import { GoogleButton, OrDivider } from "@/features/auth/components/GoogleButton";
import { confirmLeavingGuest } from "@/features/auth/lib/guest";
import { savePostAuthRedirect } from "@/shared/lib/postAuthRedirect";
import {
	Button,
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerHeader,
	DrawerTitle,
	Input,
	Spinner,
} from "@/shared/ui";
import { cn } from "@/shared/lib/utils";

// A guest's picks live in this browser until they save the account. Saving
// links Google or an email to the same user, so nothing they played changes.
function emailErrorMessage(error: unknown) {
	const { code, status } = (error ?? {}) as { code?: string; status?: number };
	if (code === "email_exists" || code === "user_already_exists") {
		return "That email already has a Crow account. Use another email, or sign in to that account.";
	}
	if (status === 429) return "Too many emails just now. Wait a few minutes and try again.";
	if (code === "email_address_invalid" || code === "validation_failed") {
		return "That email doesn't look right. Check it and try again.";
	}
	return "Couldn't save your account. Try again.";
}

export function SaveAccountSheet({
	open,
	onOpenChange,
}: Readonly<{ open: boolean; onOpenChange: (open: boolean) => void }>) {
	const { saveWithEmail, signOut } = useAuth();
	const navigate = useNavigate();
	const [email, setEmail] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [isSaving, setIsSaving] = useState(false);
	const [sentTo, setSentTo] = useState<string | null>(null);

	// Google comes back to /auth/callback: return to this page after.
	const rememberHere = () =>
		savePostAuthRedirect(`${globalThis.location.pathname}${globalThis.location.search}`);

	const handleEmail = async (event: FormEvent) => {
		event.preventDefault();
		setError(null);
		setIsSaving(true);
		try {
			await saveWithEmail(email.trim());
			setSentTo(email.trim());
		} catch (saveError) {
			setError(emailErrorMessage(saveError));
		} finally {
			setIsSaving(false);
		}
	};

	const handleOtherAccount = async () => {
		if (!confirmLeavingGuest("switch")) return;
		try {
			await signOut();
			navigate("/login", { replace: true });
		} catch {
			toast.error("Couldn't sign out. Try again.", { position: "top-center" });
		}
	};

	return (
		<Drawer open={open} onOpenChange={onOpenChange}>
			<DrawerContent className='mx-auto max-w-md'>
				<DrawerHeader className='text-left group-data-[vaul-drawer-direction=bottom]/drawer-content:text-left'>
					<DrawerTitle>Save your account</DrawerTitle>
					<DrawerDescription>
						Keep your name, picks and points, and play on any device. Nothing you've
						played changes.
					</DrawerDescription>
				</DrawerHeader>
				<div className='flex flex-col gap-3 px-4 pb-6'>
					{sentTo ? (
						<p className='rounded-xl border bg-card p-3.5 text-sm' role='status'>
							We sent a link to <span className='font-semibold'>{sentTo}</span>. Open it
							on this device to finish saving, and set a password.
						</p>
					) : (
						<>
							<div onClickCapture={rememberHere}>
								<GoogleButton mode='link' label='Save with Google' onError={setError} />
							</div>
							<OrDivider />
							<form onSubmit={(event) => void handleEmail(event)} className='flex flex-col gap-3'>
								<Input
									type='email'
									placeholder='you@example.com'
									aria-label='Email'
									autoComplete='email'
									value={email}
									onChange={(event) => setEmail(event.target.value)}
									required
									disabled={isSaving}
								/>
								<Button type='submit' variant='outline' size='lg' disabled={isSaving}>
									{isSaving ? <Spinner /> : null}
									Save with email
								</Button>
							</form>
						</>
					)}
					{error ? (
						<p className='text-sm text-destructive' role='alert'>
							{error}
						</p>
					) : null}
					<button
						type='button'
						onClick={() => void handleOtherAccount()}
						className='self-center text-sm text-muted-foreground underline-offset-4 hover:underline'
					>
						Sign in to a different account
					</button>
				</div>
			</DrawerContent>
		</Drawer>
	);
}

// For guests only: a reminder to save, wherever their picks are. Renders
// nothing for everyone else, so their screens don't change.
export function SaveAccountCard({ className }: Readonly<{ className?: string }>) {
	const { isGuest } = useAuth();
	const [open, setOpen] = useState(false);
	if (!isGuest) return null;

	return (
		<>
			<div
				className={cn(
					"flex items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/5 p-3.5",
					className,
				)}
			>
				<span className='min-w-0'>
					<span className='block text-sm font-semibold'>You're playing as a guest</span>
					<span className='block text-xs text-muted-foreground'>
						Save your account so your picks aren't lost if you clear this browser or
						switch phones.
					</span>
				</span>
				<Button size='sm' variant='outline' className='shrink-0' onClick={() => setOpen(true)}>
					Save
				</Button>
			</div>
			<SaveAccountSheet open={open} onOpenChange={setOpen} />
		</>
	);
}
