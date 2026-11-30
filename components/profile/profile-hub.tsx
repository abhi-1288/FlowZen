"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import {
  Bell,
  Briefcase,
  Building2,
  Calendar,
  CalendarCheck,
  CheckSquare,
  ChevronRight,
  ClipboardList,
  Clock,
  FileText,
  Gamepad2,
  History,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Package,
  ShieldCheck,
  User,
  Users,
  Wallet,
  CalendarDays,
  Wrench,
} from "lucide-react";
import { apiFetch, setActiveDelegationId } from "@/lib/client-utils";
import { useNotificationToast } from "@/lib/toast-context";
import { ProfileSkeleton, NavButton } from "./profile-hub/chrome";
import { AttendanceTab } from "./profile-hub/attendance-tab";
import { DashboardTab } from "./profile-hub/dashboard-tab";
import { ApprovalsTab, MembersTab, MessagesTab, NotificationsTab, SecurityTab, VisitorsTab } from "./profile-hub/admin-tabs";
import { FinanceTab } from "./profile-hub/finance-tab";
import { ProfileTab } from "./profile-hub/profile-tabs";
import { TimelineTab } from "./profile-hub/timeline-tab";
import { AuditReportTab } from "./profile-hub/audit-report-tab";
import { OnboardingTab } from "./profile-hub/onboarding-tab";
import { DocumentsTab } from "./profile-hub/documents-tab";
import { DocumentLettersTab } from "./profile-hub/document-letters-tab";
import { MyLetters } from "./profile-hub/my-letters";
import { CareersTab } from "./profile-hub/careers-tab";
import { GamesTab } from "./profile-hub/games-tab";
import { CompanyCalendarTab } from "./profile-hub/company-calendar-tab";
import { FinancePolicyTab } from "./profile-hub/finance-policy-tab";
import { HrPolicyTab } from "./profile-hub/hr-policy-tab";
import { ItTicketsView } from "@/components/it/it-tickets-view";
import { FeatureDelegationWorkspace } from "@/components/feature-delegation/workspace";
import { CompactionsTab, TeamCompactionsTab, ReceivedTeamCompactionsTab } from "./profile-hub/compactions-tab";
import { CommandCenterHub } from "@/components/command-center/command-center-hub";
import { AnyRecord, AvatarBadge, formatRoleWithCustom } from "./profile-hub/shared";
import {
  StoreNavContext,
  isStoreView,
  storePath,
  type StoreView,
} from "@/components/store/store-nav";
import { StoreChromeContext } from "@/components/store/store-shell";

// The store is a sub-view of the profile hub, not a route of its own, so its
// screens stay out of the hub chunk until someone actually opens the Store.
const StoreCatalog = dynamic(() => import("@/components/store/store-catalog").then((m) => m.StoreCatalog), { ssr: false });
const StoreCartView = dynamic(() => import("@/components/store/store-cart").then((m) => m.StoreCart), { ssr: false });
const StoreOrdersView = dynamic(() => import("@/components/store/store-orders").then((m) => m.StoreOrders), { ssr: false });
const StoreApprovalsView = dynamic(() => import("@/components/store/store-approvals").then((m) => m.StoreApprovals), { ssr: false });
const StoreManageView = dynamic(() => import("@/components/store/store-manage").then((m) => m.StoreManage), { ssr: false });
const StoreDeliveryView = dynamic(() => import("@/components/store/store-delivery").then((m) => m.StoreDelivery), { ssr: false });

type ProfileHubCache = {
  userId: string;
  profile: AnyRecord | null;
  insights: AnyRecord | null;
  approvals: AnyRecord[];
  notifications: AnyRecord[];
  attendanceHistory: AnyRecord[];
  leaveRequests: AnyRecord[];
  wfhRequests: AnyRecord[];
  financeCount: number;
  checkOutRequestCount: number;
  removalRequestCount: number;
  removalPendingCount: number;
  jobsCount: number;
  recruitmentCount: number;
  visitorPendingCount: number;
  lostCardReportedCount: number;
  messagesCount: number;
  auditCount: number;
  compactionActionCount: number;
  teamCompactionActionCount: number;
  receivedReportActionCount: number;
  totalUpdatesCount: number;
  fetchedAt: number;
};

const PROFILE_CACHE_TTL_MS = 30_000;
let profileHubCache: ProfileHubCache | null = null;

export type Tab =
  | "dashboard"
  | "command-center"
  | "profile"
  | "timeline"
  | "onboarding"
  | "members"
  | "messages"
  | "approvals"
  | "notifications"
  | "finance"
  | "attendance"
  | "documents"
  | "document"
  | "careers"
  | "calendar"
  | "visitors"
  | "security"
  | "games"
  | "finance-policy"
  | "hr-policy"
  | "it"
  | "store"
  | "feature-delegation"
  | "compactions"
  | "team-compactions"
  | "received-team-compactions";

const VALID_TABS = new Set<string>(["dashboard", "command-center", "profile", "timeline", "onboarding", "members", "messages", "approvals", "notifications", "finance", "attendance", "documents", "document", "careers", "calendar", "visitors", "security", "games", "finance-policy", "hr-policy", "it", "store", "feature-delegation", "compactions", "team-compactions", "received-team-compactions"]);

const LEADER_DASH_ROLES = new Set<string>([
  "admin",
  "human-resource",
  "finance",
  "project-manager",
  "qa-tester",
  "it-admin",
  "it-administration",
  "security",
]);

function formatDuration(profile: AnyRecord | null): string {
  if (!profile) return "";
  const years = Number(profile.durationYears ?? 0);
  const months = Number(profile.durationMonths ?? 0);
  const days = Number(profile.durationDays ?? 0);
  const hours = Number(profile.durationHours ?? 0);
  const parts: string[] = [];
  if (years > 0) parts.push(`${years} yr${years === 1 ? "" : "s"}`);
  if (months > 0) parts.push(`${months} mo${months === 1 ? "" : "s"}`);
  if (days > 0) parts.push(`${days} day${days === 1 ? "" : "s"}`);
  if (hours > 0) parts.push(`${hours} hr${hours === 1 ? "" : "s"}`);
  return parts.length ? `${String(profile.employmentType ?? "")} \u00b7 ${parts.join(" ")}` : String(profile.employmentType ?? "");
}

function exitStateLabel(
  endDate: string | Date | null | undefined,
): { tone: "future" | "today" | "ended"; label: string } | null {
  if (!endDate) return null;
  const end = new Date(String(endDate));
  if (isNaN(end.getTime())) return null;
  const now = new Date();
  const diff = end.getTime() - now.getTime();
  if (diff < 0) {
    return { tone: "ended", label: "Exit passed" };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  if (days > 1) return { tone: "future", label: `Exit in ${days} days` };
  if (days === 1) return { tone: "future", label: "Exit in Tomorrow" };
  const hours = Math.floor(diff / (1000 * 60 * 60));
  if (hours >= 1) return { tone: "today", label: `Exit in ${hours} hr${hours === 1 ? "" : "s"}` };
  const mins = Math.max(1, Math.floor(diff / (1000 * 60)));
  return { tone: "today", label: `Exit in ${mins} min${mins === 1 ? "" : "s"}` };
}


export function ProfileHub() {
  const { data: session } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // A delegation opened from Feature Delegation arrives as
  // `?delegation=<id>&feature=<featureKey>`. Remember it for every API call the
  // shared feature makes, and clear it again as soon as the user leaves.
  const delegationId = searchParams?.get("delegation") ?? "";
  const delegationFeatureKey = searchParams?.get("feature") ?? "";
  useLayoutEffect(() => {
    setActiveDelegationId(delegationId);
    return () => setActiveDelegationId("");
  }, [delegationId]);

  useEffect(() => {
    // Warm the top-level destinations while the profile shell is open so
    // leaving this hub does not wait for a cold RSC navigation.
    router.prefetch("/recruitment/candidates");
    router.prefetch("/board");
  }, [router]);

  // Parse tab from window location directly (reliable, not dependent on router)
  const getTabFromPath = (): { tab: Tab | undefined; storeView: StoreView | undefined; showInvalid: boolean } => {
    const pathParts = window.location.pathname.replace(/\/profile\/?/, "").split("/").filter(Boolean);
    const raw = pathParts[0] ?? "";
    if (!raw) return { tab: undefined, storeView: undefined, showInvalid: false };
    // /profile/store is one tab with seven sub-views, so the second segment has
    // to be resolved before the tab check or "store/cart" reads as invalid.
    if (raw === "store") {
      const sub = pathParts[1] ?? "";
      if (!sub) return { tab: "store", storeView: "catalog", showInvalid: false };
      if (isStoreView(sub)) return { tab: "store", storeView: sub, showInvalid: false };
      return { tab: undefined, storeView: undefined, showInvalid: true };
    }
    if (VALID_TABS.has(raw)) return { tab: raw as Tab, storeView: undefined, showInvalid: false };
    return { tab: undefined, storeView: undefined, showInvalid: true };
  };

  const initialRoute = typeof window !== "undefined"
    ? getTabFromPath()
    : { tab: undefined as Tab | undefined, storeView: undefined as StoreView | undefined, showInvalid: false };
  const [showInvalidRoute, setShowInvalidRoute] = useState(initialRoute.showInvalid);

  const [tab, setTabState] = useState<Tab>(initialRoute.tab || "dashboard");
  const [storeView, setStoreViewState] = useState<StoreView>(initialRoute.storeView || "catalog");

  // Sync tab from URL on popstate (browser back/forward)
  useEffect(() => {
    const onPop = () => {
      const { tab: t, storeView: sv, showInvalid } = getTabFromPath();
      setShowInvalidRoute(showInvalid);
      if (t) setTabState(t);
      if (sv) setStoreViewState(sv);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Sync tab when pathname changes (Link clicks, router.push, etc.)
  useEffect(() => {
    const { tab: t, storeView: sv, showInvalid } = getTabFromPath();
    setShowInvalidRoute(showInvalid);
    if (t) setTabState(t);
    if (sv) setStoreViewState(sv);
  }, [pathname]);

  const setTab = (newTab: Tab) => {
    setTabState(newTab);
    setShowInvalidRoute(false);
    if (newTab === "store") setStoreViewState("catalog");
    // A manually chosen tab is no longer "inside" the shared feature, so the
    // delegation header must stop riding along with its API calls.
    setActiveDelegationId("");
    window.history.pushState(null, "", newTab === "store" ? "/profile/store" : `/profile/${newTab}`);
  };

  // Store sub-views navigate the same way every other hub tab does: state plus
  // pushState, so the shell never remounts behind an in-hub link.
  const setStoreView = (view: StoreView) => {
    setTabState("store");
    setStoreViewState(view);
    setShowInvalidRoute(false);
    window.history.pushState(null, "", storePath(view));
  };

  const [profile, setProfile] = useState<AnyRecord | null>(null);
  const [insights, setInsights] = useState<AnyRecord | null>(null);
  const [approvals, setApprovals] = useState<AnyRecord[]>([]);
  const [notifications, setNotifications] = useState<AnyRecord[]>([]);
  const [notificationPage, setNotificationPage] = useState(1);
  const [notificationTotalPages, setNotificationTotalPages] = useState(1);
  const [notificationFromDate, setNotificationFromDate] = useState("");
  const [notificationToDate, setNotificationToDate] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [attendanceHistory, setAttendanceHistory] = useState<AnyRecord[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<AnyRecord[]>([]);
  const [wfhRequests, setWfhRequests] = useState<AnyRecord[]>([]);
  const [financeCount, setFinanceCount] = useState(0);
  const [checkOutRequestCount, setCheckOutRequestCount] = useState(0);
  const [removalRequestCount, setRemovalRequestCount] = useState(0);
  const [removalPendingCount, setRemovalPendingCount] = useState(0);
  const [delegationSharedWithMeCount, setDelegationSharedWithMeCount] = useState(0);
  const [delegationSharedByMeCount, setDelegationSharedByMeCount] = useState(0);
  const [jobsCount, setJobsCount] = useState(0);
  const [recruitmentCount, setRecruitmentCount] = useState(0);
  const [visitorPendingCount, setVisitorPendingCount] = useState(0);
  const [lostCardReportedCount, setLostCardReportedCount] = useState(0);
  const [messagesCount, setMessagesCount] = useState(0);
  const [auditCount, setAuditCount] = useState(0);
  const [compactionActionCount, setCompactionActionCount] = useState(0);
  const [teamCompactionActionCount, setTeamCompactionActionCount] = useState(0);
  const [receivedReportActionCount, setReceivedReportActionCount] = useState(0);
  const [totalUpdatesCount, setTotalUpdatesCount] = useState(0);
  const [isCheckingIn, setIsCheckingIn] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [showRequestsModal, setShowRequestsModal] = useState(false);

  useEffect(() => {
    if (!profileHubCache) return;
    if (Date.now() - profileHubCache.fetchedAt > PROFILE_CACHE_TTL_MS) return;
    if (session?.user?.id && profileHubCache.userId !== session.user.id) return;

    setProfile(profileHubCache.profile);
    setInsights(profileHubCache.insights);
    setApprovals(profileHubCache.approvals);
    setNotifications(profileHubCache.notifications);
    setAttendanceHistory(profileHubCache.attendanceHistory);
    setLeaveRequests(profileHubCache.leaveRequests);
    setWfhRequests(profileHubCache.wfhRequests);
    setFinanceCount(profileHubCache.financeCount);
    setCheckOutRequestCount(profileHubCache.checkOutRequestCount);
    setRemovalRequestCount(profileHubCache.removalRequestCount ?? 0);
    setRemovalPendingCount(profileHubCache.removalPendingCount ?? 0);
    setJobsCount(profileHubCache.jobsCount);
    setRecruitmentCount(profileHubCache.recruitmentCount);
    setVisitorPendingCount(profileHubCache.visitorPendingCount);
    setLostCardReportedCount(profileHubCache.lostCardReportedCount);
    setMessagesCount(profileHubCache.messagesCount ?? 0);
    setAuditCount(profileHubCache.auditCount ?? 0);
    setCompactionActionCount(profileHubCache.compactionActionCount ?? 0);
    setTeamCompactionActionCount(profileHubCache.teamCompactionActionCount ?? 0);
    setReceivedReportActionCount(profileHubCache.receivedReportActionCount ?? 0);
    setTotalUpdatesCount(profileHubCache.totalUpdatesCount ?? 0);
    setLoading(false);
  }, [session?.user?.id]);

  const role = session?.user?.role ?? String(profile?.role ?? "employee");
  const displayRole = formatRoleWithCustom(String(role), profile?.customRole, Boolean((profile as any)?.isSeniorSecurity));
  const displayName = String(profile?.name ?? session?.user?.name ?? "User");
  const avatarUrl = profile?.avatarUrl ? String(profile.avatarUrl) : "";

  const pendingLeaveCount = leaveRequests.filter((r) =>
    ["pending", "hr-approved", "manager-approved"].includes(String(r.status)),
  ).length;
  const pendingWfhCount = wfhRequests.filter((r) =>
    ["pending", "manager-approved", "hr-approved"].includes(String(r.status)),
  ).length;
  const pendingAttendanceCount =
    pendingLeaveCount + pendingWfhCount + removalPendingCount;
  const company =
    typeof profile?.company === "object" && profile.company
      ? (profile.company as AnyRecord)
      : null;
  const team =
    typeof profile?.team === "object" && profile.team
      ? (profile.team as AnyRecord)
      : null;
  const hasCompany = Boolean(
    profile?.company && profile?.companyStatus === "approved",
  );

  useEffect(() => {
    if (!hasCompany || !session?.user?.id) return;
    let mounted = true;
    const loadCount = (url: string, field: "actionRequired" | "available") =>
      apiFetch<{ counts?: { actionRequired?: number; available?: number } }>(url, undefined, { toast: false })
        .then((result) => Number(result.counts?.[field] ?? 0))
        // Some scopes are intentionally unavailable to a given role. That
        // must not hide counts from the scopes the user can access.
        .catch(() => 0);
    void Promise.all([
        loadCount("/api/compactions?scope=mine&limit=1", "actionRequired"),
        loadCount("/api/team-compactions?scope=owned&limit=1", "actionRequired"),
        loadCount("/api/compactions?scope=received&limit=1", "available"),
        loadCount("/api/team-compactions?scope=received&limit=1", "available"),
      ])
        .then(([mine, owned, employeeReceived, teamReceived]) => {
          if (!mounted) return;
          const total = mine + owned + employeeReceived + teamReceived;
          setCompactionActionCount(mine);
          setTeamCompactionActionCount(owned);
          setReceivedReportActionCount(employeeReceived + teamReceived);
          setTotalUpdatesCount(total);
        });
    return () => {
      mounted = false;
    };
  }, [hasCompany, session?.user?.id]);
  const actorIsSeniorSecurity = role === "security" && Boolean((session?.user as any)?.isSeniorSecurity);
  const actorRegionLabel = String(profile?.regionLabel ?? "").trim();
  const companyOwnerId = company?.owner ? String(company.owner) : "";
  const actorIsCompanyOwner = Boolean(companyOwnerId) && companyOwnerId === String(session?.user?.id ?? profile?.id ?? "");
  // Describes region *access*, not the person's role. "Global admin" read as a
  // job title and made an owner scoped to one office look like they had lost
  // their admin rights; the scope the command centre actually applies is what
  // belongs here.
  const adminRegionBadge = ["admin", "finance"].includes(String(role))
    ? actorIsCompanyOwner
      ? "All regions"
      : actorRegionLabel
        ? `Scoped to ${actorRegionLabel}`
        : "Region not set"
    : null;
  const adminRegionBadgeTitle = actorIsCompanyOwner
    ? "Company owner — can view every region and the company-wide rollup."
    : actorRegionLabel
      ? "Limited to this one region. There is no way to widen it from the UI."
      : "No region is set on your profile, so there is nothing to scope to.";
  const canViewMembersTab = hasCompany && (["human-resource", "admin", "finance"].includes(String(role)) || actorIsSeniorSecurity || ["hr-member-management", "hr-salary-management", "hr-export-excels", "finance-checkout-requests"].includes(delegationFeatureKey));
  const canCreatePass = (role !== "employee" && (role !== "security" || actorIsSeniorSecurity)) || delegationFeatureKey === "security-visitors";
  const canViewVisitorsTab = hasCompany && canCreatePass;
  const canViewFinanceTab = hasCompany;
  const canViewSecurityTab = hasCompany && (["human-resource", "admin", "security"].includes(String(role)) || delegationFeatureKey.startsWith("security-"));
  const canViewFinancePolicyTab = hasCompany && (["finance", "admin"].includes(String(role)) || delegationFeatureKey === "finance-policy-editing");
  const canViewCompanyTabs = hasCompany;
  const canViewAuditCenter =
    hasCompany &&
    (["admin", "human-resource", "finance", "warehouse", "project-manager", "qa-tester", "it-admin", "it-administration"].includes(String(role)) ||
      actorIsSeniorSecurity);
  const canViewGamesTab = hasCompany;
  // A member who has been disconnected loses every company tab, including
  // Documents. Their own uploads are immutable history, so give them back a
  // read-only Documents tab — but only when there is actually something to show.
  const canViewArchivedDocumentsTab =
    !hasCompany && Number(profile?.documentCount ?? 0) > 0;
  const mobileTabs: Tab[] = [
    "command-center",
    "profile",
    "timeline",
    "onboarding",
    ...(canViewCompanyTabs ? (["feature-delegation"] as Tab[]) : []),
    ...(canViewMembersTab ? (["members"] as Tab[]) : []),
    ...(canViewVisitorsTab ? (["visitors"] as Tab[]) : []),
    ...(canViewSecurityTab ? (["security"] as Tab[]) : []),
    "careers",
    ...(canViewCompanyTabs || canViewArchivedDocumentsTab ? (["documents"] as Tab[]) : []),
    ...(canViewCompanyTabs ? (["messages"] as Tab[]) : []),
    ...(canViewFinanceTab ? (["finance"] as Tab[]) : []),
    ...(canViewFinanceTab && canViewFinancePolicyTab ? (["finance-policy"] as Tab[]) : []),
    ...(canViewCompanyTabs ? (["hr-policy"] as Tab[]) : []),
    ...(canViewCompanyTabs ? (["approvals"] as Tab[]) : []),
    "notifications",
    ...(canViewCompanyTabs ? (["attendance"] as Tab[]) : []),
    "compactions",
    ...(canViewCompanyTabs ? (["team-compactions"] as Tab[]) : []),
    ...(canViewCompanyTabs ? (["received-team-compactions"] as Tab[]) : []),
    ...(canViewCompanyTabs ? (["calendar"] as Tab[]) : []),
    ...(canViewGamesTab ? (["games"] as Tab[]) : []),
    ...(canViewCompanyTabs ? (["it"] as Tab[]) : []),
    ...(canViewCompanyTabs ? (["store"] as Tab[]) : []),
  ];

  // ── Store (a sub-view of this hub; sub-navigation lives in the store shell) ──
  const [storeApprovalsCount, setStoreApprovalsCount] = useState(0);
  const [storeDeliveryCount, setStoreDeliveryCount] = useState(0);
  const canManageStore = String(role) === "warehouse" || delegationFeatureKey.startsWith("warehouse-");

  const refreshStoreApprovals = () => {
    if (!canViewCompanyTabs) return;
    apiFetch<{ count: number }>("/api/store/orders?scope=awaiting&count=1", undefined, {
      toast: false,
    })
      .then((res) => setStoreApprovalsCount(res.count ?? 0))
      .catch(() => setStoreApprovalsCount(0));
  };

  const refreshStoreDelivery = () => {
    if (!canManageStore || !canViewCompanyTabs) return;
    apiFetch<{ count: number }>("/api/store/orders?scope=all&count=1&pendingDelivery=1", undefined, {
      toast: false,
    })
      .then((res) => setStoreDeliveryCount(res.count ?? 0))
      .catch(() => setStoreDeliveryCount(0));
  };

  useEffect(() => {
    refreshStoreApprovals();
    refreshStoreDelivery();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canViewCompanyTabs, tab, storeView]);

  const { showNotificationToast, showSuccessToast, showErrorToast } = useNotificationToast();

  // Both branches go to the shared, portaled toast host so toasts stay visible
  // above any open modal. The signature is unchanged because ~40 tab/section
  // components receive this as a prop.
  //
  // This MUST stay referentially stable: data hooks depend on it, and a new
  // identity on every render used to restart their fetches → 403 toast → parent
  // re-render → fetch again, which is what exhausted memory in the finance tab.
  const showToast = useCallback((text: string, type: "success" | "error" = "success") => {
    if (type === "error") {
      showErrorToast(text);
      return;
    }
    showSuccessToast(text);
  }, [showErrorToast, showSuccessToast]);

  const setMessage = (text: string) => showToast(text, "success");

  async function load(silent = false) {
    try {
      const cached = profileHubCache;
      const canUseCache =
        !silent &&
        cached &&
        Date.now() - cached.fetchedAt < PROFILE_CACHE_TTL_MS &&
        (!session?.user?.id || cached.userId === session.user.id);

      if (canUseCache && cached) {
        setProfile(cached.profile);
        setInsights(cached.insights);
        setApprovals(cached.approvals);
        setNotifications(cached.notifications);
        setAttendanceHistory(cached.attendanceHistory);
        setLeaveRequests(cached.leaveRequests);
        setWfhRequests(cached.wfhRequests);
        setFinanceCount(cached.financeCount);
        setCheckOutRequestCount(cached.checkOutRequestCount);
        setRemovalRequestCount(cached.removalRequestCount ?? 0);
        setRemovalPendingCount(cached.removalPendingCount ?? 0);
        setJobsCount(cached.jobsCount);
        setMessagesCount(cached.messagesCount ?? 0);
        setAuditCount(cached.auditCount ?? 0);
        setLoading(false);
        void load(true);
        return;
      }

      if (!silent) setLoading(true);

      const [profileResult, approvalsResult] =
        await Promise.all([
          apiFetch<{ user: AnyRecord; insights?: AnyRecord }>(
            "/api/profile",
          ).catch(() => null),

          apiFetch<{ requests: AnyRecord[] }>("/api/approvals").catch(() => ({
            requests: [],
          })),
        ]);

      if (profileResult) setProfile(profileResult.user);
      if (profileResult?.insights) setInsights(profileResult.insights);

      setApprovals(approvalsResult?.requests ?? []);

      const nextProfile = profileResult?.user ?? profile;
      const nextInsights = profileResult?.insights ?? insights;
      const nextApprovals = approvalsResult?.requests ?? [];

      // Use the freshly fetched profile to determine role/company, avoids stale closure
      const actualRole = session?.user?.role ?? String(nextProfile?.role ?? "employee");
      const actualHasCompany = Boolean(nextProfile?.company && nextProfile?.companyStatus === "approved");

      const [attendanceResult, leaveResult, wfhResult, removalResult] = await Promise.all([
        apiFetch<{ history: AnyRecord[] }>("/api/attendance/checkin").catch(
          () => ({ history: attendanceHistory }),
        ),
        apiFetch<{ requests: AnyRecord[] }>("/api/attendance/leave").catch(
          () => ({ requests: leaveRequests }),
        ),
        apiFetch<{ requests: AnyRecord[] }>("/api/attendance/wfh").catch(
          () => ({ requests: wfhRequests }),
        ),
        apiFetch<{ requests: AnyRecord[]; own?: AnyRecord[] }>(
          "/api/attendance/delete-request",
          undefined,
          { toast: false },
        ).catch(() => ({ requests: [] as AnyRecord[], own: [] as AnyRecord[] })),
      ]);

      const nextAttendanceHistory = attendanceResult.history;
      const nextLeaveRequests = leaveResult.requests;
      const nextWfhRequests = wfhResult.requests;
      const nextRemovalPending =
        (removalResult?.requests ?? []).length +
        (removalResult?.own ?? []).filter(
          (item: AnyRecord) => String(item?.status ?? "pending") === "pending",
        ).length;
      let nextFinanceCount = financeCount;
      let nextCheckOutRequestCount = checkOutRequestCount;
      let nextRemovalRequestCount = removalRequestCount;
      let nextJobsCount = jobsCount;

      setAttendanceHistory(nextAttendanceHistory);
      setLeaveRequests(nextLeaveRequests);
      setWfhRequests(nextWfhRequests);
      setRemovalPendingCount(nextRemovalPending);

      if (["finance", "admin"].includes(String(actualRole)) && actualHasCompany) {
        const month = new Date().toISOString().slice(0, 7);
        const [financeCounts, checkOutResult, removalResult] = await Promise.all([
          apiFetch<{ pendingSalaryApproval: number; pendingSalaryPayment: number; pendingExpenseApproval: number; forwardedExpenseApproval: number; pendingExpenseAcceptance: number; pendingAssignedExpenses: number; pendingBills: number; pendingBudgets: number }>(`/api/finance?counts=true&month=${month}`)
            .catch(() => null),
          apiFetch<{ requests: AnyRecord[] }>("/api/attendance/checkout-request")
            .catch(() => null),
          apiFetch<{ requests: AnyRecord[] }>("/api/attendance/delete-request")
            .catch(() => null),
        ]);
        if (financeCounts) {
          nextFinanceCount = String(actualRole) === "admin"
            ? financeCounts.pendingSalaryApproval + financeCounts.pendingExpenseApproval + financeCounts.forwardedExpenseApproval + financeCounts.pendingBills + financeCounts.pendingBudgets
            : financeCounts.pendingSalaryApproval + financeCounts.pendingSalaryPayment + financeCounts.pendingExpenseApproval + financeCounts.pendingExpenseAcceptance + financeCounts.pendingBudgets;
          setFinanceCount(nextFinanceCount);
        }
        if (String(actualRole) === "finance" && checkOutResult) {
          nextCheckOutRequestCount = checkOutResult.requests.filter((r: any) => r.status === "pending").length;
          setCheckOutRequestCount(nextCheckOutRequestCount);
        }
        // The finance inbox from GET /api/attendance/delete-request only
        // contains requests waiting on this user's review, so its length is
        // the pending count.
        if (String(actualRole) === "finance" && removalResult) {
          nextRemovalRequestCount = removalResult.requests.length;
          setRemovalRequestCount(nextRemovalRequestCount);
        }
      }

      if (actualHasCompany) {
        const jobsResult = await apiFetch<{ jobs: AnyRecord[] }>("/api/profile/jobs").catch(() => null);
        if (jobsResult) {
          nextJobsCount = jobsResult.jobs.length;
          setJobsCount(nextJobsCount);
        }
        const [sharedWithMe, sharedByMe] = await Promise.all([
          apiFetch<{ delegations: AnyRecord[] }>("/api/delegations?view=shared", undefined, { toast: false }).catch(() => null),
          apiFetch<{ delegations: AnyRecord[] }>("/api/delegations?view=managed", undefined, { toast: false }).catch(() => null),
        ]);
        if (sharedWithMe) setDelegationSharedWithMeCount((sharedWithMe.delegations ?? []).length);
        if (sharedByMe) setDelegationSharedByMeCount((sharedByMe.delegations ?? []).length);
      }

      let nextRecruitmentCount = recruitmentCount;
      if (["admin", "human-resource", "project-manager", "qa-tester", "finance"].includes(String(actualRole)) && actualHasCompany) {
        const countRes = await apiFetch<{ count: number }>("/api/recruitment/assigned-count").catch(() => null);
        if (countRes) {
          nextRecruitmentCount = countRes.count;
          setRecruitmentCount(nextRecruitmentCount);
        }
      }

      let nextVisitorPendingCount = visitorPendingCount;
      if (canCreatePass && actualHasCompany) {
        const passesRes = await apiFetch<{ passes: AnyRecord[] }>("/api/hr/visitor/passes").catch(() => null);
        if (passesRes) {
          nextVisitorPendingCount = passesRes.passes.filter((p: any) => String(p.status) === "pending").length;
          setVisitorPendingCount(nextVisitorPendingCount);
        }
      }

      let nextLostCardReportedCount = lostCardReportedCount;
      if (canViewSecurityTab && actualHasCompany) {
        const lostRes = await apiFetch<{ reports: AnyRecord[] }>("/api/hr/security/lost-cards").catch(() => null);
        if (lostRes) {
          nextLostCardReportedCount = lostRes.reports.filter((r: any) => String(r.status) === "reported").length;
          setLostCardReportedCount(nextLostCardReportedCount);
        }
      }

      let nextMessagesCount = messagesCount;
      if (actualHasCompany) {
        const msgRes = await apiFetch<{ unreadCount: number }>("/api/messages/unread-count").catch(() => null);
        if (msgRes) {
          nextMessagesCount = msgRes.unreadCount;
          setMessagesCount(nextMessagesCount);
        }
      }

      let nextAuditCount = auditCount;
      const canViewAudit =
        ["admin", "human-resource", "it-admin", "it-administration"].includes(String(actualRole)) ||
        (String(actualRole) === "security" &&
          Boolean((nextProfile as any)?.isSeniorSecurity ?? (session?.user as any)?.isSeniorSecurity));
      if (actualHasCompany && canViewAudit) {
        const auditRes = await apiFetch<{ total: number }>("/api/profile/audit?page=1&limit=1").catch(() => null);
        if (auditRes) {
          nextAuditCount = Number(auditRes.total ?? 0);
          setAuditCount(nextAuditCount);
        }
      }

      profileHubCache = {
        userId: String(session?.user?.id ?? ""),
        profile: nextProfile,
        insights: nextInsights,
        approvals: nextApprovals,
        notifications: [],
        attendanceHistory: nextAttendanceHistory,
        leaveRequests: nextLeaveRequests,
        wfhRequests: nextWfhRequests,
        financeCount: nextFinanceCount,
        checkOutRequestCount: nextCheckOutRequestCount,
        removalRequestCount: nextRemovalRequestCount,
        removalPendingCount: nextRemovalPending,
        jobsCount: nextJobsCount,
        recruitmentCount: nextRecruitmentCount,
        visitorPendingCount: nextVisitorPendingCount,
        lostCardReportedCount: nextLostCardReportedCount,
        messagesCount: nextMessagesCount,
        auditCount: nextAuditCount,
        compactionActionCount: compactionActionCount,
        teamCompactionActionCount: teamCompactionActionCount,
        receivedReportActionCount: receivedReportActionCount,
        totalUpdatesCount: totalUpdatesCount,
        fetchedAt: Date.now(),
      };
    } finally {
      if (!silent) setLoading(false);
    }
  }

  async function reloadNotifications(page?: number, from?: string, to?: string) {
    const params = new URLSearchParams();
    params.set("page", String(page ?? notificationPage));
    params.set("limit", "15");
    const f = from ?? notificationFromDate;
    const t = to ?? notificationToDate;
    if (f) params.set("from", f);
    if (t) params.set("to", t);
    const res = await apiFetch<{ notifications: AnyRecord[]; total: number; page: number; totalPages: number; unreadCount: number }>(
      `/api/notifications?${params.toString()}`,
    ).catch(() => null);
    if (res) {
      setNotifications(res.notifications);
      setNotificationPage(res.page);
      setNotificationTotalPages(res.totalPages);
      setUnreadCount(res.unreadCount);
    }
  }

  const notificationSndRef = useRef<HTMLAudioElement | null>(null);
  const silentLoadThrottleRef = useRef(0);

  // Unlock audio on first user interaction (browsers block autoplay)
  useEffect(() => {
    const unlock = () => {
      const audio = new Audio("/sound/notification_sound.mp3");
      audio.volume = 0.01;
      audio.play().then(() => {
        audio.pause();
        audio.currentTime = 0;
        audio.volume = 1;
        notificationSndRef.current = audio;
      }).catch(() => {
        try { new AudioContext().resume(); } catch { }
      });
      document.removeEventListener("click", unlock);
    };
    document.addEventListener("click", unlock, { once: true });
  }, []);

  useEffect(() => {
    void load();
    void reloadNotifications();
  }, []);

  useEffect(() => {
    if (!profile?.id) return;
    let eventSource: EventSource | null = null;
    let mounted = true;

    const connect = () => {
      try {
        eventSource = new EventSource("/api/events", { withCredentials: true });

        eventSource.addEventListener("notification:new", () => {
          if (!mounted) return;
          console.log("SSE: ProfileHub notification:new received");
          if (notificationSndRef.current) {
            notificationSndRef.current.currentTime = 0;
            notificationSndRef.current.play().catch(() => { });
          } else {
            new Audio("/sound/notification_sound.mp3").play().catch((err) => console.warn("Notification sound unavailable:", err));
          }
          apiFetch<{ notifications: AnyRecord[]; unreadCount: number }>("/api/notifications?limit=1", undefined, { toast: false })
            .then((res) => {
              const latest = res.notifications?.[0];
              if (latest) showNotificationToast(String(latest.title ?? "Notification"), String(latest.body ?? ""));
              setUnreadCount(res.unreadCount);
            })
            .catch(() => { });
          void reloadNotifications();
          const now = Date.now();
          if (now - silentLoadThrottleRef.current > 3000) {
            silentLoadThrottleRef.current = now;
            void load(true);
          }
        });

        eventSource.addEventListener("message:new", (e: MessageEvent) => {
          if (!mounted) return;
          console.log("SSE: ProfileHub message:new received");
          if (notificationSndRef.current) {
            notificationSndRef.current.currentTime = 0;
            notificationSndRef.current.play().catch(() => { });
          } else {
            new Audio("/sound/notification_sound.mp3").play().catch((err) => console.warn("Notification sound unavailable:", err));
          }
          try {
            const data = JSON.parse(e.data);
            showNotificationToast(`Message from ${data.senderName}`, data.message);
          } catch (err) {
            showNotificationToast("New Message", "You have received a new message.");
          }
          apiFetch<{ unreadCount: number }>("/api/messages/unread-count", undefined, { toast: false })
            .then((res) => {
              if (mounted) setMessagesCount(res.unreadCount);
            })
            .catch(() => { });
          window.dispatchEvent(new CustomEvent("messages:refresh"));
        });

        eventSource.addEventListener("message:received", () => {
          if (!mounted) return;
          console.log("SSE: ProfileHub message:received received");
          window.dispatchEvent(new CustomEvent("messages:refresh"));
        });

        eventSource.addEventListener("message:read", () => {
          if (!mounted) return;
          console.log("SSE: ProfileHub message:read received");
          window.dispatchEvent(new CustomEvent("messages:refresh"));
        });

        eventSource.addEventListener("message:reaction", (e: MessageEvent) => {
          if (!mounted) return;
          console.log("SSE: ProfileHub message:reaction received");
          if (notificationSndRef.current) {
            notificationSndRef.current.currentTime = 0;
            notificationSndRef.current.play().catch(() => { });
          } else {
            new Audio("/sound/notification_sound.mp3").play().catch((err) => console.warn("Notification sound unavailable:", err));
          }
          try {
            const data = JSON.parse(e.data);
            showNotificationToast(`${data.reactorName} reacted ${data.emoji}`, "Reacted to a message");
          } catch {
            showNotificationToast("Reaction", "Someone reacted to a message");
          }
          window.dispatchEvent(new CustomEvent("messages:refresh"));
        });

        eventSource.addEventListener("user:online", () => {
          if (!mounted) return;
          window.dispatchEvent(new CustomEvent("messages:refresh"));
        });

        eventSource.addEventListener("user:offline", () => {
          if (!mounted) return;
          window.dispatchEvent(new CustomEvent("messages:refresh"));
        });

        eventSource.onerror = () => {
          if (mounted) {
            eventSource?.close();
            setTimeout(connect, 3000);
          }
        };
      } catch (err) {
        console.error("SSE connection failed:", err);
      }
    };

    connect();
    return () => {
      mounted = false;
      eventSource?.close();
    };
  }, [profile?.id]);

  async function markAllRead() {
    await apiFetch("/api/notifications", { method: "PATCH" });
    await reloadNotifications();
  }

  async function markNotificationRead(id: string) {
    await apiFetch(`/api/notifications/${id}`, { method: "PATCH" });
    await reloadNotifications();
  }

  async function deleteAllNotifications() {
    await apiFetch("/api/notifications", { method: "DELETE" });
    await reloadNotifications();
  }

  async function deleteNotification(id: string) {
    await apiFetch(`/api/notifications/${id}`, { method: "DELETE" });
    await reloadNotifications();
  }

  const timeline = useMemo(() => {
    const staticItems = [
      {
        title: "Account created",
        body: `${String(profile?.name ?? "User")} joined FlowZen.`,
        date: profile?.createdAt ? String(profile.createdAt) : undefined,
      },
      profile?.companyStatus && profile.companyStatus !== "none"
        ? {
          title: "Company status",
          body: `Company onboarding is ${String(profile.companyStatus)}.`,
          date: profile.updatedAt ? String(profile.updatedAt) : undefined,
        }
        : null,
      profile?.teamStatus && profile.teamStatus !== "none"
        ? {
          title: "Team status",
          body: `Team onboarding is ${String(profile.teamStatus)}.`,
          date: profile.updatedAt ? String(profile.updatedAt) : undefined,
        }
        : null,
    ].filter(Boolean) as { title: string; body: string; date?: string }[];

    const historyItems = ((profile?.membershipHistory as any) || [])
      .map((item: any) => {
        if (item.action === "board-invite" || item.action === "board-remove") {
          const boardName = item.board?.title || "a board";
          const inviter = item.inviter;
          const invitee = item.invitee;
          const currentName = String(profile?.name ?? "You");
          const currentRole = String(profile?.role ?? "user");
          const verb = item.action === "board-invite" ? "invited" : "removed";
          const title =
            item.action === "board-invite"
              ? "Board Invitation"
              : "Board Access Removed";

          if (inviter) {
            return {
              title,
              body: `${inviter.name}: ${inviter.role} has ${verb} you ${item.action === "board-invite" ? "to" : "from"} ${boardName}`,
              date: item.at ? String(item.at) : undefined,
            };
          }

          if (invitee) {
            return {
              title:
                item.action === "board-invite"
                  ? "Board Invitation Sent"
                  : "Board Member Removed",
              body: `${currentName}: ${currentRole} has ${verb} ${invitee.name} ${item.action === "board-invite" ? "to" : "from"} ${boardName}`,
              date: item.at ? String(item.at) : undefined,
            };
          }
        }

        if (item.action === "region-corrected") {
          const from = String(item.fromRegionLabel ?? "").trim();
          const to = String(item.toRegionLabel ?? "").trim();
          if (to) {
            return {
              title: "Region Corrected",
              body: from
                ? `Region changed from ${from} to ${to}${
                    item.reason ? ` — ${item.reason}` : ""
                  }`
                : `Region set to ${to}${item.reason ? ` — ${item.reason}` : ""}`,
              date: item.at ? String(item.at) : undefined,
            };
          }
        }

        const actionLabels: Record<string, string> = {
          "joined-company": "Joined company",
          "joined-team": "Joined team",
          "switched-team": "Switched team",
          "removed-team": "Was removed from team",
          "removed-company": "Was removed from company",
          "left-company": "Left company",
          "left-team": "Left team",
        };

        if (actionLabels[item.action]) {
          return {
            title: actionLabels[item.action],
            body: `User ${actionLabels[item.action].toLowerCase()}`,
            date: item.at ? String(item.at) : undefined,
          };
        }

        return null;
      })
      .filter(Boolean) as { title: string; body: string; date?: string }[];

    return [...staticItems, ...historyItems].sort((a, b) => {
      const dateA = a.date ? new Date(a.date).getTime() : 0;
      const dateB = b.date ? new Date(b.date).getTime() : 0;
      return dateB - dateA;
    });
  }, [profile]);

  return (
    <StoreNavContext.Provider value={setStoreView}>
    <StoreChromeContext.Provider
      value={{
        view: storeView,
        setView: setStoreView,
        canManage: canManageStore,
        approvalsCount: storeApprovalsCount,
        deliveryCount: storeDeliveryCount,
      }}
    >
    <main className="min-h-screen bg-[var(--c-bg)] text-[var(--c-text)] dark:bg-[#1a1a1a]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-white dark:bg-zinc-900 shadow-[10px_0_24px_-14px_rgba(151,163,184,0.65)] lg:flex dark:bg-[#000000] dark:border-r dark:border-zinc-800">
        <div className="shrink-0 p-4">
          <div className="flex items-center gap-2.5">
            <div className="relative h-8 w-8 overflow-hidden rounded-lg neu-avatar">
              <Image
                src="/Logos/logo.jpg"
                alt="FlowZen Logo"
                fill
                className="object-cover"
              />
            </div>
            <h1 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
              FlowZen
            </h1>
          </div>
          <div className="mt-4 flex items-center gap-2.5 rounded-xl neu-inset p-2.5 dark:bg-zinc-700">
            <AvatarBadge
              avatarUrl={avatarUrl}
              name={displayName}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-slate-900 capitalize dark:text-zinc-100">
                {displayName}
              </p>
              <p className="truncate text-[11px] text-slate-500 capitalize dark:text-zinc-400">
                {displayRole}
              </p>
            </div>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4 sidebar-scrollbar">
          <p className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">Users</p>
          <NavButton
            active={tab === "dashboard" || tab === "command-center"}
            icon={<LayoutDashboard size={16} />}
            label="Command Centre"
            onClick={() => setTab("command-center")}
          />
          <NavButton
            active={tab === "profile"}
            icon={<User size={16} />}
            label="Profile"
            onClick={() => setTab("profile")}
          />
          {/* {hasCompany ? (
            <NavButton
              active={tab === "document"}
              icon={<FileText size={16} />}
              label="Document Letters"
              onClick={() => setTab("document")}
            />
          ) : null} */}
          <NavButton
            active={tab === "timeline"}
            icon={<History size={16} />}
            label="Timeline"
            onClick={() => setTab("timeline")}
          />
          <NavButton
            active={tab === "onboarding"}
            icon={<ShieldCheck size={16} />}
            label="Onboarding"
            onClick={() => setTab("onboarding")}
          />
          <NavButton
            active={tab === "careers"}
            icon={<Briefcase size={16} />}
            label={`Careers${jobsCount ? ` (${jobsCount})` : ""}`}
            onClick={() => setTab("careers")}
          />
          {canViewMembersTab || canViewCompanyTabs ? (
            <>
              <div className="neu-divider my-2" />
              <div className="mb-1 flex items-center justify-between gap-2 px-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">Admin</p>
                {adminRegionBadge ? (
                  <span
                    title={adminRegionBadgeTitle}
                    className="rounded-md bg-[var(--c-bg-slate-50 dark:bg-zinc-800/60)] px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-zinc-700 dark:text-zinc-400"
                  >
                    {adminRegionBadge}
                  </span>
                ) : null}
              </div>
            </>
          ) : null}
          {canViewCompanyTabs ? (
            <NavButton
              active={tab === "feature-delegation"}
              icon={<Users size={16} />}
              label={`Feature Delegation${delegationSharedWithMeCount || delegationSharedByMeCount ? ` (${delegationSharedWithMeCount}/${delegationSharedByMeCount})` : ""}`}
              onClick={() => setTab("feature-delegation")}
            />
          ) : null}
          {canViewMembersTab ? (
            <NavButton
              active={tab === "members"}
              icon={<Users size={16} />}
              label={`Members${checkOutRequestCount + removalRequestCount ? ` (${checkOutRequestCount + removalRequestCount})` : ""}`}
              onClick={() => setTab("members")}
            />
          ) : null}
          {canViewCompanyTabs ? (
            <NavButton
              active={tab === "hr-policy"}
              icon={<ClipboardList size={16} />}
              label="HR Policy"
              onClick={() => setTab("hr-policy")}
            />
          ) : null}
          {canViewVisitorsTab ? (
            <NavButton
              active={tab === "visitors"}
              icon={<User size={16} />}
              label={`Visitors${visitorPendingCount ? ` (${visitorPendingCount})` : ""}`}
              onClick={() => setTab("visitors")}
            />
          ) : null}
          {canViewSecurityTab ? (
            <NavButton
              active={tab === "security"}
              icon={<ShieldCheck size={16} />}
              label={`Security${lostCardReportedCount ? ` (${lostCardReportedCount})` : ""}`}
              onClick={() => setTab("security")}
            />
          ) : null}
          {canViewCompanyTabs && (["admin", "human-resource", "project-manager", "qa-tester", "finance"].includes(String(role)) || actorIsSeniorSecurity) ? (
            <NavButton
              active={pathname?.startsWith("/recruitment") ?? false}
              icon={<Briefcase size={16} />}
              label={`Recruitment${recruitmentCount ? ` (${recruitmentCount})` : ""}`}
              onClick={() => router.push("/recruitment/candidates")}
            />
          ) : null}
          {canViewCompanyTabs ? (
            <NavButton
              active={(pathname?.startsWith("/crm") ?? false)}
              icon={<Users size={16} />}
              label="CRM"
              onClick={() => router.push("/crm/dashboard")}
            />
          ) : null}
          {false && hasCompany ? null : null}

          {canViewCompanyTabs ? (
            <NavButton
              active={tab === "store"}
              icon={<Package size={16} />}
              label={`Store${storeApprovalsCount ? ` (${storeApprovalsCount})` : ""}`}
              onClick={() => setStoreView("catalog")}
            />
          ) : null}
          {canViewCompanyTabs ? (
            <NavButton
              active={(tab === "it") || (pathname?.startsWith("/it") ?? false)}
              icon={<Wrench size={16} />}
              label="IT"
              onClick={() => {
                const isItStaff = ["it-admin", "it-administration"].includes(String(role));
                if (isItStaff) {
                  router.push("/it/board");
                } else {
                  setTab("it");
                }
              }}
            />
          ) : null}
          {canViewCompanyTabs ? (
            <NavButton
              active={tab === "documents"}
              icon={<FileText size={16} />}
              label="Documents"
              onClick={() => setTab("documents")}
            />
          ) : null}
          {canViewCompanyTabs ? (
            <NavButton
              active={tab === "approvals"}
              icon={<CheckSquare size={16} />}
              label={`Approvals ${approvals.length ? `(${approvals.length})` : ""}`}
              onClick={() => setTab("approvals")}
            />
          ) : null}
          <div className="neu-divider my-2" />
          <p className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">Continuity</p>
          <NavButton
            active={tab === "compactions"}
            icon={<CheckSquare size={16} />}
            label={`All Updates${totalUpdatesCount ? ` (${totalUpdatesCount})` : ""}`}
            onClick={() => setTab("compactions")}
          />
          <NavButton
            active={tab === "compactions"}
            icon={<CheckSquare size={16} />}
            label={`Compactions${compactionActionCount ? ` (${compactionActionCount})` : ""}`}
            onClick={() => setTab("compactions")}
          />
          {canViewCompanyTabs ? (
            <NavButton
              active={tab === "team-compactions"}
              icon={<ClipboardList size={16} />}
              label={`Team Compactions${teamCompactionActionCount ? ` (${teamCompactionActionCount})` : ""}`}
              onClick={() => setTab("team-compactions")}
            />
          ) : null}
          {canViewCompanyTabs ? (
            <NavButton
              active={tab === "received-team-compactions"}
              icon={<Users size={16} />}
              label={`Received Reports${receivedReportActionCount ? ` (${receivedReportActionCount})` : ""}`}
              onClick={() => setTab("received-team-compactions")}
            />
          ) : null}
          {canViewCompanyTabs ? (
            <NavButton
              active={tab === "messages"}
              icon={<MessageSquare size={16} />}
              label={`Messages${messagesCount ? ` (${messagesCount})` : ""}`}
              onClick={() => setTab("messages")}
            />
          ) : null}
          {canViewFinanceTab ? (
            <>
              <div className="neu-divider my-2" />
              <p className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">Finance</p>
              <NavButton
                active={tab === "finance"}
                icon={<Wallet size={16} />}
                label={`Finance${financeCount ? ` (${financeCount})` : ""}`}
                onClick={() => setTab("finance")}
              />
              {["finance", "admin"].includes(String(role)) ? (
                <NavButton
                  active={tab === "finance-policy"}
                  icon={<ShieldCheck size={16} />}
                  label="Finance Policy"
                  onClick={() => setTab("finance-policy")}
                />
              ) : null}
            </>
          ) : null}
          {canViewCompanyTabs ? (
            <NavButton
              active={tab === "attendance"}
              icon={<CalendarCheck size={16} />}
              label={`Attendance ${pendingAttendanceCount ? `(${pendingAttendanceCount})` : ""}`}
              onClick={() => setTab("attendance")}
            />
          ) : null}
          {canViewCompanyTabs ? (
            <NavButton
              active={tab === "calendar"}
              icon={<CalendarDays size={16} />}
              label="Calendar"
              onClick={() => setTab("calendar")}
            />
          ) : null}
          {canViewGamesTab ? (
            <NavButton
              active={tab === "games"}
              icon={<Gamepad2 size={16} />}
              label="Games"
              onClick={() => setTab("games")}
            />
          ) : null}
          <NavButton
            active={tab === "notifications"}
            icon={<Bell size={16} />}
            label={`Notifications ${unreadCount ? `(${unreadCount})` : ""}`}
            onClick={() => setTab("notifications")}
          />
          <Link
            className="mt-3 flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-400 transition-colors hover:bg-slate-50 hover:text-slate-600 dark:text-zinc-500 dark:hover:bg-zinc-700 dark:hover:text-zinc-400"
            href="/board/workspace"
          >
            <ChevronRight size={13} className="-ml-0.5" />
            Boards workspace
          </Link>
          <Link
            className="mt-1 flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-400 transition-colors hover:bg-slate-50 hover:text-slate-600 dark:text-zinc-500 dark:hover:bg-zinc-700 dark:hover:text-zinc-400"
            href="/board"
          >
            <ChevronRight size={13} className="-ml-0.5" />
            Back to boards
          </Link>
        </nav>
      </aside>

      <section className="lg:pl-64">
        {/* ── Header ── */}
        <div className="bg-white dark:bg-zinc-900 px-6 py-5 shadow-[0_1px_0_0_rgba(23,32,51,0.07)] sm:px-8 dark:bg-[#000000] dark:border-b dark:border-zinc-800">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                <AvatarBadge avatarUrl={avatarUrl} name={displayName} size="lg" />
                <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white dark:border-[#0a0a0a] bg-emerald-400" />
              </div>
              <div>
                <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
                  {displayName}
                </h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <span className="neu-chip inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-zinc-700 dark:text-zinc-400">
                    <ShieldCheck size={11} />
                    {displayRole}
                  </span>
                  <span className="text-xs text-slate-400 dark:text-zinc-500">
                    {String(profile?.email ?? session?.user?.email ?? "")}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {company?.name ? (
                <span className="neu-chip inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs text-slate-500 dark:bg-zinc-700 dark:text-zinc-400">
                  <Building2 size={12} />
                  {String(company.name)}
                </span>
              ) : null}
              {team?.name ? (
                <span className="neu-chip inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs text-slate-500 dark:bg-zinc-700 dark:text-zinc-400">
                  <Users size={12} />
                  {String(team.name)}
                </span>
              ) : null}
              {profile?.companyJoined ? (
                <span className="neu-chip inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs text-slate-500 dark:bg-zinc-700 dark:text-zinc-400">
                  <Calendar size={12} />
                  {new Date(profile.companyJoined as string | Date).toLocaleDateString("en-US", { month: "short", year: "numeric" })}
                </span>
              ) : null}
              {profile?.employmentType && profile?.employmentEndDate ? (
                <span className="neu-chip inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs text-slate-500 dark:bg-zinc-700 dark:text-zinc-400">
                  <Clock size={12} />
                  {formatDuration(profile)}
                </span>
              ) : null}
              {(() => {
                const endDateRaw = profile?.employmentEndDate;
                if (!endDateRaw) return null;
                const endDate = new Date(String(endDateRaw));
                const endLabel = endDate.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
                const state = exitStateLabel(String(endDateRaw));
                if (!state) return null;
                const isEnded = state.tone === "ended";
                const chipCls = isEnded
                  ? "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300"
                  : "text-amber-700 dark:text-amber-300";
                return (
                  <span title={`Employment end date: ${endLabel}`}
                    className={`neu-chip inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${chipCls}`}>
                    <Clock size={12} />
                    {state.label}
                  </span>
                );
              })()}
              <button
                className="neu-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 dark:border dark:border-zinc-800 dark:bg-transparent dark:text-zinc-400 dark:hover:bg-zinc-700"
                onClick={() => signOut({ callbackUrl: "/login" })}
              >
                <LogOut size={13} />
                Log out
              </button>
            </div>
          </div>

          {/* Mobile tabs */}
          <div className="mt-4 flex gap-1 overflow-x-auto lg:hidden">
            {mobileTabs.map((item) => {
              const label =
                item === "attendance" && pendingAttendanceCount > 0
                  ? `Attendance (${pendingAttendanceCount})`
                  : item === "members" && checkOutRequestCount + removalRequestCount > 0
                    ? `Members (${checkOutRequestCount + removalRequestCount})`
                    : item === "visitors" && visitorPendingCount > 0
                      ? `Visitors (${visitorPendingCount})`
                      : item === "security" && lostCardReportedCount > 0
                        ? `Security (${lostCardReportedCount})`
                        : item === "finance" && financeCount > 0
                          ? `Finance (${financeCount})`
                          : item === "approvals" && approvals.length > 0
                            ? `Approvals (${approvals.length})`
                            : item === "notifications" && unreadCount > 0
                              ? `Notifications (${unreadCount})`
                              : item === "careers" && jobsCount > 0
                                ? `Careers (${jobsCount})`
                                : item === "messages" && messagesCount > 0
                                  ? `Messages (${messagesCount})`
                                  : item === "finance-policy"
                                    ? "Finance Policy"
: item === "hr-policy"
                                    ? "HR Policy"
                                    : item === "feature-delegation"
                                      ? "Feature Delegation"
                                      : item === "team-compactions"
                                        ? `Team Compactions${teamCompactionActionCount ? ` (${teamCompactionActionCount})` : ""}`
                                        : item === "received-team-compactions"
                                          ? `Received Reports${receivedReportActionCount ? ` (${receivedReportActionCount})` : ""}`
                                          : item === "compactions"
                                            ? `Compactions${compactionActionCount ? ` (${compactionActionCount})` : ""}`
                                          : item === "command-center"
                                            ? "Command Centre"
                                            : item.charAt(0).toUpperCase() + item.slice(1);

              return (
                <button
                  className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors duration-100 ${tab === item
                    ? "neu-tab-pressed dark:bg-zinc-100 dark:text-zinc-900"
                    : "bg-[var(--c-bg-slate-50 dark:bg-zinc-800/60)] text-slate-600 hover:bg-[var(--c-bg-hover)] dark:bg-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-700"
                    }`}
                  key={item}
                  onClick={() => setTab(item)}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="bg-[var(--c-bg)] p-5 sm:p-6 dark:bg-[#1a1a1a]">
          {loading && !profile ? (
            <ProfileSkeleton />
          ) : (
            <>
              {showInvalidRoute ? (
                <div className="grid min-h-[60vh] place-items-center px-4">
                  <div className="max-w-md text-center">
                    <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-amber-50 dark:bg-amber-950">
                      <svg className="h-8 w-8 text-amber-500" fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z" />
                      </svg>
                    </div>
                    <h2 className="text-xl font-semibold text-slate-900 dark:text-zinc-100">Page not found</h2>
                    <p className="mt-1.5 text-sm text-slate-500 dark:text-zinc-400">The route <span className="font-medium text-slate-700 dark:text-zinc-300">/profile/{window.location.pathname.replace("/profile/", "")}</span> doesn't exist.</p>
                    <button
                      onClick={() => { router.push("/profile"); setShowInvalidRoute(false); }}
                      className="neu-btn neu-btn-primary mt-6 rounded-full px-4 py-2 text-sm font-medium dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                    >
                      Go to profile
                    </button>
                  </div>
                </div>
              ) : <>
                {tab === "dashboard" || tab === "command-center" ? (
                  LEADER_DASH_ROLES.has(String(role)) ? (
                    // The command centre is its own view. The legacy dashboard is
                    // still reachable at /profile/dashboard, but stacking the two
                    // on the command-centre route made one page carry two
                    // greetings, two sets of KPIs and two region readouts.
                    tab === "command-center" ? (
                      <CommandCenterHub />
                    ) : (
                      <DashboardTab
                        profile={profile}
                        insights={insights}
                        notifications={notifications}
                        approvals={approvals}
                        attendanceHistory={attendanceHistory}
                        leaveRequests={leaveRequests}
                        wfhRequests={wfhRequests}
                        financeCount={financeCount}
                        checkOutRequestCount={checkOutRequestCount}
                        removalRequestCount={removalRequestCount}
                        role={String(role)}
                        company={company}
                        showToast={showToast}
                      />
                    )
                  ) : (
                    <DashboardTab
                      profile={profile}
                      insights={insights}
                      notifications={notifications}
                      approvals={approvals}
                      attendanceHistory={attendanceHistory}
                      leaveRequests={leaveRequests}
                      wfhRequests={wfhRequests}
                      financeCount={financeCount}
                      checkOutRequestCount={checkOutRequestCount}
                      removalRequestCount={removalRequestCount}
                      role={String(role)}
                      company={company}
                      showToast={showToast}
                    />
                  )
                ) : null}

                {tab === "profile" ? (
                  <ProfileTab
                    profile={profile}
                    insights={insights}
                    refresh={load}
                    showToast={showToast}
                  />
                ) : null}

                {tab === "document" ? (
                  <DocumentLettersTab showToast={showToast} refresh={load} />
                ) : null}

                {tab === "timeline" ? (
                  canViewAuditCenter ? (
                    <AuditReportTab />
                  ) : (
                    <TimelineTab items={timeline} role={role} />
                  )
                ) : null}

                {tab === "onboarding" ? (
                  <OnboardingTab
                    profile={profile}
                    insights={insights}
                    role={String(role)}
                    refresh={load}
                    showToast={showToast}
                  />
                ) : null}

                {tab === "feature-delegation" && canViewCompanyTabs ? (
                  <FeatureDelegationWorkspace embedded />
                ) : null}

                {tab === "approvals" && canViewCompanyTabs ? (
                  <ApprovalsTab
                    approvals={approvals}
                    refresh={load}
                    showToast={showToast}
                  />
                ) : null}

                {tab === "members" && canViewMembersTab ? (
                  <MembersTab
                    actorRole={String(role)}
                    company={company}
                    showToast={showToast}
                    refresh={load}
                    regionOptions={
                      Array.isArray(company?.addresses) && (company.addresses as AnyRecord[]).length > 0
                        ? (company.addresses as AnyRecord[]).map((a: AnyRecord) => String(a.label ?? "")).filter(Boolean)
                        : company?.address
                          ? ["Main Office"]
                          : []
                    }
                  />
                ) : null}

                {tab === "documents" && (canViewCompanyTabs || canViewArchivedDocumentsTab) ? (
                  <>
                    <DocumentsTab
                      actorRole={String(role)}
                      readOnly={canViewArchivedDocumentsTab}
                      showToast={showToast}
                    />
                    {canViewCompanyTabs ? (
                      <div className="mt-6">
                        <MyLetters currentUserId={String(session?.user?.id ?? profile?.id ?? profile?._id ?? "")} />
                      </div>
                    ) : null}
                  </>
                ) : null}

                {tab === "careers" ? (
                  <CareersTab identityCode={String(profile?.companyIdentityCode ?? "")} />
                ) : null}

                {tab === "games" ? (
                  <GamesTab />
                ) : null}

                {tab === "messages" && canViewCompanyTabs ? (
                  <MessagesTab showToast={showToast} />
                ) : null}

                {tab === "notifications" ? (
                  <NotificationsTab
                    notifications={notifications}
                    markAllRead={markAllRead}
                    deleteAll={deleteAllNotifications}
                    markRead={markNotificationRead}
                    deleteOne={deleteNotification}
                    page={notificationPage}
                    totalPages={notificationTotalPages}
                    fromDate={notificationFromDate}
                    toDate={notificationToDate}
                    onPageChange={(p) => {
                      setNotificationPage(p);
                      reloadNotifications(p);
                    }}
                    onDateFilterChange={(from, to) => {
                      setNotificationFromDate(from);
                      setNotificationToDate(to);
                      setNotificationPage(1);
                      reloadNotifications(1, from, to);
                    }}
                  />
                ) : null}

                {tab === "finance" ? (
                  <FinanceTab actorRole={String(role)} profileId={String(profile?.id ?? session?.user?.id ?? "")} showToast={showToast} region={actorRegionLabel} regionOptions={Array.isArray(company?.addresses) && (company.addresses as AnyRecord[]).length > 0 ? (company.addresses as AnyRecord[]).map((a: AnyRecord) => String(a.label ?? "")).filter(Boolean) : company?.address ? ["Main Office"] : []} isOwner={actorIsCompanyOwner} delegationId={delegationId} delegationFeatureKey={delegationFeatureKey} />
                ) : null}

                {tab === "finance-policy" && canViewFinancePolicyTab ? (
                  <FinancePolicyTab actorRole={String(role)} profileId={String(profile?.id ?? session?.user?.id ?? "")} showToast={showToast} delegationFeatureKey={delegationFeatureKey} />
                ) : null}

                {tab === "hr-policy" && canViewCompanyTabs ? (
                  <HrPolicyTab company={company} profile={profile} insights={insights} actorRole={String(role)} refresh={load} showToast={showToast} />
                ) : null}

                {tab === "attendance" && canViewCompanyTabs ? (
                  <AttendanceTab profile={profile} showToast={showToast} />
                ) : null}

                {tab === "compactions" ? (
                  <CompactionsTab />
                ) : null}

                {tab === "team-compactions" && canViewCompanyTabs ? (
                  <TeamCompactionsTab />
                ) : null}

                {tab === "received-team-compactions" && canViewCompanyTabs ? (
                  <ReceivedTeamCompactionsTab />
                ) : null}

                {tab === "calendar" && canViewCompanyTabs ? (
                  <CompanyCalendarTab />
                ) : null}

                {tab === "security" && canViewSecurityTab ? (
                  <SecurityTab company={company} showToast={showToast} />
                ) : null}

                {tab === "visitors" && canViewVisitorsTab ? (
                  <VisitorsTab company={company} showToast={showToast} delegationFeatureKey={delegationFeatureKey} />
                ) : null}

                {tab === "store" && canViewCompanyTabs ? (
                  storeView === "cart" ? (
                    <StoreCartView />
                  ) : storeView === "orders" ? (
                    <StoreOrdersView />
                  ) : storeView === "approvals" ? (
                    <StoreApprovalsView onChanged={refreshStoreApprovals} />
                  ) : storeView === "manage" ? (
                    canManageStore ? <StoreManageView /> : null
                  ) : storeView === "delivery" ? (
                    canManageStore ? <StoreDeliveryView onChanged={refreshStoreDelivery} /> : null
                  ) : (
                    <StoreCatalog />
                  )
                ) : null}

                {tab === "it" && canViewCompanyTabs ? (
                  <ItTicketsView />
                ) : null}
              </>}
            </>
          )}
        </div>
      </section>
    </main>
    </StoreChromeContext.Provider>
    </StoreNavContext.Provider>
  );
}
