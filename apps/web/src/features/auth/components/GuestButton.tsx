import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { peekPostAuthRedirect } from "@/shared/lib/postAuthRedirect";
import { useAuth } from "@/features/auth/context/AuthContext";
import { guestErrorMessage } from "@/features/auth/lib/guest";
import { Button, Spinner } from "@/shared/ui";
import { cn } from "@/shared/lib/utils";

// Starts playing without an account, then goes on to wherever they were
// heading (saved first with savePostAuthRedirect). The room pages ask a new
// guest to pick a name on the way.
export function GuestButton({
	className,
	onError,
}: Readonly<{ className?: string; onError: (message: string) => void }>) {
	const { playAsGuest } = useAuth();
	const navigate = useNavigate();
	const [isStarting, setIsStarting] = useState(false);

	const handleClick = async () => {
		setIsStarting(true);
		try {
			await playAsGuest();
			// Peek, don't take: the name step takes it once the guest has a name.
			navigate(peekPostAuthRedirect() ?? "/", { replace: true });
		} catch (error) {
			setIsStarting(false);
			onError(guestErrorMessage(error));
		}
	};

	return (
		<Button
			type='button'
			variant='linear'
			size='lg'
			className={cn("w-full", className)}
			onClick={() => void handleClick()}
			disabled={isStarting}
		>
			{isStarting ? <Spinner /> : null}
			Play as a guest
		</Button>
	);
}
