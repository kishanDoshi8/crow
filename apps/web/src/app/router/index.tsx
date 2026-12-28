import { Suspense, type ReactElement } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import { HomePage } from "@/features/home/HomePage";
import { ProtectedRoute } from "@/features/auth";
import { AuthCallbackPage } from "@/features/auth/pages/AuthCallbackPage";
import { RouteFallback } from "@/app/router/RouteFallback";
import { lazyPage } from "@/app/router/lazyPage";
import { RouteErrorBoundary } from "@/app/router/RouteErrorBoundary";
import {
	mainRoomPageLoaders,
	roomPageLoaders,
	warmMainRoomPages,
} from "@/app/router/roomPages";
import { AppShell } from "@/app/router/AppShell";
import RoomLayout from "@/app/layouts/RoomLayout";
import RoomTabsLayout from "@/app/layouts/RoomTabsLayout";
import { RequireRoomMember } from "@/features/rooms";
// The pages people move between inside a room: loaded ahead by
// warmMainRoomPages (below), and shown under the room layouts' Suspense, which
// keeps the current page up while the next one loads.
const RoomDashboard = lazyPage(mainRoomPageLoaders.dashboard);
const LeaderboardPage = lazyPage(mainRoomPageLoaders.leaderboard);
const RoomHistoryPage = lazyPage(mainRoomPageLoaders.history);
const RoomActivitiesPage = lazyPage(mainRoomPageLoaders.activities);
const SeriesPage = lazyPage(mainRoomPageLoaders.series);
const PredictionPage = lazyPage(mainRoomPageLoaders.prediction);

const UpNextPage = lazyPage(roomPageLoaders.upNext);
const LandingPage = lazyPage(() =>
	import("@/features/landing").then((module) => ({
		default: module.LandingPage,
	})),
);
const PrivacyPage = lazyPage(() => import("@/features/legal/pages/PrivacyPage"));
// Looking around public rooms without signing in.
const PublicExplorePage = lazyPage(() => import("@/features/explore/pages/PublicExplorePage"));
const PublicRoomPage = lazyPage(() => import("@/features/explore/pages/PublicRoomPage"));
const TermsPage = lazyPage(() => import("@/features/legal/pages/TermsPage"));
const ProfilePage = lazyPage(() => import("@/features/profile/pages/ProfilePage"));
const SettingsPage = lazyPage(() => import("@/features/preferences/pages/SettingsPage"));
const DeleteAccountPage = lazyPage(
	() => import("@/features/account/pages/DeleteAccountPage"),
);
const LoginPage = lazyPage(() =>
	import("@/features/auth/pages/LoginPage").then((module) => ({
		default: module.LoginPage,
	})),
);
const SignupPage = lazyPage(() =>
	import("@/features/auth/pages/SignupPage").then((module) => ({
		default: module.SignupPage,
	})),
);
const ForgotPasswordPage = lazyPage(() =>
	import("@/features/auth/pages/ForgotPasswordPage").then((module) => ({
		default: module.ForgotPasswordPage,
	})),
);
const ResetPasswordPage = lazyPage(() =>
	import("@/features/auth/pages/ResetPasswordPage").then((module) => ({
		default: module.ResetPasswordPage,
	})),
);
const CreatePlayer = lazyPage(
	() => import("@/features/home/components/CreatePlayer"),
);
const SeriesCreatePage = lazyPage(roomPageLoaders.seriesCreate);
const JoinRoomPage = lazyPage(() =>
	import("@/features/rooms/pages/JoinRoomPage").then((module) => ({
		default: module.JoinRoomPage,
	})),
);
const PredictionNew = lazyPage(roomPageLoaders.predictionNew);
const PredictionNewSet = lazyPage(roomPageLoaders.predictionNewSet);
const ResolveSeveral = lazyPage(roomPageLoaders.resolveSeveral);
const EditPrediction = lazyPage(roomPageLoaders.editPrediction);
const ManagePage = lazyPage(roomPageLoaders.manage);
const FixturesHomePage = lazyPage(roomPageLoaders.fixtures);
const BrowseCompetitionsPage = lazyPage(roomPageLoaders.fixturesBrowse);
const CompetitionFixturesPage = lazyPage(roomPageLoaders.fixturesCompetition);
const MembersPage = lazyPage(roomPageLoaders.members);
const RoomSettingsPage = lazyPage(roomPageLoaders.settings);
// The Crow team's tools: never downloaded by players.
const AdminLayout = lazyPage(() => import("@/features/admin/pages/AdminLayout"));
const AdminUpNextPage = lazyPage(() => import("@/features/admin/pages/AdminUpNextPage"));
const AdminResultsPage = lazyPage(() => import("@/features/admin/pages/AdminResultsPage"));
const AdminFixturesPage = lazyPage(() => import("@/features/admin/pages/AdminFixturesPage"));
const AdminCompetitionFixturesPage = lazyPage(() => import("@/features/admin/pages/AdminCompetitionFixturesPage"));
const AdminCompetitionsPage = lazyPage(() => import("@/features/admin/pages/AdminCompetitionsPage"));
const NotFoundPage = lazyPage(() =>
	import("@/app/router/NotFoundPage").then((module) => ({
		default: module.NotFoundPage,
	})),
);

const withSuspense = (element: ReactElement) => (
	<Suspense fallback={<RouteFallback />}>{element}</Suspense>
);

warmMainRoomPages(globalThis.location?.pathname ?? "");

export const router = createBrowserRouter([
	{
		// Public, signed in or not: Google's consent screen links here.
		path: "/privacy",
		element: withSuspense(<PrivacyPage />),
		errorElement: <RouteErrorBoundary />,
	},
	{
		// Public landing page (mockup). Signed in or not; the buttons adapt.
		path: "/welcome",
		element: withSuspense(<LandingPage />),
		errorElement: <RouteErrorBoundary />,
	},
	{
		// Public rooms, read only, for visitors who aren't signed in. Signed
		// in, these send people to Home's Explore tab or the room itself.
		path: "/explore",
		element: withSuspense(<PublicExplorePage />),
		errorElement: <RouteErrorBoundary />,
	},
	{
		path: "/explore/:roomCode",
		element: withSuspense(<PublicRoomPage />),
		errorElement: <RouteErrorBoundary />,
	},
	{
		path: "/terms",
		element: withSuspense(<TermsPage />),
		errorElement: <RouteErrorBoundary />,
	},
	{
		path: "/login",
		element: withSuspense(<LoginPage />),
		errorElement: <RouteErrorBoundary />,
	},
	{
		path: "/signup",
		element: withSuspense(<SignupPage />),
		errorElement: <RouteErrorBoundary />,
	},
	{
		path: "/forgot-password",
		element: withSuspense(<ForgotPasswordPage />),
		errorElement: <RouteErrorBoundary />,
	},
	{
		path: "/reset-password",
		element: withSuspense(<ResetPasswordPage />),
		errorElement: <RouteErrorBoundary />,
	},
	{
		path: "/auth/callback",
		element: <AuthCallbackPage />,
		errorElement: <RouteErrorBoundary />,
	},
	{
		element: <ProtectedRoute />,
		errorElement: <RouteErrorBoundary />,
		children: [
			{
				element: <AppShell />,
				children: [
					{ path: "/", element: <HomePage /> },
					{ path: "/create-player", element: withSuspense(<CreatePlayer />) },
					{ path: "/profile", element: withSuspense(<ProfilePage />) },
					{ path: "/settings", element: withSuspense(<SettingsPage />) },
					{ path: "/players/:playerId", element: withSuspense(<ProfilePage />) },
					{
						path: "/account/delete",
						element: withSuspense(<DeleteAccountPage />),
					},
					{
						path: "/admin",
						element: withSuspense(<AdminLayout />),
						children: [
							{ index: true, element: withSuspense(<AdminResultsPage />) },
							{ path: "fixtures", element: withSuspense(<AdminFixturesPage />) },
							{ path: "fixtures/:competitionId", element: withSuspense(<AdminCompetitionFixturesPage />) },
							{ path: "competitions", element: withSuspense(<AdminCompetitionsPage />) },
							{ path: "up-next", element: withSuspense(<AdminUpNextPage />) },
						],
					},
					{
						path: "/rooms/:roomCode",
						children: [
							{
								path: "join",
								element: withSuspense(<JoinRoomPage />),
							},
							{
								element: <RequireRoomMember />,
								errorElement: <RouteErrorBoundary />,
								children: [
									{
										element: <RoomLayout />,
										errorElement: <RouteErrorBoundary />,
										children: [
											{
												element: <RoomTabsLayout />,
												children: [
													{
														index: true,
														element: <RoomDashboard />,
														errorElement: <RouteErrorBoundary />,
														handle: {
															header: {
																leftAction: "home",
															},
														},
													},
													{
														path: "leaderboard",
														element: <LeaderboardPage />,
														errorElement: <RouteErrorBoundary />,
														handle: { header: {} },
													},
													{
														path: "history",
														element: <RoomHistoryPage />,
														errorElement: <RouteErrorBoundary />,
														handle: { header: {} },
													},
													{
														path: "series",
														element: <SeriesPage />,
														errorElement: <RouteErrorBoundary />,
														handle: { header: {} },
													},
												],
											},
											{
												path: "activities",
												element: <RoomActivitiesPage />,
												errorElement: <RouteErrorBoundary />,
												handle: {
													header: {
														leftAction: "back",
														title: "Activity",
													},
												},
											},
											{
												path: "series/new",
												element: withSuspense(
													<SeriesCreatePage />,
												),
												handle: {
													header: {
														leftAction: "back",
														title: "New series",
														parent: "series",
													},
												},
											},
											{
												path: "series/next",
												element: withSuspense(<UpNextPage />),
												handle: {
													header: {
														leftAction: "back",
														title: "Up next",
														parent: "series",
													},
												},
											},
											{
												path: "series/:seriesId",
												element: <SeriesPage />,
												errorElement: <RouteErrorBoundary />,
												handle: {
													header: {
														leftAction: "back",
														parent: "series",
													},
												},
											},
											{
												path: "predictions/new",
												element: withSuspense(
													<PredictionNew />,
												),
												handle: {
													header: {
														leftAction: "back",
														title: "New question",
													},
												},
											},
											{
												path: "predictions/new/set",
												element: withSuspense(<PredictionNewSet />),
												handle: {
													header: {
														leftAction: "back",
														title: "New questions",
													},
												},
											},
											{
												path: "predictions/:predictionId/edit",
												element: withSuspense(<EditPrediction />),
												handle: {
													header: {
														leftAction: "back",
														title: "Edit question",
														parent: "predictions/:predictionId",
													},
												},
											},
											{
												path: "predictions/:predictionId",
												element: <PredictionPage />,
												errorElement: <RouteErrorBoundary />,
												handle: {
													header: {
														leftAction: "back",
													},
												},
											},
											{
												path: "manage",
												element: withSuspense(<ManagePage />),
												handle: {
													header: {
														leftAction: "back",
														title: "Manage",
													},
												},
											},
											{
												path: "manage/fixtures",
												element: withSuspense(<FixturesHomePage />),
												handle: {
													header: {
														leftAction: "back",
														title: "Fixtures",
														parent: "manage",
													},
												},
											},
											{
												path: "manage/fixtures/browse",
												element: withSuspense(<BrowseCompetitionsPage />),
												handle: {
													header: {
														leftAction: "back",
														title: "Competitions",
														parent: "manage/fixtures",
													},
												},
											},
											{
												path: "manage/fixtures/:competitionId",
												element: withSuspense(<CompetitionFixturesPage />),
												handle: {
													header: {
														leftAction: "back",
														title: "Fixtures",
														parent: "manage/fixtures",
													},
												},
											},
											{
												path: "manage/close",
												element: withSuspense(<ResolveSeveral />),
												handle: {
													header: {
														leftAction: "back",
														title: "Reveal several",
														parent: "manage",
													},
												},
											},
											{
												path: "members",
												element: withSuspense(<MembersPage />),
												handle: {
													header: {
														leftAction: "back",
														title: "Players",
													},
												},
											},
											{
												path: "settings",
												element: withSuspense(<RoomSettingsPage />),
												handle: {
													header: {
														leftAction: "back",
														title: "Room settings",
													},
												},
											},
										],
									},
								],
							},
						],
					},
				],
			},
		],
	},
	{
		path: "/404",
		element: withSuspense(<NotFoundPage />),
		errorElement: <RouteErrorBoundary />,
	},
	{ path: "*", element: <Navigate to='/404' replace /> },
]);
