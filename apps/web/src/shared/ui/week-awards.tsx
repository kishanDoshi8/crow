import { CrosshairIcon, FootprintsIcon, SunriseIcon, TrendingUpIcon, type LucideIcon } from "lucide-react";
import type { WeekAward, WeekAwardKey } from "@/shared/lib/api";

// Last week's awards in a series: their name, icon and one line on how
// they were earned. Used by the recap's awards card and the standings.
export const WEEK_AWARDS: Record<WeekAwardKey, { name: string; Icon: LucideIcon }> = {
	sharpshooter: { name: "Sharpshooter", Icon: CrosshairIcon },
	big_call: { name: "Biggest call", Icon: TrendingUpIcon },
	lone_wolf: { name: "Lone wolf", Icon: FootprintsIcon },
	early_bird: { name: "Early bird", Icon: SunriseIcon },
};

const times = (count: number) => (count === 1 ? "once" : `${count} times`);
// ×3 rather than ×3.0; ×2.5 stays.
const multiple = (value: number) => `×${Number.isInteger(value) ? value : value.toFixed(1)}`;

export function weekAwardLine({ award, detail }: Pick<WeekAward, "award" | "detail">) {
	switch (award) {
		case "sharpshooter":
			return `Called ${detail.called ?? 0} of ${detail.picks ?? 0}`;
		case "big_call":
			return [`${multiple(detail.multiple ?? 0)} call`, detail.label && `on ${detail.label}`]
				.filter(Boolean)
				.join(" ") + (detail.title ? `, ${detail.title}` : "");
		case "lone_wolf":
			return `Went it alone ${times(detail.count ?? 0)}`;
		case "early_bird":
			return `First to pick ${times(detail.count ?? 0)}`;
	}
}
