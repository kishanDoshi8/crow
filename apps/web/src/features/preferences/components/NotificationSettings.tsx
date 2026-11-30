import { useState } from "react";
import { BellOffIcon } from "lucide-react";
import { toast } from "sonner";
import {
	Button,
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
	Skeleton,
	SkeletonList,
	ToggleGroup,
	ToggleGroupItem,
} from "@/shared/ui";
import { Switch } from "@/shared/ui/switch";
import { useNotificationPermission } from "@/shared/hooks/useNotificationPermission";
import type { PreferenceSettings, RoomPreferenceOverrides } from "@/shared/lib/api";
import {
	needsHomeScreenInstall,
	registerForPushNotifications,
} from "@/shared/lib/pushNotifications";
import {
	useGlobalPreferences,
	usePreferences,
	useResetRoomPreferences,
	useUpdateGlobalPreferences,
	useUpdateRoomPreferences,
} from "@/features/preferences/hooks/preferences";
import { NotificationPermissionBlockedDialog } from "@/features/predictions";
import { usePlayerRooms, useRoom, useRoomRole } from "@/features/rooms";
import { usePlayer } from "@/features/home";

type NotificationPreferenceKey =
	| "prediction_live"
	| "prediction_locked"
	| "deadline_1h"
	| "result_revealed"
	| "weekly_points_claim"
	| "result_needed";

const notificationLabels: Record<NotificationPreferenceKey, string> = {
	prediction_live: "Question goes live",
	prediction_locked: "Question locked",
	deadline_1h: "Picks close in 1 hour",
	result_revealed: "Result in",
	// One Monday push: the weekly standings and any top-up.
	weekly_points_claim: "Weekly recap",
	result_needed: "Result needed (hosts)",
};

const notificationKeys: NotificationPreferenceKey[] = [
	"prediction_live",
	"prediction_locked",
	"deadline_1h",
	"result_revealed",
	"weekly_points_claim",
];

// Only room staff get the "result needed" push.
const staffNotificationKeys: NotificationPreferenceKey[] = ["result_needed"];

const SETTING_ROW = "flex items-center justify-between gap-4 rounded-lg border bg-card p-3";

type Override = "default" | "on" | "off";
const toOverride = (value: boolean | null): Override => {
	if (value === null) return "default";
	return value ? "on" : "off";
};
const fromOverride = (value: Override): boolean | null => {
	if (value === "default") return null;
	return value === "on";
};

// Settings > Notifications: this device, the defaults for every room, and
// one room's own choices. `initialRoomCode` picks the room (the room menu
// passes its own).
export function NotificationSettings({
	initialRoomCode,
}: Readonly<{ initialRoomCode?: string | null }>) {
	return (
		<div className='flex flex-col gap-6'>
			<DeviceStatus />
			<DefaultSettings />
			<RoomSettings initialRoomCode={initialRoomCode} />
		</div>
	);
}

// Whether this device can get pushes, with the fix when it can't.
function DeviceStatus() {
	const [isBlockedDialogOpen, setIsBlockedDialogOpen] = useState(false);
	const [isRequestingPermission, setIsRequestingPermission] = useState(false);
	const { permission, requestPermission } = useNotificationPermission();
	const needsInstall = needsHomeScreenInstall();

	// Saves this device for pushes and says plainly whether it worked.
	const saveThisDevice = async (nextPermission: NotificationPermission) => {
		try {
			const result = await registerForPushNotifications(nextPermission);
			if (result === "subscribed") {
				toast.success("Notifications turned on.", {
					position: "top-center",
				});
			} else if (result === "needs-install") {
				toast.info("Add Crow to your Home Screen first.", {
					description: "On iPhone and iPad, notifications only work from the installed app.",
					duration: 8000,
					position: "top-center",
				});
			} else if (result === "unsupported") {
				toast.error("This browser can't receive notifications.", {
					position: "top-center",
				});
			} else if (result === "misconfigured") {
				toast.error("Couldn't turn on notifications right now.", {
					position: "top-center",
				});
			}
		} catch {
			toast.error("Couldn't turn on notifications for this device. Try again.", {
				duration: 6000,
				position: "top-center",
			});
		}
	};

	const handleEnable = async () => {
		if (permission === "denied") {
			setIsBlockedDialogOpen(true);
			return;
		}
		try {
			setIsRequestingPermission(true);
			const nextPermission = needsInstall ? permission : await requestPermission();
			if (nextPermission === "denied") {
				setIsBlockedDialogOpen(true);
				return;
			}
			await saveThisDevice(nextPermission);
		} finally {
			setIsRequestingPermission(false);
		}
	};

	const handleResync = async () => {
		setIsRequestingPermission(true);
		try {
			await saveThisDevice(permission);
		} finally {
			setIsRequestingPermission(false);
		}
	};

	let status: React.ReactNode;
	if (needsInstall) {
		status = (
			<div className='flex items-start gap-2 rounded-lg border border-accent/40 bg-accent/10 p-3 text-sm'>
				<BellOffIcon className='mt-0.5 size-4 shrink-0' />
				<p>
					On iPhone and iPad, notifications only work from the installed
					app. Tap Share, then Add to Home Screen, and open Crow from there.
				</p>
			</div>
		);
	} else if (permission === "granted") {
		status = (
			<div className='flex items-center justify-between gap-3 rounded-lg border p-3 text-sm'>
				<p className='text-muted-foreground'>
					Notifications are allowed on this device.
				</p>
				<Button
					size='sm'
					variant='outline'
					onClick={() => void handleResync()}
					disabled={isRequestingPermission}
				>
					Check again
				</Button>
			</div>
		);
	} else {
		status = (
			<div className='flex items-center justify-between gap-3 rounded-lg border border-accent/40 bg-accent/10 p-3'>
				<div className='flex items-start gap-2 text-sm'>
					<BellOffIcon className='mt-0.5 size-4 shrink-0' />
					<p>
						{permission === "denied"
							? "Notifications are blocked for this site in your browser."
							: "Notifications are off on this device."}
					</p>
				</div>
				<Button
					size='sm'
					onClick={() => void handleEnable()}
					disabled={isRequestingPermission}
				>
					{permission === "denied" ? "How to fix" : "Turn on"}
				</Button>
			</div>
		);
	}

	return (
		<>
			{status}
			<NotificationPermissionBlockedDialog
				open={isBlockedDialogOpen}
				onOpenChange={setIsBlockedDialogOpen}
			/>
		</>
	);
}

// What every room uses unless it says otherwise.
function DefaultSettings() {
	const { data: preferences, isPending } = useGlobalPreferences();
	const { mutate: updateGlobal, isPending: isSaving } = useUpdateGlobalPreferences();
	const keys = [...notificationKeys, ...staffNotificationKeys];

	const handleToggle = (key: NotificationPreferenceKey, checked: boolean) => {
		if (!preferences) return;
		const next: PreferenceSettings = {
			...preferences.global,
			[key]: checked,
			dark_mode: true,
		};
		updateGlobal(next, {
			onError: () => {
				toast.error("Couldn't save that setting. Try again.", {
					position: "top-center",
				});
			},
		});
	};

	return (
		<section className='space-y-3' aria-labelledby='notification-defaults'>
			<div>
				<h3 id='notification-defaults' className='font-semibold'>
					Every room
				</h3>
				<p className='text-sm text-muted-foreground'>
					Your defaults. A room can change any of them below.
				</p>
			</div>
			{isPending || !preferences ? (
				<SkeletonList
					count={keys.length}
					className='space-y-2'
					renderItem={() => (
						<div className={SETTING_ROW}>
							<Skeleton className='h-3.5 w-40' />
							<Skeleton className='h-6 w-11 rounded-full' />
						</div>
					)}
				/>
			) : (
				<div className='space-y-2'>
					{keys.map((key) => (
						<label key={key} className={SETTING_ROW}>
							<span className='text-sm'>{notificationLabels[key]}</span>
							<Switch
								checked={preferences.global[key]}
								onCheckedChange={(checked) => handleToggle(key, checked)}
								disabled={isSaving}
							/>
						</label>
					))}
				</div>
			)}
		</section>
	);
}

// One room's own choices: Default follows "Every room", or On/Off.
function RoomSettings({ initialRoomCode }: Readonly<{ initialRoomCode?: string | null }>) {
	const { data: player } = usePlayer();
	const { data: rooms = [], isPending: isRoomsPending } = usePlayerRooms(player?.id ?? "");
	const [pickedCode, setPickedCode] = useState<string | null>(null);
	const roomCode =
		pickedCode ??
		rooms.find((room) => room.code === initialRoomCode)?.code ??
		rooms[0]?.code;
	const { data: room } = useRoom(roomCode);
	const { can } = useRoomRole(room);
	const roomId = room?.id ?? "";
	const { data: preferences, isPending } = usePreferences(roomId);
	const { mutate: updateRoom, isPending: isUpdating } = useUpdateRoomPreferences(roomId);
	const { mutate: resetRoom, isPending: isResetting } = useResetRoomPreferences(roomId);
	const keys = can.resolve ? [...notificationKeys, ...staffNotificationKeys] : notificationKeys;
	const isBusy = isUpdating || isResetting;

	if (!isRoomsPending && rooms.length === 0) return null;

	const handleChange = (key: NotificationPreferenceKey, value: Override) => {
		if (!preferences) return;
		const next: RoomPreferenceOverrides = {
			...preferences.room_overrides,
			[key]: fromOverride(value),
		};
		updateRoom(next, {
			onError: () => {
				toast.error("Couldn't save this room's setting. Try again.", {
					position: "top-center",
				});
			},
		});
	};

	const handleReset = () => {
		resetRoom(undefined, {
			onError: () => {
				toast.error("Couldn't reset this room. Try again.", {
					position: "top-center",
				});
			},
		});
	};

	const hasOverrides =
		!!preferences && Object.values(preferences.room_overrides).some((value) => value !== null);

	return (
		<section className='space-y-3' aria-labelledby='notification-room'>
			<div>
				<h3 id='notification-room' className='font-semibold'>
					One room
				</h3>
				<p className='text-sm text-muted-foreground'>
					Turn something on or off for just this room.
				</p>
			</div>

			<Select
				value={roomCode ?? ""}
				onValueChange={setPickedCode}
				disabled={isRoomsPending}
			>
				<SelectTrigger className='w-full' aria-label='Room'>
					<SelectValue placeholder='Loading rooms…' />
				</SelectTrigger>
				<SelectContent>
					{rooms.map((option) => (
						<SelectItem key={option.code} value={option.code}>
							{option.name}
						</SelectItem>
					))}
				</SelectContent>
			</Select>

			{isPending || !preferences ? (
				<SkeletonList
					count={keys.length}
					className='space-y-2'
					renderItem={() => (
						<div className={SETTING_ROW}>
							<Skeleton className='h-3.5 w-32' />
							<Skeleton className='h-8 w-40' />
						</div>
					)}
				/>
			) : (
				<div className='space-y-2'>
					{keys.map((key) => (
						<div key={key} className={SETTING_ROW}>
							<div className='min-w-0'>
								<p className='text-sm'>{notificationLabels[key]}</p>
								<p className='text-xs text-muted-foreground'>
									{preferences.effective[key] ? "On" : "Off"} here
								</p>
							</div>
							<ToggleGroup
								type='single'
								variant='outline'
								size='sm'
								value={toOverride(preferences.room_overrides[key])}
								onValueChange={(next) => {
									if (next === "default" || next === "on" || next === "off") {
										handleChange(key, next);
									}
								}}
								disabled={isBusy}
								aria-label={notificationLabels[key]}
								className='shrink-0'
							>
								<ToggleGroupItem value='default'>Default</ToggleGroupItem>
								<ToggleGroupItem value='on'>On</ToggleGroupItem>
								<ToggleGroupItem value='off'>Off</ToggleGroupItem>
							</ToggleGroup>
						</div>
					))}
				</div>
			)}

			{hasOverrides ? (
				<Button variant='outline' onClick={handleReset} disabled={isBusy}>
					Use my defaults here
				</Button>
			) : null}
		</section>
	);
}
