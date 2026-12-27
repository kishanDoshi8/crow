import { usePickers } from "@/features/predictions/hooks/bet";
import { initials } from "@/features/predictions/lib/predictionView";
import { roomPlayerName } from "@/features/rooms/lib/memberNames";
import { useRoomContext } from "@/shared/lib/roomContext";
import { cn } from "@/shared/lib/utils";

const SHOWN = 4;

// Who's in on an open question, as overlapping initials: the first few to
// pick, then "+3". Names only; what they picked stays hidden until lock.
export function WhosIn({
	names,
	meIndex = -1,
	className,
}: Readonly<{ names: string[]; meIndex?: number; className?: string }>) {
	if (names.length === 0) return <span className={cn("text-muted-foreground", className)}>Nobody yet</span>;
	const shown = names.slice(0, SHOWN);
	const more = names.length - shown.length;

	return (
		<span
			className={cn("flex items-center", className)}
			aria-label={`${names.length} in: ${names.map((name, index) => (index === meIndex ? "You" : name)).join(", ")}`}
			role='img'
		>
			<span className='flex -space-x-1.5'>
				{shown.map((name, index) => (
					<span
						key={`${name}-${index}`}
						className={cn(
							// Light mode needs a stronger fill: secondary all but vanishes on a card.
							"flex size-6 items-center justify-center rounded-full border-2 border-card bg-muted-foreground/15 text-[10px] font-semibold leading-none dark:bg-secondary",
							index === meIndex && "bg-card text-primary ring-[1.5px] ring-inset ring-primary dark:bg-card",
						)}
					>
						{initials(name)}
					</span>
				))}
			</span>
			{more > 0 ? <span className='ml-1.5 text-xs font-semibold tabular-nums'>+{more}</span> : null}
		</span>
	);
}

// Everyone in on some questions (each once, in the order they first
// picked), named, for the avatar stack. Undefined until it loads.
export function useWhosIn(roomId: string, predictionIds: string[], viewerId: string | undefined, enabled = true) {
	const { room } = useRoomContext();
	const { data } = usePickers(roomId, predictionIds, enabled);
	if (!data) return undefined;
	const ids = [...new Set(data.map((picker) => picker.player_id))];
	return {
		names: ids.map((id) => roomPlayerName(room, id) ?? "Player"),
		meIndex: viewerId ? ids.indexOf(viewerId) : -1,
	};
}
