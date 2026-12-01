import { initialsOf } from "@/shared/lib/utils";
import { useRoomContext } from "@/shared/lib/roomContext";
import { usePlayer } from "@/features/home";
import { useDecideJoinRequest } from "@/features/rooms/hooks/room";
import {
	useAllowRoomMemberBack,
	useManageQueue,
	useRemoveRoomMember,
	useSetMemberRole,
	useTransferOwnership,
} from "@/features/rooms/hooks/staff";
import { useRoomRole } from "@/features/rooms/hooks/useRoomRole";
import {
	ASSIGNABLE_ROLES,
	ROLE_INFO,
	roomRoleRank,
	type RoomRole,
} from "@/features/rooms/lib/roles";
import type { FormerMember, JoinRequest, RoomMember } from "@/features/rooms/types/types";
import {
	Avatar,
	AvatarFallback,
	Badge,
	Button,
	Checkbox,
	Drawer,
	DrawerClose,
	DrawerContent,
	DrawerDescription,
	DrawerFooter,
	DrawerHeader,
	DrawerTitle,
	Field,
	FieldContent,
	FieldDescription,
	FieldLabel,
	FieldTitle,
	RadioGroup,
	RadioGroupItem,
	Spinner,
} from "@/shared/ui";
import { ChevronRightIcon, CrownIcon, ShieldAlertIcon, UserMinusIcon, XIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

const DRAWER_CLASS =
	"mx-auto max-w-md";

// Everyone in the room and their role. The owner taps a member to change it.
export default function MembersPage() {
	const { room } = useRoomContext();
	const { data: player } = usePlayer();
	const { can } = useRoomRole(room);
	const [editing, setEditing] = useState<RoomMember | null>(null);

	const members = useMemo(
		() =>
			[...room.members].sort(
				(a, b) =>
					roomRoleRank(b.role) - roomRoleRank(a.role) ||
					a.player.username.localeCompare(b.player.username),
			),
		[room.members],
	);

	return (
		<div className='mx-auto w-full max-w-md space-y-3 p-4 lg:max-w-2xl lg:pt-6'>
			{can.organize ? <JoinRequests roomId={room.id} /> : null}
			<p className='flex justify-between px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
				<span>Players</span>
				<span className='tabular-nums'>
					{room.members.length}
					{room.member_limit ? ` / ${room.member_limit}` : ""}
				</span>
			</p>
			<p className='px-1 text-sm text-muted-foreground'>
				{can.own
					? "Give friends a role to share the work. Refs reveal results; hosts also create questions and series."
					: "Hosts and refs help run the room. The owner assigns roles."}
			</p>
			<ul className='divide-y rounded-2xl border bg-card'>
				{members.map((member) => {
					const isMe = member.player_id === player?.id;
					const editable = can.own && member.role !== "owner";
					return (
						<li key={member.id}>
							<MemberRow
								member={member}
								isMe={isMe}
								onClick={editable ? () => setEditing(member) : undefined}
							/>
						</li>
					);
				})}
			</ul>

			{room.former_members?.length ? (
				<FormerMembers
					roomId={room.id}
					formerMembers={room.former_members}
					canLetBack={can.own}
				/>
			) : null}

			{editing ? (
				<RoleDrawer
					roomId={room.id}
					member={editing}
					onClose={() => setEditing(null)}
				/>
			) : null}
		</div>
	);
}

function MemberRow({
	member,
	isMe,
	onClick,
}: Readonly<{ member: RoomMember; isMe: boolean; onClick?: () => void }>) {
	const content = (
		<>
			<Avatar className='ring-1 ring-border/80'>
				<AvatarFallback className='bg-muted/70 text-xs font-semibold text-foreground/85'>
					{initialsOf(member.player.username)}
				</AvatarFallback>
			</Avatar>
			<span className='min-w-0 flex-1 truncate text-sm font-medium'>
				{member.player.username}
				{isMe ? (
					<span className='ml-1 text-muted-foreground'>(You)</span>
				) : null}
			</span>
			{member.player.is_guest ? <GuestChip /> : null}
			<RoleBadge role={member.role} />
			{onClick ? (
				<ChevronRightIcon className='size-4 shrink-0 text-muted-foreground' />
			) : null}
		</>
	);

	if (!onClick) {
		return <div className='flex items-center gap-3 px-3 py-2.5'>{content}</div>;
	}

	return (
		<button
			type='button'
			onClick={onClick}
			aria-label={`Change role for ${member.player.username}`}
			className='flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50'
		>
			{content}
		</button>
	);
}

function GuestChip() {
	return (
		<span className='shrink-0 rounded-full bg-secondary px-1.5 text-[11px] font-semibold leading-[18px] text-muted-foreground'>
			Guest
		</span>
	);
}

function RoleBadge({ role }: Readonly<{ role: RoomRole }>) {
	if (role === "member") {
		return null;
	}
	return (
		<Badge
			variant='outline'
			className={role === "owner" ? "border-primary/40 text-primary" : undefined}
		>
			{role === "owner" ? <CrownIcon className='size-3' /> : null}
			{ROLE_INFO[role].label}
		</Badge>
	);
}

function RoleDrawer({
	roomId,
	member,
	onClose,
}: Readonly<{ roomId: string; member: RoomMember; onClose: () => void }>) {
	const [role, setRole] = useState<RoomRole>(member.role);
	const [transferAcknowledged, setTransferAcknowledged] = useState(false);
	const { mutate: setMemberRole, isPending: isSaving } = useSetMemberRole(roomId);
	const { mutate: transferOwnership, isPending: isTransferring } =
		useTransferOwnership(roomId);
	const isPending = isSaving || isTransferring;
	const name = member.player.username;
	const isGuest = member.player.is_guest === true;

	const handleSave = () => {
		if (role === member.role || role === "owner") {
			onClose();
			return;
		}
		setMemberRole(
			{ playerId: member.player_id, role },
			{
				onSuccess: () => {
					toast.success(`${name} is now a ${ROLE_INFO[role].label.toLowerCase()}.`, {
						position: "top-center",
					});
					onClose();
				},
				onError: (error) => {
					toast.error("Couldn't change the role.", {
						description: error.message,
						position: "top-center",
					});
				},
			},
		);
	};

	const handleTransfer = () => {
		transferOwnership(member.player_id, {
			onSuccess: () => {
				toast.success(`${name} now owns the room. You're a host.`, {
					position: "top-center",
				});
				onClose();
			},
			onError: (error) => {
				toast.error("Couldn't transfer ownership.", {
					description: error.message,
					position: "top-center",
				});
			},
		});
	};

	return (
		<Drawer open onOpenChange={(open) => !open && onClose()}>
			<DrawerContent className={DRAWER_CLASS}>
				<DrawerHeader className='text-left'>
					<DrawerTitle>{name}</DrawerTitle>
					<DrawerDescription>
						{isGuest
							? `${name} is playing as a guest. Guests can't be a ref, host or owner until they save their account.`
							: `Choose what ${name} can do.`}
					</DrawerDescription>
				</DrawerHeader>
				<div className='space-y-5 overflow-y-auto px-4'>
					{isGuest ? null : (
					<RadioGroup
						value={role}
						onValueChange={(value) => setRole(value as RoomRole)}
						disabled={isPending}
					>
						{[...ASSIGNABLE_ROLES].reverse().map((option) => (
							<FieldLabel key={option} htmlFor={`role-${option}`}>
								<Field orientation='horizontal'>
									<RadioGroupItem value={option} id={`role-${option}`} />
									<FieldContent>
										<FieldTitle>{ROLE_INFO[option].label}</FieldTitle>
										<FieldDescription>
											{ROLE_INFO[option].description}
										</FieldDescription>
									</FieldContent>
								</Field>
							</FieldLabel>
						))}
					</RadioGroup>
					)}

					<section className='space-y-2'>
						<p className='text-xs font-semibold uppercase tracking-wide text-muted-foreground'>
							Danger zone
						</p>
						{isGuest ? null : (
						<div className='space-y-3 rounded-xl border border-destructive/40 bg-destructive/10 p-3'>
							<p className='flex items-start gap-2 text-sm text-destructive'>
								<ShieldAlertIcon className='mt-0.5 size-4 shrink-0' />
								Make {name} the owner. You'll stay on as a host
								and can't undo this yourself.
							</p>
							<FieldLabel htmlFor='transfer-ownership'>
								<Field orientation='horizontal'>
									<Checkbox
										id='transfer-ownership'
										checked={transferAcknowledged}
										onCheckedChange={(checked) =>
											setTransferAcknowledged(checked === true)
										}
										disabled={isPending}
									/>
									<FieldContent>
										<FieldTitle>I understand</FieldTitle>
									</FieldContent>
								</Field>
							</FieldLabel>
							<Button
								variant='destructive'
								className='w-full'
								onClick={handleTransfer}
								disabled={isPending || !transferAcknowledged}
							>
								{isTransferring && <Spinner />}
								Transfer ownership
							</Button>
						</div>
						)}
						<RemoveMember
							roomId={roomId}
							member={member}
							disabled={isPending}
							onRemoved={onClose}
						/>
					</section>
				</div>
				<DrawerFooter>
					{isGuest ? null : (
						<Button onClick={handleSave} disabled={isPending}>
							{isSaving && <Spinner />}
							Save role
						</Button>
					)}
					<DrawerClose asChild>
						<Button variant='outline' disabled={isPending}>
							{isGuest ? "Close" : "Cancel"}
						</Button>
					</DrawerClose>
				</DrawerFooter>
			</DrawerContent>
		</Drawer>
	);
}

// Danger zone: take someone out of the room. Two taps, so it's never by accident.
function RemoveMember({
	roomId,
	member,
	disabled,
	onRemoved,
}: Readonly<{
	roomId: string;
	member: RoomMember;
	disabled: boolean;
	onRemoved: () => void;
}>) {
	const [confirming, setConfirming] = useState(false);
	const { mutate: removeMember, isPending } = useRemoveRoomMember(roomId);
	const name = member.player.username;

	const handleRemove = () => {
		removeMember(member.player_id, {
			onSuccess: () => {
				toast.success(`${name} was removed from the room.`, {
					position: "top-center",
				});
				onRemoved();
			},
			onError: (error) => {
				toast.error("Couldn't remove them.", {
					description: error.message,
					position: "top-center",
				});
			},
		});
	};

	return (
		<div className='space-y-3 rounded-xl border border-destructive/40 bg-destructive/10 p-3'>
			<p className='flex items-start gap-2 text-sm text-destructive'>
				<UserMinusIcon className='mt-0.5 size-4 shrink-0' />
				Remove {name} from the room. Points on open picks go back to
				them; past results keep their name. They can't rejoin until you let
				them back in.
			</p>
			{confirming ? (
				<div className='grid grid-cols-2 gap-2'>
					<Button
						variant='outline'
						onClick={() => setConfirming(false)}
						disabled={isPending}
					>
						Keep {name}
					</Button>
					<Button
						variant='destructive'
						onClick={handleRemove}
						disabled={isPending || disabled}
					>
						{isPending && <Spinner />}
						Remove
					</Button>
				</div>
			) : (
				<Button
					variant='destructive'
					className='w-full'
					onClick={() => setConfirming(true)}
					disabled={disabled}
				>
					Remove from room
				</Button>
			)}
		</div>
	);
}

// People who left or were removed. Their results stay in history; the owner
// can let removed players back in, and anyone who left can rejoin with the code.
function FormerMembers({
	roomId,
	formerMembers,
	canLetBack,
}: Readonly<{
	roomId: string;
	formerMembers: FormerMember[];
	canLetBack: boolean;
}>) {
	const { mutate: allowBack, isPending, variables } =
		useAllowRoomMemberBack(roomId);

	const handleAllowBack = (former: FormerMember) => {
		allowBack(former.player_id, {
			onSuccess: () => {
				toast.success(
					`${former.username} can rejoin with the room code.`,
					{ position: "top-center" },
				);
			},
			onError: (error) => {
				toast.error("Couldn't let them back in.", {
					description: error.message,
					position: "top-center",
				});
			},
		});
	};

	return (
		<section className='space-y-2 pt-3'>
			<p className='px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground'>
				Former players
			</p>
			<ul className='divide-y rounded-2xl border bg-card'>
				{formerMembers.map((former) => (
					<li
						key={former.player_id}
						className='flex items-center gap-3 px-3 py-2.5'
					>
						<Avatar className='opacity-60 ring-1 ring-border/80'>
							<AvatarFallback className='bg-muted/70 text-xs font-semibold text-muted-foreground'>
								{initialsOf(former.username)}
							</AvatarFallback>
						</Avatar>
						<span className='min-w-0 flex-1 truncate text-sm text-muted-foreground'>
							{former.username}
						</span>
						{former.status === "removed" && canLetBack ? (
							<Button
								variant='outline'
								size='sm'
								onClick={() => handleAllowBack(former)}
								disabled={isPending}
							>
								{isPending && variables === former.player_id && <Spinner />}
								Let back in
							</Button>
						) : (
							<Badge variant='outline' className='text-muted-foreground'>
								{former.status === "removed"
									? "Removed"
									: former.status === "deleted"
										? "Account deleted"
										: "Left"}
							</Badge>
						)}
					</li>
				))}
			</ul>
		</section>
	);
}

// Owners and organizers: people waiting to be let in, oldest first.
function JoinRequests({ roomId }: Readonly<{ roomId: string }>) {
	const { data: queue } = useManageQueue(roomId);
	const requests = queue?.join_requests ?? [];
	if (requests.length === 0) return null;

	return (
		<section aria-labelledby='join-requests-heading' className='space-y-2 pb-2'>
			<h2
				id='join-requests-heading'
				className='px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground'
			>
				Join requests ({requests.length})
			</h2>
			<ul className='divide-y rounded-2xl border border-accent/40 bg-card'>
				{requests.map((request) => (
					<JoinRequestRow key={request.player_id} roomId={roomId} request={request} />
				))}
			</ul>
		</section>
	);
}

function JoinRequestRow({ roomId, request }: Readonly<{ roomId: string; request: JoinRequest }>) {
	const { mutate: decide, isPending, variables } = useDecideJoinRequest(roomId);
	const answer = (accept: boolean) =>
		decide(
			{ playerId: request.player_id, accept },
			{
				onSuccess: () =>
					toast.success(accept ? `${request.username} is in.` : "Request declined.", {
						position: "top-center",
					}),
				onError: (error) =>
					toast.error(accept ? "Couldn't let them in." : "Couldn't decline.", {
						description: error.message,
						position: "top-center",
					}),
			},
		);
	const how =
		request.via === "explore"
			? "From Explore"
			: request.via
				? "From a shared link"
				: "Typed the room code";

	return (
		<li className='flex items-center gap-3 px-3 py-2.5'>
			<Avatar className='size-9'>
				<AvatarFallback className='text-xs font-semibold'>
					{initialsOf(request.username)}
				</AvatarFallback>
			</Avatar>
			<span className='min-w-0 flex-1'>
				<span className='block truncate font-medium'>{request.username}</span>
				<span className='block truncate text-xs text-muted-foreground'>
					{how} · {requestAge(request.created_at)}
				</span>
			</span>
			<Button
				variant='outline'
				size='icon-sm'
				onClick={() => answer(false)}
				disabled={isPending}
				aria-label={`Decline ${request.username}`}
			>
				{isPending && variables?.accept === false ? <Spinner /> : <XIcon />}
			</Button>
			<Button size='sm' onClick={() => answer(true)} disabled={isPending}>
				{isPending && variables?.accept ? <Spinner /> : null}
				Let in
			</Button>
		</li>
	);
}

// "just now", "2h ago", "3d ago".
function requestAge(iso: string) {
	const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
	if (minutes < 60) return minutes < 1 ? "just now" : `${minutes}m ago`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `${hours}h ago`;
	return `${Math.floor(hours / 24)}d ago`;
}
