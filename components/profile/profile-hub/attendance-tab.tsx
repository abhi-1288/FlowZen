import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Calendar, Check, ChevronLeft, ChevronRight, Pen, X } from "lucide-react";
import { useSession } from "next-auth/react";
import { apiFetch } from "@/lib/client-utils";
import { ActionButton, AnyRecord } from "./shared";
import { LeaveModal, RequestsListModal } from "./attendance/modals/leave-modals";
import { HolidayModal, EditHolidayModal, AdminLeaveHistoryModal } from "./attendance/modals/holiday-modals";
import { WfhRequestModal, WfhRequestsListModal } from "./attendance/modals/wfh-modals";
import { CheckOutRequestModal, CheckOutRequestsListModal } from "./attendance/modals/checkout-modals";
import { CheckInRemovalRequestModal, CheckInRemovalRequestsListModal } from "./attendance/modals/removal-modals";
import { DayDetailsModal } from "./attendance/modals/day-details-modal";
import { AskModal, RequestsModal } from "./attendance/inline-modals";
import {
  getAttendanceStatus as getAttendanceStatusFn,
  getDateForDay as getDateForDayFn, getWfhDetail as getWfhDetailFn,
  isAttendanceEnabled as checkAttendanceEnabled,
  canExportAttendance as checkCanExport,
  isCompanyWfh as isCompanyWfhFn,
  isHoliday as isHolidayFn, isOnLeave as isOnLeaveFn, isOnWfh as isOnWfhFn,
  isOwnRequest as isOwnRequestFn,
  isPastDay as isPastDayFn, isPendingLeave as isPendingLeaveFn,
  isToday as isTodayFn, normalizeDate as normalizeDateFn,
} from "./attendance/utils";
import { isWeekendDate, weekendEntryForDate, weekendLabel, isHolidayWeekend } from "@/lib/weekends";
export function AttendanceTab({
  profile,
  showToast,
}: {
  profile: AnyRecord | null;
  showToast: (text: string, type?: "success" | "error") => void;
}) {
  const { data: session } = useSession();
  const [viewDate, setViewDate] = useState(new Date());
  const [isCheckingIn, setIsCheckingIn] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const [showRequestsModal, setShowRequestsModal] = useState(false);
  const [showLeaveHistoryModal, setShowLeaveHistoryModal] = useState(false);
  const [showEditHolidayModal, setShowEditHolidayModal] = useState(false);
  const [showDeleteHolidayConfirm, setShowDeleteHolidayConfirm] =
    useState(false);
  const [selectedHoliday, setSelectedHoliday] = useState<AnyRecord | null>(
    null,
  );
  const [holidayToDelete, setHolidayToDelete] = useState<AnyRecord | null>(
    null,
  );
  const [requests, setRequests] = useState<AnyRecord[]>([]);
  const [history, setHistory] = useState<AnyRecord[]>([]);
  const [holidays, setHolidays] = useState<AnyRecord[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [serverToday, setServerToday] = useState<Date | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [wfhCheckInMode, setWfhCheckInMode] = useState<string>("all-day");
  const [weekendCheckInEnabled, setWeekendCheckInEnabled] = useState(false);
  const [companyWfhDates, setCompanyWfhDates] = useState<{ date: string; reason: string }[]>([]);
  const [companyWeekendDates, setCompanyWeekendDates] = useState<{ date: string; reason?: string }[]>([]);
  const [companyWeekendExclusions, setCompanyWeekendExclusions] = useState<{ date: string; reason?: string }[]>([]);
  const [removalRequests, setRemovalRequests] = useState<AnyRecord[]>([]);
  const [myRemovalRequests, setMyRemovalRequests] = useState<AnyRecord[]>([]);
  const [wfhDays, setWfhDays] = useState(0);
  const [wfhPeriod, setWfhPeriod] = useState("monthly");
  const [remainingWfhDays, setRemainingWfhDays] = useState(0);
  const currentMonthStart = new Date();
  currentMonthStart.setDate(1);
  const [exportFrom, setExportFrom] = useState(currentMonthStart.toISOString().slice(0, 10));
  const [exportTo, setExportTo] = useState(new Date().toISOString().slice(0, 10));
  const [exporting, setExporting] = useState(false);
  const [exportOwnRegion, setExportOwnRegion] = useState("");
  const [exportRegion, setExportRegion] = useState("");
  const [exportRegions, setExportRegions] = useState<{ region: string; approvers: AnyRecord[] }[]>([]);
  const [exportApprover, setExportApprover] = useState("");
  const [exportRequests, setExportRequests] = useState<AnyRecord[]>([]);
  const [requestingExportAccess, setRequestingExportAccess] = useState(false);
  const [incomingExportRequests, setIncomingExportRequests] = useState<AnyRecord[]>([]);
  const [leavePolicy, setLeavePolicy] = useState<AnyRecord | null>(null);
  const [wfhRequests, setWfhRequests] = useState<AnyRecord[]>([]);
  const [checkOutRequests, setCheckOutRequests] = useState<AnyRecord[]>([]);
  const [showCheckOutRequestsModal, setShowCheckOutRequestsModal] = useState(false);
  const [showWfhFormModal, setShowWfhFormModal] = useState(false);
  const [showWfhRequestsModal, setShowWfhRequestsModal] = useState(false);
  const [showAskModal, setShowAskModal] = useState(false);
  const [showCheckOutRequestModal, setShowCheckOutRequestModal] = useState(false);
  const [showRemovalRequestModal, setShowRemovalRequestModal] = useState(false);
  const [removalPreselectId, setRemovalPreselectId] = useState("");
  const [showRemovalListModal, setShowRemovalListModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [wfhRejectingId, setWfhRejectingId] = useState<string | null>(null);
  const [wfhRejectionReason, setWfhRejectionReason] = useState("");
  const [minWorkHours, setMinWorkHours] = useState(8);
  const normalizeDate = (date: Date) => normalizeDateFn(date);
  const attendanceStartDate = useMemo(() => {
    const parseDate = (value: unknown) => {
      if (!value) return null;
      const date = new Date(String(value));
      return Number.isNaN(date.getTime()) ? null : normalizeDate(date);
    };
    const companyJoined = parseDate(profile?.companyJoined);
    const teamJoined = parseDate(profile?.teamJoined);
    const createdAt = parseDate(profile?.createdAt);
    return (
      companyJoined || teamJoined || createdAt || normalizeDate(new Date(0))
    );
  }, [profile]);
  const loadData = async () => {
    const [hRes,, rRes, holRes, wfhRes, wfhReqRes, coRes] = await Promise.all([
      apiFetch<{ history: AnyRecord[]; today?: string }>(
        "/api/attendance/checkin",
      ).catch(() => ({ history: [] as AnyRecord[], today: undefined })),
      apiFetch<{ checkout: AnyRecord[] }>("/api/attendance/checkout").catch(() => ({ checkout: [] as AnyRecord[] })),
      apiFetch<{ requests: AnyRecord[] }>("/api/attendance/leave").catch(
        () => ({ requests: [] as AnyRecord[] }),
      ),
      apiFetch<{ holidays: AnyRecord[] }>("/api/attendance/holidays").catch(
        () => ({ holidays: [] as AnyRecord[] }),
      ),
      apiFetch<{ wfhDays: number; wfhPeriod: string; wfhCheckInMode?: string; weekendCheckInEnabled?: boolean; wfhDates?: { date: string; reason: string }[]; weekendDates?: { date: string; reason?: string }[]; weekendExclusions?: { date: string; reason?: string }[] }>("/api/company/wfh").catch(
        () => ({ wfhDays: 0, wfhPeriod: "monthly" as string, wfhCheckInMode: "all-day", wfhDates: [], weekendDates: [], weekendExclusions: [] }),
      ),
      apiFetch<{ requests: AnyRecord[] }>("/api/attendance/wfh").catch(
        () => ({ requests: [] as AnyRecord[] }),
      ),
      apiFetch<{ requests: AnyRecord[] }>("/api/attendance/checkout-request").catch(
        () => ({ requests: [] as AnyRecord[] }),
      ),
    ]);
    setHistory(hRes.history);
    setMinWorkHours((hRes as any).minWorkHours ?? 8);
    setRequests(rRes.requests);
    setWfhRequests(wfhReqRes?.requests ?? []);
    setCheckOutRequests(coRes?.requests ?? []);
    setLeavePolicy((rRes as { leavePolicy?: AnyRecord | null }).leavePolicy ?? null);
    setHolidays(holRes.holidays);
    setWfhCheckInMode(wfhRes.wfhCheckInMode ?? "all-day");
    setWeekendCheckInEnabled((wfhRes as any).weekendCheckInEnabled === true);
    setCompanyWfhDates((wfhRes as any).wfhDates ?? []);
    setCompanyWeekendDates((wfhRes as any).weekendDates ?? []);
    setCompanyWeekendExclusions((wfhRes as any).weekendExclusions ?? []);
    setWfhDays(wfhRes.wfhDays ?? 0);
    setWfhPeriod(wfhRes.wfhPeriod ?? "monthly");
    setRemainingWfhDays(Math.max(0, Number((wfhReqRes as any)?.wfhPolicy?.remainingWfhDays ?? 0)));
    if (hRes.today) {
      const today = new Date(hRes.today);
      if (!Number.isNaN(today.getTime())) {
        setServerToday(today);
      }
    }
  };
  const isAttendanceEnabled = checkAttendanceEnabled(profile);
  const canExportAttendance = checkCanExport(profile);
  const isFinanceExporter = String(profile?.role ?? "") === "finance";
  const isOtherRegionExport = isFinanceExporter && Boolean(exportRegion) && exportRegion.toLowerCase() !== exportOwnRegion.toLowerCase();
  const approvedExportRequest = exportRequests.find((item) =>
    item.status === "approved" &&
    String(item.region).toLowerCase() === exportRegion.toLowerCase() &&
    String(item.from).slice(0, 10) === exportFrom &&
    String(item.to).slice(0, 10) === exportTo,
  );
  const pendingExportRequest = exportRequests.find((item) =>
    item.status === "pending" &&
    String(item.region).toLowerCase() === exportRegion.toLowerCase() &&
    String(item.from).slice(0, 10) === exportFrom &&
    String(item.to).slice(0, 10) === exportTo,
  );
  useEffect(() => {
    if (!canExportAttendance || !isFinanceExporter) return;
    apiFetch<{ ownRegion: string; regions: { region: string; approvers: AnyRecord[] }[]; requests: AnyRecord[] }>("/api/attendance/export-request", undefined, { toast: false })
      .then((result) => {
        setExportOwnRegion(result.ownRegion ?? "");
        setExportRegion((current) => current || result.ownRegion || "");
        setExportRegions(result.regions ?? []);
        setExportRequests(result.requests ?? []);
      })
      .catch(() => undefined);
  }, [canExportAttendance, isFinanceExporter]);
  useEffect(() => {
    const role = String(profile?.role ?? "");
    if (!canExportAttendance || !["admin", "human-resource"].includes(role)) return;
    apiFetch<{ requests: AnyRecord[] }>("/api/attendance/export-request", undefined, { toast: false })
      .then((result) => setIncomingExportRequests(result.requests ?? []))
      .catch(() => undefined);
  }, [canExportAttendance, profile?.role]);

  // Members fetch their own removal requests for the Requests picker; the
  // `requests` inbox is only populated for reviewers.
  const refreshRemovalRequests = async () => {
    const result = await apiFetch<{ requests: AnyRecord[]; own?: AnyRecord[] }>(
      "/api/attendance/delete-request",
      undefined,
      { toast: false },
    ).catch(() => undefined);
    if (result) {
      setRemovalRequests(result.requests ?? []);
      setMyRemovalRequests(result.own ?? []);
    }
  };

  useEffect(() => {
    refreshRemovalRequests();
  }, [profile?.role]);

  const decideRemovalRequest = async (id: string, action: "approve" | "reject", reason = "", adminId = "") => {
    try {
      await apiFetch(`/api/attendance/delete-request/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action, reason, ...(adminId ? { adminId } : {}) }),
      });
      setRemovalRequests((current) => current.filter((item) => String(item.id) !== id));
      setMyRemovalRequests((current) => current.filter((item) => String(item.id) !== id));
      showToast(
        action === "approve" ? "Removal approved and forwarded." : "Removal request rejected.",
        "success",
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update the removal request.", "error");
    }
  };

  const decideExportRequest = async (id: string, action: "approve" | "reject") => {
    try {
      await apiFetch(`/api/attendance/export-request/${id}`, { method: "PATCH", body: JSON.stringify({ action }) });
      setIncomingExportRequests((current) => current.map((item) => String(item.id) === id ? { ...item, status: action === "approve" ? "approved" : "rejected" } : item));
      showToast(action === "approve" ? "Attendance export approved." : "Attendance export rejected.", "success");
    } catch {
      showToast("Could not update the export request.", "error");
    }
  };

  const requestOtherRegionExport = async () => {
    if (!exportRegion || !exportApprover || !exportFrom || !exportTo) {
      showToast("Select dates, a region, and an HR/Admin head.", "error");
      return;
    }
    setRequestingExportAccess(true);
    try {
      await apiFetch("/api/attendance/export-request", {
        method: "POST",
        body: JSON.stringify({ from: exportFrom, to: exportTo, region: exportRegion, approverId: exportApprover }),
      });
      const refreshed = await apiFetch<{ requests: AnyRecord[] }>("/api/attendance/export-request", undefined, { toast: false });
      setExportRequests(refreshed.requests ?? []);
      showToast("Export approval request sent.", "success");
    } catch {
      showToast("Could not request regional export access.", "error");
    } finally {
      setRequestingExportAccess(false);
    }
  };

  const exportAttendance = async () => {
    if (!exportFrom || !exportTo) {
      showToast("Select a start and end date.", "error");
      return;
    }
    if (isOtherRegionExport && !approvedExportRequest) {
      showToast(pendingExportRequest ? "This export is waiting for approval." : "Request approval before exporting another region.", "error");
      return;
    }
    setExporting(true);
    try {
      const params = new URLSearchParams({ from: exportFrom, to: exportTo });
      if (isOtherRegionExport && approvedExportRequest) {
        params.set("region", exportRegion);
        params.set("requestId", String(approvedExportRequest.id ?? approvedExportRequest._id ?? ""));
      }
      const res = await fetch(
        `/api/attendance/export?${params.toString()}`,
      );
      if (!res.ok) {
        // A plain navigation would dump this JSON in the browser.
        let message = "Could not export attendance.";
        try {
          const data = await res.json();
          if (data?.error) message = String(data.error);
        } catch {
          /* keep the default message */
        }
        showToast(message, "error");
        return;
      }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = /filename="?([^"]+)"?/i.exec(disposition);
      const filename = match?.[1] ?? `attendance-${exportFrom}-to-${exportTo}.csv`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast("Attendance CSV downloaded.", "success");
    } catch {
      showToast("Could not export attendance.", "error");
    } finally {
      setExporting(false);
    }
  };
  useEffect(() => {
    if (!isAttendanceEnabled) return;
    loadData();
  }, [isAttendanceEnabled]);
  useEffect(() => {
    if (serverToday) {
      setViewDate(serverToday);
    }
  }, [serverToday]);
  const handleCheckIn = async () => {
    if (todayLeave) {
      showToast(
        "You are on approved leave today. Check-in is disabled.",
        "error",
      );
      return;
    }
    setIsCheckingIn(true);
    try {
      await apiFetch("/api/attendance/checkin", { method: "POST" });
      loadData();
      showToast("Checked in successfully!");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to check in",
        "error",
      );
    } finally {
      setIsCheckingIn(false);
    }
  };
  const handleCheckOut = async () => {
    setIsCheckingIn(true);
    try {
      await apiFetch("/api/attendance/checkout", { method: "POST" });
      loadData();
      showToast("Checked out successfully!");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to check out", "error");
    } finally {
      setIsCheckingIn(false);
    }
  };
  const handleApprove = async (id: string, assignedAdmin?: string) => {
    try {
      await apiFetch(`/api/attendance/leave/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "approve", ...(assignedAdmin ? { assignedAdmin } : {}) }),
      });
      loadData();
      showToast("Request approved.");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to approve",
        "error",
      );
    }
  };
  const handleReject = async () => {
    if (!rejectingId) return;
    try {
      await apiFetch(`/api/attendance/leave/${rejectingId}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "reject", reason: rejectionReason }),
      });
      loadData();
      showToast("Request rejected.");
      setRejectingId(null);
      setRejectionReason("");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to reject",
        "error",
      );
    }
  };
  const handleWfhApprove = async (id: string) => {
    try {
      await apiFetch(`/api/attendance/wfh/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "approve" }),
      });
      loadData();
      showToast("WFH request approved.");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to approve WFH",
        "error",
      );
    }
  };
  const handleWfhReject = async () => {
    if (!wfhRejectingId) return;
    try {
      await apiFetch(`/api/attendance/wfh/${wfhRejectingId}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "reject", reason: wfhRejectionReason }),
      });
      loadData();
      showToast("WFH request rejected.");
      setWfhRejectingId(null);
      setWfhRejectionReason("");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to reject WFH",
        "error",
      );
    }
  };
  const handleRevoke = async (id: string) => {
    try {
      await apiFetch(`/api/attendance/leave/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "revoke" }),
      });
      loadData();
      showToast("Leave request revoked.");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to revoke",
        "error",
      );
    }
  };
  const handleWfhRevoke = async (id: string) => {
    try {
      await apiFetch(`/api/attendance/wfh/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "revoke" }),
      });
      loadData();
      showToast("WFH request revoked.");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to revoke WFH",
        "error",
      );
    }
  };
  const handleEditHoliday = async (
    holiday: AnyRecord,
    updates: {
      title?: string;
      description?: string;
      startDate?: string;
      endDate?: string;
    },
  ) => {
    try {
      await apiFetch("/api/attendance/holidays", {
        method: "PUT",
        body: JSON.stringify({ id: holiday._id, ...updates }),
      });
      loadData();
      showToast("Holiday updated.");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to update holiday",
        "error",
      );
    }
  };
  const handleDeleteHoliday = async (holiday: AnyRecord) => {
    try {
      await apiFetch("/api/attendance/holidays", {
        method: "DELETE",
        body: JSON.stringify({ id: holiday._id }),
      });
      loadData();
      showToast("Holiday deleted.");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to delete holiday",
        "error",
      );
    }
  };
  const requestHolidayDelete = (holiday: AnyRecord) => {
    setHolidayToDelete(holiday);
    setShowDeleteHolidayConfirm(true);
  };
  const month = viewDate.getMonth();
  const year = viewDate.getFullYear();
  const monthNames = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const prevMonth = () => {
    setViewDate(new Date(year, month - 1, 1));
  };
  const nextMonth = () => {
    setViewDate(new Date(year, month + 1, 1));
  };
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = new Date(year, month, 1).getDay();
  const days: any[] = [];
  for (let i = 0; i < firstDay; i++) {
    days.push(null);
  }
  for (let i = 1; i <= daysInMonth; i++) {
    days.push(i);
  }
  const numWeeks = Math.ceil(days.length / 7);
  const serverTodayDate = useMemo(() => {
    return normalizeDate(serverToday ?? new Date());
  }, [serverToday]);
  const todayDate = serverTodayDate;
  const getDateForDay = (day: number | null) => getDateForDayFn(day, year, month);
  const isBeforeAttendanceStart = (day: number | null) => {
    const date = getDateForDayFn(day, year, month);
    if (!date) return false;
    return date.getTime() < attendanceStartDate.getTime();
  };
  const isToday = (day: number | null) => isTodayFn(day, month, year, todayDate);
  const getAttendanceStatus = (day: number | null) => getAttendanceStatusFn(day, history, minWorkHours, year, month);
  const isPastDay = (day: number | null) => isPastDayFn(day, todayDate, year, month);
  const isWeekend = (day: number | null) => {
    const date = getDateForDayFn(day, year, month);
    if (!date) return false;
    return isWeekendDate(date, {
      weekendEntries: companyWeekendDates,
      weekendExclusions: companyWeekendExclusions,
    });
  };
  const selectedWeekendEntry = selectedDate
    ? weekendEntryForDate(selectedDate, {
        weekendEntries: companyWeekendDates,
        weekendExclusions: companyWeekendExclusions,
      })
    : null;
  const selectedIsWeekend = selectedDate
    ? isWeekendDate(selectedDate, {
        weekendEntries: companyWeekendDates,
        weekendExclusions: companyWeekendExclusions,
      })
    : false;
  const currentUserId = session?.user?.id;
  const isOwnRequest = (req: any) => isOwnRequestFn(req, currentUserId);
  const isOnLeave = (day: number | null) => isOnLeaveFn(day, requests, currentUserId, year, month);
  const isOnWfh = (day: number | null) => isOnWfhFn(day, wfhRequests, currentUserId, year, month);
  const isPendingLeave = (day: number | null) => isPendingLeaveFn(day, requests, currentUserId, year, month);
  const isHoliday = (day: number | null) => isHolidayFn(day, holidays, year, month);
  const getWfhDetail = (day: number | null) => getWfhDetailFn(day, wfhRequests, year, month);
  const isCompanyWfh = (day: number | null) => isCompanyWfhFn(day, companyWfhDates, year, month);
  const todayLeave = requests.some((req: any) => {
    if (req.status !== "approved" || !isOwnRequest(req)) return false;
    const start = new Date(req.startDate);
    const end = new Date(req.endDate);
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
    return todayDate >= start && todayDate <= end;
  });
  const todayAttendance = history.find((entry: any) => {
    const entryDate = normalizeDate(new Date(entry.date));
    return entryDate.getTime() === todayDate.getTime();
  }) ?? null;
  const remainingPaidLeaveDays = Math.max(0, Number(leavePolicy?.remainingPaidLeaveDays ?? 0));
  const paidLeaveDays = Math.max(0, Number(leavePolicy?.paidLeaveDays ?? 0));
  const paidLeavePeriod = String(leavePolicy?.paidLeavePeriod ?? "monthly");
  const canAskPaidLeave = String(profile?.role ?? "") !== "admin" && remainingPaidLeaveDays > 0;
  const isTodayWfh = useMemo(() => {
    const todayTime = todayDate.getTime();
    return wfhRequests.some((req: any) => {
      if (req.status !== "approved") return false;
      const start = new Date(req.startDate);
      const end = new Date(req.endDate);
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
      return todayTime >= start.getTime() && todayTime <= end.getTime();
    });
  }, [wfhRequests, todayDate]);
  // Day-off gate mirrors the check-in API: weekend and holiday-weekend dates
  // block check-in unless the HR policy allows it or an approved WFH request
  // covers today.
  const todayIsWeekend = isWeekendDate(todayDate, {
    weekendEntries: companyWeekendDates,
    weekendExclusions: companyWeekendExclusions,
  });
  const weekendCheckInBlocked = todayIsWeekend && !weekendCheckInEnabled && !isTodayWfh;
  const weekDays = ["SUN.", "Mon.", "Tue.", "Wed.", "Thr.", "Fri.", "Sat."];
  if (!isAttendanceEnabled) {
    return (
      <section className="rounded-xl neu-card p-5">
        <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
          <p className="text-4xl font-extrabold tracking-tight text-slate-900">
            {todayDate.toLocaleDateString()}
          </p>
          <p className="max-w-md text-sm text-slate-500">
            Join a company or team to access attendance, leave, and holiday
            features. Right now only the current date is shown.
          </p>
        </div>
    </section>
  );
}
  return (
    <>
      {incomingExportRequests.some((item) => item.status === "pending") ? (
        <section className="mb-5 rounded-xl neu-card p-5">
          <div className="mb-3">
            <h3 className="text-base font-semibold">Regional Attendance Export Requests</h3>
            <p className="text-sm text-slate-500">Review Finance requests before they can download another region&apos;s attendance.</p>
          </div>
          <div className="space-y-2">
            {incomingExportRequests.filter((item) => item.status === "pending").map((item) => (
              <div key={String(item.id)} className="flex flex-wrap items-center justify-between gap-3 rounded-lg neu-inset px-3 py-3 text-sm">
                <div>
                  <p className="font-medium">{String((item.requester as AnyRecord | undefined)?.name ?? "Finance user")} requested {String(item.region)}</p>
                  <p className="text-xs text-slate-500">{String(item.from).slice(0, 10)} to {String(item.to).slice(0, 10)}</p>
                </div>
                <div className="flex gap-2">
                  <ActionButton variant="approve" onClick={() => decideExportRequest(String(item.id), "approve")}>Approve</ActionButton>
                  <ActionButton variant="secondary" onClick={() => decideExportRequest(String(item.id), "reject")}>Reject</ActionButton>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
      <section className="rounded-xl neu-card p-5">
        <div className="mb-6 flex items-center justify-between flex-wrap gap-4">
          <div>
            <h3 className="text-xl font-semibold">Attendance Tracker</h3>
            <p className="text-sm text-slate-500">
              Monitor your daily presence and check-in history.
            </p>
          </div>
          {canExportAttendance ? (
            <div className="flex flex-wrap items-end gap-2 rounded-lg neu-inset px-3 py-2">
              <label className="text-xs font-medium text-slate-600">
                From
                <input
                  className="mt-1 block rounded-md neu-inset px-2 py-1.5 text-sm text-slate-900"
                  type="date"
                  value={exportFrom}
                  onChange={(event) => setExportFrom(event.target.value)}
                />
              </label>
              <label className="text-xs font-medium text-slate-600">
                To
                <input
                  className="mt-1 block rounded-md neu-inset px-2 py-1.5 text-sm text-slate-900"
                  type="date"
                  value={exportTo}
                  onChange={(event) => setExportTo(event.target.value)}
                />
              </label>
              {isFinanceExporter ? (
                <>
                  <label className="text-xs font-medium text-slate-600">
                    Region
                    <select
                      className="mt-1 block max-w-[170px] rounded-md neu-inset px-2 py-1.5 text-sm text-slate-900"
                      value={exportRegion || exportOwnRegion}
                      onChange={(event) => {
                        setExportRegion(event.target.value);
                        setExportApprover("");
                      }}
                    >
                      {exportRegions.length === 0 && exportOwnRegion ? <option value={exportOwnRegion}>{exportOwnRegion} (my region)</option> : null}
                      {exportRegions.map((item) => <option key={item.region} value={item.region}>{item.region}{item.region.toLowerCase() === exportOwnRegion.toLowerCase() ? " (my region)" : ""}</option>)}
                    </select>
                  </label>
                  {isOtherRegionExport ? (
                    <>
                      <label className="text-xs font-medium text-slate-600">
                        Approver
                        <select
                          className="mt-1 block max-w-[190px] rounded-md neu-inset px-2 py-1.5 text-sm text-slate-900"
                          value={exportApprover}
                          onChange={(event) => setExportApprover(event.target.value)}
                        >
                          <option value="">Select HR/Admin head</option>
                          {(exportRegions.find((item) => item.region === exportRegion)?.approvers ?? []).map((approver) => (
                            <option key={String(approver.id)} value={String(approver.id)}>{String(approver.name)} ({String(approver.role).replaceAll("-", " ")})</option>
                          ))}
                        </select>
                      </label>
                      <ActionButton variant="secondary" className="px-3" onClick={requestOtherRegionExport} type="button" disabled={requestingExportAccess || Boolean(pendingExportRequest) || Boolean(approvedExportRequest)}>
                        {approvedExportRequest ? "Approved" : pendingExportRequest ? "Pending approval" : requestingExportAccess ? "Requesting…" : "Request access"}
                      </ActionButton>
                    </>
                  ) : null}
                </>
              ) : null}
              <ActionButton
                variant="approve"
                className="px-3"
                onClick={exportAttendance}
                type="button"
                disabled={exporting || (isOtherRegionExport && !approvedExportRequest)}
              >
                {exporting ? "Exporting…" : "Export CSV"}
              </ActionButton>
            </div>
          ) : null}
          <div className="flex gap-2 flex-wrap">
            <ActionButton
              variant="secondary"
              onClick={() => setShowAskModal(true)}
            >
              Ask
            </ActionButton>
            <ActionButton
              variant="secondary"
              onClick={() => setShowViewModal(true)}
              className="relative"
            >
              Requests
              {(() => {
                const totalPending =
                  requests.filter((r) =>
                    ["pending", "hr-approved", "manager-approved"].includes(String(r.status))
                  ).length +
                  wfhRequests.filter((r) =>
                    ["pending", "manager-approved", "hr-approved"].includes(String(r.status))
                  ).length +
                  removalRequests.length +
                  myRemovalRequests.filter((r: any) => String(r.status ?? "pending") === "pending").length;
                return totalPending > 0 ? (
                  <span className="neu-btn neu-btn-danger absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full text-[10px]">
                    {totalPending}
                  </span>
                ) : null;
              })()}
            </ActionButton>
            {profile?.role === "admin" && (
              <ActionButton
                variant="secondary"
                onClick={() => setShowLeaveHistoryModal(true)}
              >
                Manage Holidays
              </ActionButton>
            )}
            {(wfhCheckInMode === "all-day" || isTodayWfh) && (
              todayAttendance && !todayAttendance.checkOut ? (
                <div className="flex gap-2">
                  <ActionButton
                    variant="primary"
                    disabled={isCheckingIn}
                    onClick={handleCheckOut}
                    title="Check out for today"
                  >
                    {isCheckingIn ? "Processing..." : "Check Out"}
                  </ActionButton>
                  <ActionButton
                    variant="secondary"
                    disabled={isCheckingIn}
                    onClick={handleCheckOut}
                    title="Overtime check-out"
                  >
                    {isCheckingIn ? "Processing..." : "Overtime Out"}
                  </ActionButton>
                </div>
              ) : (!todayAttendance && !isHoliday(todayDate.getDate())) ? (
                <div className="flex gap-2">
                  <ActionButton
                    variant="approve"
                    disabled={isCheckingIn || todayLeave || weekendCheckInBlocked}
                    onClick={handleCheckIn}
                    title={
                      todayLeave
                        ? "Today is approved leave, check-in disabled."
                        : isHoliday(todayDate.getDate())
                          ? "Today is a holiday, check-in disabled."
                          : weekendCheckInBlocked
                            ? "Today is a weekend (day off), check-in disabled."
                            : "Check in for today."
                    }
                  >
                    {isCheckingIn
                      ? "Checking..."
                      : todayLeave
                        ? "On Leave"
                        : weekendCheckInBlocked
                          ? "Day Off"
                          : "Check In"}
                  </ActionButton>
                  <ActionButton
                    variant="secondary"
                    disabled={isCheckingIn || todayLeave || weekendCheckInBlocked}
                    onClick={handleCheckIn}
                    title="Overtime check-in"
                  >
                    {isCheckingIn
                      ? "Checking..."
                      : todayLeave
                        ? "On Leave"
                        : weekendCheckInBlocked
                          ? "Day Off"
                          : "Overtime In"}
                  </ActionButton>
                </div>
              ) : null
            )}
          </div>
        </div>
        <div className="mb-6 rounded-lg neu-inset px-4 py-3 text-sm text-slate-700">
          Paid leave policy:{" "}
          <span className="font-semibold text-slate-950">
            {paidLeaveDays} day{paidLeaveDays === 1 ? "" : "s"} {paidLeavePeriod}
          </span>
          . Remaining:{" "}
          <span className="font-semibold text-slate-950">
            {remainingPaidLeaveDays} day{remainingPaidLeaveDays === 1 ? "" : "s"}
          </span>
          .
        </div>
        <div className="mb-6 rounded-lg neu-inset px-4 py-3 text-sm text-slate-700">
          WFH policy:{" "}
          <span className="font-semibold text-slate-950">
            {wfhDays} day{wfhDays === 1 ? "" : "s"} {wfhPeriod}
          </span>
          . Remaining:{" "}
          <span className="font-semibold text-slate-950">
            {remainingWfhDays} day{remainingWfhDays === 1 ? "" : "s"}
          </span>
          .
        </div>
        <AskModal
          isOpen={showAskModal}
          onClose={() => setShowAskModal(false)}
          showToast={showToast}
          canAskPaidLeave={canAskPaidLeave}
          remainingWfhDays={remainingWfhDays}
          profile={profile}
          onLeave={() => { setShowAskModal(false); setShowLeaveModal(true); }}
          onWfh={() => { setShowAskModal(false); setShowWfhFormModal(true); }}
          onCheckout={() => { setShowAskModal(false); setShowCheckOutRequestModal(true); }}
          onRemoval={() => { setShowAskModal(false); setRemovalPreselectId(""); setShowRemovalRequestModal(true); }}
          removalPending={myRemovalRequests.filter((r: any) => String(r.status ?? "pending") === "pending").length}
        />
        <RequestsModal
          isOpen={showViewModal}
          onClose={() => setShowViewModal(false)}
          pendingLeave={requests.filter((r) =>
            ["pending", "hr-approved", "manager-approved"].includes(String(r.status)),
          ).length}
          pendingWfh={wfhRequests.filter((r) =>
            ["pending", "manager-approved", "hr-approved"].includes(String(r.status)),
          ).length}
          checkOutCount={checkOutRequests.filter((r: any) => r.status === "pending").length}
          removalCount={removalRequests.length + myRemovalRequests.filter((r: any) => String(r.status ?? "pending") === "pending").length}
          onLeaveClick={() => { setShowViewModal(false); setShowRequestsModal(true); }}
          onWfhClick={() => { setShowViewModal(false); setShowWfhRequestsModal(true); }}
          onCheckoutClick={() => { setShowViewModal(false); setShowCheckOutRequestsModal(true); }}
          onRemovalClick={() => { setShowViewModal(false); setShowRemovalListModal(true); }}
        />
        {showLeaveModal && (
          <LeaveModal
            onClose={() => setShowLeaveModal(false)}
            onRefresh={loadData}
            showToast={showToast}
            leavePolicy={leavePolicy}
            currentUserId={session?.user?.id ? String(session.user.id) : undefined}
            currentUserRole={String(profile?.role ?? "")}
          />
        )}
        {showHolidayModal && (
          <HolidayModal
            onClose={() => setShowHolidayModal(false)}
            onRefresh={loadData}
            showToast={showToast}
          />
        )}
        {showLeaveHistoryModal && (
          <AdminLeaveHistoryModal
            requests={requests}
            holidays={holidays}
            onClose={() => setShowLeaveHistoryModal(false)}
            onEditHoliday={(holiday) => {
              setSelectedHoliday(holiday);
              setShowEditHolidayModal(true);
            }}
            onDeleteHoliday={requestHolidayDelete}
            onAddHoliday={() => {
              setShowLeaveHistoryModal(false);
              setShowHolidayModal(true);
            }}
          />
        )}
        {showEditHolidayModal && selectedHoliday && (
          <EditHolidayModal
            holiday={selectedHoliday}
            onClose={() => {
              setShowEditHolidayModal(false);
              setSelectedHoliday(null);
            }}
            onSave={async (updates) => {
              if (!selectedHoliday) return;
              await handleEditHoliday(selectedHoliday, updates);
            }}
            onDelete={async () => {
              if (selectedHoliday) {
                await handleDeleteHoliday(selectedHoliday);
                setShowEditHolidayModal(false);
                setSelectedHoliday(null);
              }
            }}
            showToast={showToast}
          />
        )}
        {showDeleteHolidayConfirm && holidayToDelete && (
          <div className="fixed inset-0 z-[90] grid place-items-center neu-overlay p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 p-6 shadow-xl ring-1 ring-slate-200">
              <h3 className="text-xl font-bold text-slate-900">
                Confirm Delete
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                Delete holiday "{String(holidayToDelete.title)}"? This action
                cannot be undone.
              </p>
              <div className="mt-6 flex gap-3">
                <ActionButton
                  variant="secondary"
                  className="flex-1"
                  type="button"
                  onClick={() => setShowDeleteHolidayConfirm(false)}
                >
                  Cancel
                </ActionButton>
                <button
                  type="button"
                  onClick={async () => {
                    await handleDeleteHoliday(holidayToDelete);
                    setShowDeleteHolidayConfirm(false);
                    setHolidayToDelete(null);
                  }}
                  className="neu-btn neu-btn-danger flex-1 rounded-lg px-4 py-2 text-sm font-medium"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}
        {showRequestsModal && (
          <RequestsListModal
            requests={requests}
            onClose={() => setShowRequestsModal(false)}
            onApprove={handleApprove}
            onReject={(id) => setRejectingId(id)}
            onRevoke={handleRevoke}
            currentUserId={session?.user?.id}
            userRole={String(profile?.role ?? "")}
            onViewDay={(dateStr) => {
              setShowRequestsModal(false);
              setShowLeaveModal(false);
              setSelectedDate(new Date(dateStr));
            }}
          />
        )}
        {rejectingId && (
          <div className="fixed inset-0 z-[70] grid place-items-center neu-overlay p-4 backdrop-blur-md">
            <div className="w-full max-w-md animate-in zoom-in-95 fade-in duration-200 rounded-2xl bg-white dark:bg-zinc-900 p-6 shadow-xl ring-1 ring-slate-200">
              <h3 className="text-xl font-bold text-slate-900">
                Reject Request
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Please provide a reason for rejection.
              </p>
              <div className="mt-6 space-y-4">
                <textarea
                  required
                  rows={4}
                  placeholder="Reason for rejection (required)..."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="neu-inset w-full rounded-xl p-4 text-sm transition-all resize-none"
                />
                <div className="flex gap-3 pt-2">
                  <ActionButton
                    variant="secondary"
                    className="flex-1"
                    onClick={() => {
                      setRejectingId(null);
                      setRejectionReason("");
                    }}
                  >
                    Cancel
                  </ActionButton>
                  <button
                    disabled={!rejectionReason.trim()}
                    onClick={handleReject}
                    className="neu-btn neu-btn-danger flex-1 rounded-xl py-3 text-sm font-semibold transition shadow-lg shadow-rose-500/20"
                  >
                    Reject Request
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        {showCheckOutRequestModal && (
          <CheckOutRequestModal
            history={history}
            onClose={() => setShowCheckOutRequestModal(false)}
            onRefresh={loadData}
            showToast={showToast}
          />
        )}
        {showCheckOutRequestsModal && (
          <CheckOutRequestsListModal
            requests={checkOutRequests}
            onClose={() => setShowCheckOutRequestsModal(false)}
          />
        )}
        {showRemovalRequestModal && (
          <CheckInRemovalRequestModal
            history={history}
            preselectedId={removalPreselectId}
            onClose={() => { setShowRemovalRequestModal(false); setRemovalPreselectId(""); }}
            onRefresh={async () => { await loadData(); await refreshRemovalRequests(); }}
            showToast={showToast}
          />
        )}
        {showRemovalListModal && (
          <CheckInRemovalRequestsListModal
            requests={removalRequests}
            own={myRemovalRequests}
            isFinance={String(profile?.role ?? "") === "finance"}
            onApprove={(id, adminId) => decideRemovalRequest(id, "approve", "", adminId)}
            onReject={(id, reason) => decideRemovalRequest(id, "reject", reason)}
            onClose={() => setShowRemovalListModal(false)}
          />
        )}
        {showWfhFormModal && (
          <WfhRequestModal
            onClose={() => setShowWfhFormModal(false)}
            onRefresh={loadData}
            showToast={showToast}
            currentUserId={session?.user?.id ? String(session.user.id) : undefined}
            currentUserRole={String(profile?.role ?? "")}
          />
        )}
        {showWfhRequestsModal && (
          <WfhRequestsListModal
            requests={wfhRequests}
            onClose={() => setShowWfhRequestsModal(false)}
            onApprove={handleWfhApprove}
            onReject={(id) => setWfhRejectingId(id)}
            onRevoke={handleWfhRevoke}
            currentUserId={session?.user?.id}
            userRole={String(profile?.role ?? "")}
          />
        )}
        {wfhRejectingId && (
          <div className="fixed inset-0 z-[70] grid place-items-center neu-overlay p-4 backdrop-blur-md">
            <div className="w-full max-w-md animate-in zoom-in-95 fade-in duration-200 rounded-2xl bg-white dark:bg-zinc-900 p-6 shadow-xl ring-1 ring-slate-200">
              <h3 className="text-xl font-bold text-slate-900">
                Reject WFH Request
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Please provide a reason for rejection.
              </p>
              <div className="mt-6 space-y-4">
                <textarea
                  required
                  rows={4}
                  placeholder="Reason for rejection (required)..."
                  value={wfhRejectionReason}
                  onChange={(e) => setWfhRejectionReason(e.target.value)}
                  className="neu-inset w-full rounded-xl p-4 text-sm transition-all resize-none"
                />
                <div className="flex gap-3 pt-2">
                  <ActionButton
                    variant="secondary"
                    className="flex-1"
                    onClick={() => {
                      setWfhRejectingId(null);
                      setWfhRejectionReason("");
                    }}
                  >
                    Cancel
                  </ActionButton>
                  <button
                    disabled={!wfhRejectionReason.trim()}
                    onClick={handleWfhReject}
                    className="neu-btn neu-btn-danger flex-1 rounded-xl py-3 text-sm font-semibold transition shadow-lg shadow-rose-500/20"
                  >
                    Reject Request
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        <div className="mb-8 flex flex-col items-center justify-center gap-4">
          <div className="flex items-center gap-4">
            <ActionButton onClick={prevMonth} variant="secondary" className="h-10 w-12" aria-label="Previous month">
              <ChevronLeft size={20} />
            </ActionButton>
            <div className="flex items-center overflow-hidden rounded-xl border border-[var(--c-border-light)] shadow-sm dark:border-zinc-800">
              <div className="border-r border-[var(--c-border-light)] bg-[var(--c-bg-slate-50 dark:bg-zinc-800/60)] px-6 py-2.5 text-xs font-bold uppercase tracking-widest text-slate-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                {monthNames[month]}
              </div>
              <div className="bg-white dark:bg-zinc-900 px-6 py-2.5 text-xs font-bold uppercase tracking-widest text-slate-900 dark:bg-black dark:text-zinc-100">
                {year}
              </div>
            </div>
            <ActionButton onClick={nextMonth} variant="secondary" className="h-10 w-12" aria-label="Next month">
              <ChevronRight size={20} />
            </ActionButton>
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--c-border-light)] bg-gradient-to-br from-rose-50 via-white to-emerald-50 p-4 dark:border-zinc-800 dark:from-[#180007] dark:via-black dark:to-[#00130e]">
          <div className="grid grid-cols-7 gap-3">
            {weekDays.map((wd, i) => (
              <div
                key={wd}
                className={`flex flex-col gap-3 rounded-2xl p-2 pb-6 transition-all ${i === 0 ? "bg-rose-50/50 text-rose-600 border border-rose-100/50 dark:bg-[#180007] dark:text-pink-500 dark:border-pink-950" : "bg-emerald-50/50 text-emerald-600 border border-emerald-100/50 dark:bg-[#00130e] dark:text-emerald-500 dark:border-emerald-950" }`}
              >
                <span className="text-center text-[10px] font-black uppercase tracking-tighter sm:text-xs">
                  {wd}
                </span>
                <div className="space-y-2">
                  {Array.from({ length: numWeeks }).map((_, rowIndex) => {
                    const dayIndex = rowIndex * 7 + i;
                    const day = days[dayIndex];
                    if (day === undefined) return null;
                    const today = isToday(day);
                    const attStatus = getAttendanceStatus(day);
                    const checkedIn = attStatus === 'present' || attStatus === 'half-day';
                    const attAbsentStatus = attStatus === 'absent';
                    const halfDayStatus = attStatus === 'half-day';
                    const leave = isOnLeave(day);
                    const wfh = isOnWfh(day);
                    const companyWfh = isCompanyWfh(day);
                    const pendingLeave = isPendingLeave(day);
                    const holiday = isHoliday(day);
                    const past = isPastDay(day);
                    const weekend = isWeekend(day);
                    const beforeStart = isBeforeAttendanceStart(day);
                    const missed =
                      past &&
                      !checkedIn &&
                      !leave &&
                      !wfh &&
                      !companyWfh &&
                      !holiday &&
                      !pendingLeave &&
                      !weekend &&
                      !beforeStart;
                    return (
                      <div
                        key={rowIndex}
                        onClick={() => {
                          const date = getDateForDay(day);
                          if (date && !isBeforeAttendanceStart(day)) {
                            // Close other modals so the day details are visible
                            setShowLeaveModal(false);
                            setShowRequestsModal(false);
                            setRejectingId(null);
                            setSelectedDate(date);
                          }
                        }}
                        role={day ? "button" : undefined}
                        tabIndex={day ? 0 : undefined}
                        className={`relative cursor-pointer grid h-10 w-full place-items-center rounded-xl text-xs font-bold sm:h-14 sm:text-sm transition-all ${day ? beforeStart ? "bg-[var(--c-bg-slate-50 dark:bg-zinc-800/60)] text-slate-400 border-[var(--c-border-light)] dark:bg-zinc-900 dark:text-zinc-600 dark:border-zinc-800" : pendingLeave ? "bg-amber-50 text-amber-900 border-amber-200 dark:bg-[#2a2300] dark:text-amber-500 dark:border-amber-700" : holiday ? "bg-fuchsia-100 text-fuchsia-700 border-fuchsia-200 dark:bg-[#25000d] dark:text-pink-500 dark:border-pink-900" : halfDayStatus ? "bg-amber-100 text-amber-700 border-amber-200 dark:bg-[#2a2300] dark:text-amber-500 dark:border-amber-700" : attAbsentStatus ? "bg-rose-50 text-rose-600 border-rose-200 dark:bg-[#25000d] dark:text-pink-500 dark:border-pink-900" : today ? checkedIn ? "bg-sky-100 text-sky-700 border-sky-200 inner dark:bg-[#001b2a] dark:text-sky-400 dark:border-sky-800" : "bg-[var(--c-bg-slate-100 dark:bg-zinc-800)] text-rose-600 border-rose-200 dark:bg-black dark:text-pink-500 dark:border-pink-900" : checkedIn ? "bg-emerald-100 text-emerald-900 border-emerald-200 dark:bg-[#00251b] dark:text-emerald-500 dark:border-emerald-800" : companyWfh ? "bg-teal-100 text-teal-700 border-teal-200 dark:bg-[#00251f] dark:text-teal-400 dark:border-teal-800" : wfh ? "bg-[var(--color-primary-bg)] text-[var(--color-primary-dark)] border-[var(--color-primary-bg)] " : leave ? "bg-pink-100 text-pink-700 border-emerald-200 dark:bg-[#00251b] dark:text-emerald-400 dark:border-emerald-800" : weekend ? "bg-slate-100 text-slate-500 border-slate-300 border-dashed ring-1 ring-inset ring-slate-200 dark:bg-zinc-900 dark:text-zinc-500 dark:border-zinc-700 dark:ring-zinc-800" : missed ? "bg-[var(--c-bg-slate-100 dark:bg-zinc-800)] text-rose-600 border-rose-200 dark:bg-black dark:text-pink-500 dark:border-pink-900" : "neu-card border-[var(--c-border-light)] text-slate-700 dark:bg-black dark:border-zinc-800 dark:text-zinc-300" : "opacity-0" }`}
                      >
                        {day}
                        {(day && (getWfhDetail(day) || isOnWfh(day) || companyWfh)) && (
                          <span className="absolute left-1 top-1 rounded-full p-0.5 shadow-sm">
                            <Pen className="h-3 w-3 text-emerald-600" />
                          </span>
                        )}
                        {day &&
                          (pendingLeave ||
                            holiday ||
                            leave ||
                            halfDayStatus ||
                            attAbsentStatus ||
                            (today && !checkedIn) ||
                            (past && checkedIn) ||
                            missed) && (
                            <span className="absolute right-1 top-1 rounded-full p-0.5">
                              {pendingLeave ? (
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                              ) : holiday ? (
                                <Calendar className="h-3.5 w-3.5 text-fuchsia-600" />
                              ) : attAbsentStatus ? (
                                <X className="h-3.5 w-3.5 text-rose-600" />
                              ) : leave ? (
                                <Check className="h-3.5 w-3.5 text-pink-600" />
                              ) : halfDayStatus ? (
                                <Check className="h-3.5 w-3.5 text-amber-600" />
                              ) : today && !checkedIn ? (
                                <X className="h-3.5 w-3.5 text-rose-600" />
                              ) : missed ? (
                                <X className="h-3.5 w-3.5 text-rose-600" />
                              ) : (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              )}
                            </span>
                          )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-6 text-xs font-semibold text-slate-600 bg-[var(--c-bg-slate-50 dark:bg-zinc-800/60)] py-3 px-6 rounded-full w-fit mx-auto border border-[var(--c-border-light)] dark:text-zinc-400 dark:bg-zinc-900 dark:border-zinc-800">
          <div className="flex items-center gap-2"><span className="h-3.5 w-3.5 rounded-full bg-emerald-100 border border-emerald-300 dark:bg-emerald-950/50 dark:border-emerald-700"></span> Present</div>
          <div className="flex items-center gap-2"><span className="h-3.5 w-3.5 rounded-full bg-amber-100 border border-amber-300 dark:bg-amber-950/50 dark:border-amber-700"></span> Half-Day</div>
          <div className="flex items-center gap-2"><span className="h-3.5 w-3.5 rounded-full bg-[var(--color-primary-bg)] border border-[var(--color-primary-light)]"></span> WFH</div>
          <div className="flex items-center gap-2"><span className="h-3.5 w-3.5 rounded-full bg-pink-100 border border-emerald-300 dark:bg-[#00251b] dark:border-emerald-700"></span> Leave</div>
          <div className="flex items-center gap-2"><span className="h-3.5 w-3.5 rounded-full bg-rose-50 border border-rose-300 dark:bg-rose-950/50 dark:border-rose-700"></span> Absent</div>
          <div className="flex items-center gap-2"><span className="h-3.5 w-3.5 rounded-full bg-fuchsia-100 border border-fuchsia-300 dark:bg-fuchsia-950/50 dark:border-fuchsia-700"></span> Holiday</div>
          <div className="flex items-center gap-2"><span className="h-3.5 w-3.5 rounded-full bg-slate-100 border border-dashed border-slate-400 dark:bg-zinc-900 dark:border-zinc-600"></span> Weekend</div>
        </div>
      </section>
      {selectedDate && (
        <DayDetailsModal
          date={selectedDate}
          onClose={() => setSelectedDate(null)}
          history={history}
          requests={requests}
          holidays={holidays}
          wfhRequests={wfhRequests}
          companyWfhDates={companyWfhDates}
          minWorkHours={minWorkHours}
          isWeekend={selectedIsWeekend}
          weekendReason={weekendLabel(selectedWeekendEntry)}
          weekendIsHoliday={isHolidayWeekend(selectedWeekendEntry)}
          removalRequests={myRemovalRequests}
          onOpenRemoval={(attendanceId) => {
            setSelectedDate(null);
            setRemovalPreselectId(attendanceId);
            setShowRemovalRequestModal(true);
          }}
        />
      )}
    </>
  );
}
