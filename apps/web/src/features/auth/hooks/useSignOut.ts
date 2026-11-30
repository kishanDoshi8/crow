import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/context/AuthContext";
import { confirmLeavingGuest } from "@/features/auth/lib/guest";

// Signs out and goes to the login screen, or says it couldn't. A guest is
// asked first, since their picks go with the session.
export function useSignOut() {
	const navigate = useNavigate();
	const { signOut, isGuest } = useAuth();

	return async () => {
		// A guest has no account to come back to: ask before losing it.
		if (isGuest && !confirmLeavingGuest()) return;
		try {
			await signOut();
			navigate("/login", { replace: true });
		} catch (error) {
			toast.error("Couldn't sign out. Try again.", {
				description: error instanceof Error ? error.message : undefined,
				position: "top-center",
			});
		}
	};
}
