import { useRef, type ReactNode, type TouchEvent } from "react";
import { animate, m, useMotionValue, useReducedMotion } from "framer-motion";
import { haptic } from "@/shared/lib/effects";
import { cn } from "@/shared/lib/utils";
import type { StepWay } from "./PredictionStepper";

// Swipes that start this close to a side are the phone's own Back gesture.
const EDGE = 24;
// How far a finger moves before we decide which way it's going.
const DECIDE = 10;
// A swipe is sideways only when it's clearly more across than down.
const SIDEWAYS = 1.5;
// Far enough to step, or a quicker flick past FLICK_DISTANCE.
const COMMIT = 80;
const FLICK_DISTANCE = 40;
const FLICK_SPEED = 0.5; // px per ms
// The page leans a little after the finger, less when there's nowhere to go.
const FOLLOW = 0.3;
const FOLLOW_AT_END = 0.08;

type Gesture = {
	startX: number;
	startY: number;
	axis: "x" | "y" | null;
	lastX: number;
	lastTime: number;
	speed: number;
};

// Swipe left for the next question, right for the one before. Vertical
// scrolling is left to the browser; only a clearly sideways swipe counts.
export function SwipeToStep({
	canPrevious,
	canNext,
	onStep,
	className,
	children,
}: Readonly<{
	canPrevious: boolean;
	canNext: boolean;
	onStep: (way: StepWay) => boolean;
	className?: string;
	children: ReactNode;
}>) {
	const x = useMotionValue(0);
	const reduceMotion = useReducedMotion();
	const gesture = useRef<Gesture | null>(null);

	const settle = () => {
		if (x.get() !== 0) animate(x, 0, { type: "spring", stiffness: 500, damping: 40 });
	};

	const onTouchStart = (event: TouchEvent) => {
		gesture.current = null;
		if (event.touches.length !== 1) return;
		const touch = event.touches[0];
		if (touch.clientX < EDGE || touch.clientX > window.innerWidth - EDGE) return;
		const target = event.target as Element | null;
		// Touches in a drawer or dialog opened from the page (a portal) still
		// reach this handler through React; only the page itself swipes.
		if (!(target instanceof Node) || !event.currentTarget.contains(target)) return;
		if (target.closest?.("input, textarea, select, [role='slider'], [data-no-swipe]")) return;
		gesture.current = {
			startX: touch.clientX,
			startY: touch.clientY,
			axis: null,
			lastX: touch.clientX,
			lastTime: event.timeStamp,
			speed: 0,
		};
	};

	const onTouchMove = (event: TouchEvent) => {
		const current = gesture.current;
		if (!current || event.touches.length !== 1) return;
		const touch = event.touches[0];
		const dx = touch.clientX - current.startX;
		const dy = touch.clientY - current.startY;
		if (!current.axis) {
			if (Math.max(Math.abs(dx), Math.abs(dy)) < DECIDE) return;
			current.axis = Math.abs(dx) > Math.abs(dy) * SIDEWAYS ? "x" : "y";
		}
		if (current.axis !== "x") return;

		const elapsed = event.timeStamp - current.lastTime;
		if (elapsed > 0) {
			// Smoothed, so one jittery frame doesn't decide a flick.
			const instant = (touch.clientX - current.lastX) / elapsed;
			current.speed = current.speed * 0.4 + instant * 0.6;
		}
		current.lastX = touch.clientX;
		current.lastTime = event.timeStamp;

		if (reduceMotion) return;
		const canGo = dx < 0 ? canNext : canPrevious;
		x.set(dx * (canGo ? FOLLOW : FOLLOW_AT_END));
	};

	const onTouchEnd = () => {
		const current = gesture.current;
		gesture.current = null;
		if (!current || current.axis !== "x") return settle();

		const dx = current.lastX - current.startX;
		const flicked =
			Math.abs(dx) >= FLICK_DISTANCE &&
			Math.abs(current.speed) >= FLICK_SPEED &&
			Math.sign(current.speed) === Math.sign(dx);
		if (Math.abs(dx) >= COMMIT || flicked) {
			// The page swaps out from where it leans; the next one steps in.
			if (onStep(dx < 0 ? "next" : "previous")) {
				haptic("tap");
				return;
			}
		}
		settle();
	};

	const onTouchCancel = () => {
		gesture.current = null;
		settle();
	};

	return (
		<m.div
			style={{ x }}
			// The browser keeps vertical scrolling and pinch zoom; sideways is ours.
			className={cn("touch-pan-y touch-pinch-zoom", className)}
			onTouchStart={onTouchStart}
			onTouchMove={onTouchMove}
			onTouchEnd={onTouchEnd}
			onTouchCancel={onTouchCancel}
		>
			{children}
		</m.div>
	);
}
