import { useEffect, useRef } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronLeftIcon } from "lucide-react";
import { Button } from "@/shared/ui";
import { ThemePicker } from "@/features/preferences/components/ThemePicker";
import { NotificationSettings } from "@/features/preferences/components/NotificationSettings";
import { EffectsSettings } from "@/features/preferences/components/EffectsSettings";

// Settings: the theme, effects and notifications. Reached from Home's account
// menu and a room's menu (which opens it on that room's notifications:
// /settings?room=CODE#notifications).
export default function SettingsPage() {
	const navigate = useNavigate();
	const { hash } = useLocation();
	const [searchParams] = useSearchParams();
	const notificationsRef = useRef<HTMLElement>(null);

	useEffect(() => {
		if (hash === "#notifications") {
			notificationsRef.current?.scrollIntoView({ block: "start" });
		}
	}, [hash]);

	const handleBack = () => {
		if (globalThis.history.length > 1) {
			navigate(-1);
			return;
		}
		navigate("/", { replace: true });
	};

	return (
		<div className='min-h-dvh'>
			<header className='p-4'>
				<Button
					variant='ghost'
					size='icon'
					className='rounded-lg'
					onClick={handleBack}
					aria-label='Back'
				>
					<ChevronLeftIcon />
				</Button>
			</header>

			<main className='mx-auto flex w-full max-w-md flex-col gap-10 px-4 pb-16 md:max-w-2xl'>
				<h1 className='text-3xl font-bold tracking-tight'>Settings</h1>

				<section aria-labelledby='appearance' className='space-y-4'>
					<div>
						<h2 id='appearance' className='text-xl font-semibold'>
							Theme
						</h2>
						<p className='text-sm text-muted-foreground'>
							Your theme follows you to every device you sign in on.
						</p>
					</div>
					<ThemePicker />
				</section>

				<section aria-labelledby='effects' className='space-y-4'>
					<div>
						<h2 id='effects' className='text-xl font-semibold'>
							Effects
						</h2>
						<p className='text-sm text-muted-foreground'>
							Saved on this device.
						</p>
					</div>
					<EffectsSettings />
				</section>

				<section
					ref={notificationsRef}
					id='notifications'
					aria-labelledby='notifications-heading'
					className='scroll-mt-4 space-y-4'
				>
					<h2 id='notifications-heading' className='text-xl font-semibold'>
						Notifications
					</h2>
					<NotificationSettings initialRoomCode={searchParams.get("room")} />
				</section>
			</main>
		</div>
	);
}
