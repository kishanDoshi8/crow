import { m, useReducedMotion } from "framer-motion";
import { useMemo } from "react";
import { cn } from "@/shared/lib/utils";

type BurstProps = {
	/** How many pieces fly out. */
	count?: number;
	/** Theme colours as CSS values, e.g. "var(--win)". */
	colors?: string[];
	/** How far the pieces travel, in px. */
	spread?: number;
	/** Seconds before it goes off. */
	delay?: number;
	className?: string;
};

const DEFAULT_COLORS = ["var(--win)", "var(--accent)", "var(--primary)"];

type Piece = {
	x: number;
	y: number;
	fall: number;
	rotate: number;
	size: number;
	round: boolean;
	color: string;
	duration: number;
};

// A one-off confetti burst from the middle of its parent (which needs
// `relative`). Remount it (change its key) to fire again. Nothing shows with
// "reduce motion" on: the result itself still says what happened.
export function Burst({
	count = 36,
	colors = DEFAULT_COLORS,
	spread = 180,
	delay = 0,
	className,
}: Readonly<BurstProps>) {
	const reduceMotion = useReducedMotion();
	const pieces = useMemo<Piece[]>(
		() =>
			Array.from({ length: count }, (_, i) => {
				const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6;
				const distance = spread * (0.45 + Math.random() * 0.55);
				return {
					x: Math.cos(angle) * distance,
					y: Math.sin(angle) * distance * 0.8 - spread * 0.25,
					fall: spread * (0.35 + Math.random() * 0.4),
					rotate: (Math.random() - 0.5) * 720,
					size: 5 + Math.random() * 6,
					round: Math.random() > 0.5,
					color: colors[i % colors.length],
					duration: 1 + Math.random() * 0.6,
				};
			}),
		[count, colors, spread],
	);

	if (reduceMotion) return null;

	return (
		<span
			aria-hidden='true'
			className={cn(
				"pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible",
				className,
			)}
		>
			{pieces.map((piece, i) => (
				<m.span
					key={i}
					className={cn("absolute", piece.round ? "rounded-full" : "rounded-[2px]")}
					style={{
						width: piece.size,
						height: piece.round ? piece.size : piece.size * 0.45,
						backgroundColor: piece.color,
					}}
					initial={{ x: 0, y: 0, opacity: 1, scale: 0.4, rotate: 0 }}
					animate={{
						x: [0, piece.x, piece.x * 1.1],
						y: [0, piece.y, piece.y + piece.fall],
						opacity: [1, 1, 0],
						scale: [0.4, 1, 0.8],
						rotate: piece.rotate,
					}}
					transition={{
						duration: piece.duration,
						delay,
						times: [0, 0.35, 1],
						ease: ["easeOut", "easeIn"],
					}}
				/>
			))}
		</span>
	);
}
