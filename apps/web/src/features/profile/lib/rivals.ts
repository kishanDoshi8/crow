import type { Rival } from "@/shared/lib/api";

// Your nemesis: the player who's out-called you most, head to head. It takes
// at least four questions that split you and a gap of two, so one bad week
// doesn't hand out the title. Ties go to the bigger gap, then more meetings.
export function findNemesis(rivals: readonly Rival[]): Rival | null {
	let best: Rival | null = null;
	for (const rival of rivals) {
		const gap = rival.them - rival.you;
		if (rival.you + rival.them < 4 || gap < 2) continue;
		if (
			!best ||
			gap > best.them - best.you ||
			(gap === best.them - best.you && rival.questions > best.questions)
		) {
			best = rival;
		}
	}
	return best;
}

export type RecordTone = "ahead" | "behind" | "level";

export function recordTone(you: number, them: number): RecordTone {
	if (you > them) return "ahead";
	if (you < them) return "behind";
	return "level";
}

// "7–4", yours first.
export function recordLabel(you: number, them: number) {
	return `${you}–${them}`;
}

// The rivals worth showing: your nemesis first, then the people you've met
// most.
export function topRivals(rivals: readonly Rival[], count = 3) {
	const nemesis = findNemesis(rivals);
	const met = rivals.filter((rival) => rival.questions > 0);
	const rest = met.filter((rival) => rival.player_id !== nemesis?.player_id);
	return { nemesis, rivals: [...(nemesis ? [nemesis] : []), ...rest].slice(0, count) };
}
