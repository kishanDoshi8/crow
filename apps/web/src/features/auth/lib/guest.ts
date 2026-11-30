// Signing a guest out (or switching to another account) loses everything
// they played: there's no account to sign back in to. Asks first; true when
// they still want to.
export function confirmLeavingGuest(action: "sign out" | "switch" = "sign out") {
	const leaving = action === "switch" ? "switch accounts" : "sign out";
	return globalThis.confirm(
		`You're playing as a guest. If you ${leaving} now, your picks and points can't be brought back. Save your account first to keep them.\n\n${action === "switch" ? "Switch accounts" : "Sign out"} anyway?`,
	);
}

// What to say when starting as a guest fails, without the server's wording.
export function guestErrorMessage(error: unknown) {
	const status = (error as { status?: number } | null)?.status;
	return status === 429
		? "Too many new guests from here just now. Wait a little, or sign in."
		: "Couldn't start playing as a guest. Try again.";
}
