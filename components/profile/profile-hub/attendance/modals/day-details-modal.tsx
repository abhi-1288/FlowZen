import { Pen } from "lucide-react";
import { AnyRecord } from "../../shared";

export function DayDetailsModal({
  date,
  onClose,
  history,
  requests,
  holidays,
  wfhRequests = [],
  companyWfhDates = [],
  minWorkHours = 8,
  isWeekend = false,
  weekendReason = "",
  weekendIsHoliday = false,
  removalRequests = [],
  onOpenRemoval,
}: {
  date: Date;
  onClose: () => void;
  history: AnyRecord[];
  requests: AnyRecord[];
  holidays: AnyRecord[];
  wfhRequests?: AnyRecord[];
  companyWfhDates?: { date: string; reason: string }[];
  minWorkHours?: number;
  isWeekend?: boolean;
  weekendReason?: string;
  weekendIsHoliday?: boolean;
  removalRequests?: AnyRecord[];
  onOpenRemoval?: (attendanceId: string) => void;
}) {
  const attendance = history.find((h: any) => {
    const d = new Date(h.date);
    d.setHours(0, 0, 0, 0);
    return d.getTime() === date.getTime();
  });

  // The member's own removal request for this record, if one was already sent.
  const removalRequest = attendance
    ? removalRequests.find((r: any) => {
        const requestId = String(r.attendanceId ?? "");
        if (requestId && requestId === String((attendance as any)._id ?? "")) return true;
        const d = new Date(String(r.date));
        d.setHours(0, 0, 0, 0);
        return d.getTime() === date.getTime();
      })
    : undefined;
  const removalStatus = String((removalRequest as any)?.status ?? "");

  const slotStatus = (slot: unknown) => String((slot as AnyRecord | undefined)?.status ?? "pending");

  const leave = requests.find((r: any) => {
    const start = new Date(String(r.startDate));
    const end = new Date(String(r.endDate));
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
    return date >= start && date <= end;
  });

  const holiday = holidays.find((h: any) => {
    const start = new Date(String(h.startDate));
    const end = new Date(String(h.endDate));
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
    return date >= start && date <= end;
  });

  const approvedWfh = wfhRequests.find((r: any) => {
    if (r.status !== "approved") return false;
    const start = new Date(String(r.startDate));
    const end = new Date(String(r.endDate));
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
    return date >= start && date <= end;
  });

  const companyWfh = companyWfhDates.find((d) => {
    const dDate = new Date(d.date);
    dDate.setHours(0, 0, 0, 0);
    return dDate.getTime() === date.getTime();
  });

  return (
    <div className="fixed inset-0 z-[100] grid place-items-center neu-overlay p-4 backdrop-blur-md">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-900 p-6 text-slate-900 shadow-xl ring-1 ring-slate-200 dark:bg-black dark:text-zinc-100 dark:ring-zinc-700">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold">{date.toLocaleDateString()}</h3>
          <button onClick={onClose} className="text-sm text-slate-500 hover:text-slate-800 font-medium dark:text-zinc-400 dark:hover:text-zinc-100">
            Close
          </button>
        </div>

        <div className="space-y-4">
          {approvedWfh && (
            <div className="rounded-xl border border-[var(--color-primary-bg)] bg-[var(--color-primary-bg)]/50 p-4 dark:bg-[#00251b]">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-[var(--color-primary-dark)] flex items-center gap-1.5">
                  <Pen className="h-4 w-4 text-[var(--color-primary)]" /> Work From Home (Approved)
                </p>
                <span className="rounded-full bg-[var(--color-primary-bg)] px-2 py-0.5 text-xs font-bold text-[var(--color-primary-dark)]">
                  Approved
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-700 dark:text-zinc-300">
                {String((approvedWfh as any).reason ?? "")}
              </p>
              <p className="mt-2 text-xs text-slate-500 dark:text-zinc-400">
                Duration: {String((approvedWfh as any).duration ?? "")} day(s)
              </p>
            </div>
          )}

          {!approvedWfh && companyWfh && (
            <div className="rounded-xl border border-teal-100 bg-teal-50/50 p-4 dark:border-teal-900 dark:bg-[#00251f]">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-teal-800 flex items-center gap-1.5">
                  <Pen className="h-4 w-4 text-teal-600" /> Company WFH Day
                </p>
                <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs font-bold text-teal-700 dark:bg-teal-950 dark:text-teal-400">
                  Company
                </span>
              </div>
              {companyWfh.reason && (
                <p className="mt-1 text-sm text-slate-700 dark:text-zinc-300">{companyWfh.reason}</p>
              )}
            </div>
          )}

          {isWeekend && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-zinc-700 dark:bg-zinc-800/50">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-slate-800 dark:text-zinc-100">
                  {weekendIsHoliday ? "Holiday Weekend" : "Weekend"}
                </p>
                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-bold text-slate-700 dark:bg-zinc-700 dark:text-zinc-300">
                  Day off
                </span>
              </div>
              {weekendReason && (
                <p className="mt-1 text-sm text-slate-700 dark:text-zinc-300">{weekendReason}</p>
              )}
            </div>
          )}

          {attendance ? (
            <div className="rounded-xl border border-[var(--c-border-light)] p-4 dark:border-zinc-800">
              <div className="flex justify-between">
                <p className="text-sm font-bold text-slate-900 dark:text-zinc-100">Check-in</p>
                <p className="text-sm text-slate-600 dark:text-zinc-400">
                  {new Date(String(attendance.checkIn)).toLocaleTimeString()}
                </p>
              </div>
              <br />
              <hr />
              <br />
              <div className="flex justify-between">
                <p className="text-sm font-bold text-slate-900 dark:text-zinc-100">Check-out</p>
                <p className="text-sm text-slate-600 dark:text-zinc-400">
                  {attendance.checkOut ? new Date(String(attendance.checkOut)).toLocaleTimeString() : "--"}
                </p>
              </div>
              {Boolean(attendance.checkOut) && (() => {
                const diff = new Date(String(attendance.checkOut)).getTime() - new Date(String(attendance.checkIn)).getTime();
                const mins = Math.round(diff / 60000);
                const display = mins < 60 ? `${mins} min` : `${(mins / 60).toFixed(1).replace(/\.0$/, '')} hrs`;
                const hrs = diff / 3600000;
                const threshold = minWorkHours / 2;
                const statusInfo = hrs < threshold
                  ? { label: 'Absent', className: 'text-rose-600 bg-rose-50 border border-rose-200' }
                  : hrs < minWorkHours
                    ? { label: 'Half-Day', className: 'text-amber-600 bg-amber-50 border border-amber-200' }
                    : { label: 'Present', className: 'text-emerald-600 bg-emerald-50 border border-emerald-200' };
                const overtimeHrs = Math.max(0, hrs - minWorkHours);
                const overtimeDisplay = overtimeHrs > 0 ? Math.round(overtimeHrs * 60) + " min" : "No overtime";
                return (
                  <>
                    <br />
                    <hr />
                    <br />
                    <div className="flex justify-between">
                      <p className="text-sm font-bold text-slate-900 dark:text-zinc-100">Hours</p>
                      <p className="text-sm font-semibold text-emerald-600">{display}</p>
                    </div>
                    <br />
                    <hr />
                    <br />
                    <div className="flex justify-between items-center">
                      <p className="text-sm font-bold text-slate-900 dark:text-zinc-100">Status</p>
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${statusInfo.className}`}>{statusInfo.label}</span>
                    </div>
                    <br />
                    <hr />
                    <br />
                    <div className="flex justify-between items-center">
                      <p className="text-sm font-bold text-slate-900 dark:text-zinc-100">Overtime</p>
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${overtimeHrs > 0 ? "text-amber-700 bg-amber-50 border border-amber-200" : "text-slate-500 bg-slate-50 border border-slate-200"}`}>
                        {overtimeHrs > 0 ? overtimeDisplay : "No overtime"}
                      </span>
                    </div>
                  </>
                );
              })()}
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--c-border-light)] p-4 dark:border-zinc-800">
              <p className="text-sm font-bold text-slate-900 dark:text-zinc-100">No attendance recorded</p>
            </div>
          )}

          {attendance && onOpenRemoval ? (
            <>
              {removalRequest ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-900 dark:bg-[#252000]">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-amber-800">Attendance removal request</p>
                    <span className={`rounded-full px-2 py-1 text-xs font-bold ${removalStatus === "approved" ? "bg-emerald-100 text-emerald-700 dark:bg-[#00251b]" : removalStatus === "rejected" ? "bg-rose-100 text-rose-700 dark:bg-rose-950/50" : "bg-amber-100 text-amber-700 dark:bg-amber-950/50"}`}>
                      {removalStatus || "pending"}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700 dark:text-zinc-300">
                    {String((removalRequest as any).reason ?? "")}
                  </p>
                  <div className="mt-2 space-y-1 text-xs text-slate-500 dark:text-zinc-400">
                    <p>Finance review: {slotStatus((removalRequest as any).financeApproval)}</p>
                    {Boolean((removalRequest as any).teamOwnerRequired) && (
                      <p>Team owner approval: {slotStatus((removalRequest as any).teamOwnerApproval)}</p>
                    )}
                    <p>Admin approval: {slotStatus((removalRequest as any).adminApproval)}</p>
                  </div>
                </div>
              ) : null}
              {!removalRequest || removalStatus === "rejected" ? (
                <div className="rounded-xl border border-[var(--c-border-light)] p-4 dark:border-zinc-800">
                  <p className="text-sm font-bold text-slate-900 dark:text-zinc-100">Wrong check-in or check-out?</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                    e.g. a check-in made on a day off. Finance reviews your request first, then your team owner and a regional admin.
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenRemoval(String((attendance as any)._id ?? ""))}
                    className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-400"
                  >
                    Request removal
                  </button>
                </div>
              ) : null}
            </>
          ) : null}

          {leave && (
            <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-4 dark:border-emerald-900 dark:bg-[#00251b]">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-emerald-800">Leave</p>
                {Boolean((leave as any).halfDay) && (
                  <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-bold text-amber-700 dark:bg-[#2a2300] dark:text-amber-500">
                    Half-day
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-slate-700 dark:text-zinc-300">
                {String((leave as any).reason ?? "")}
              </p>
              <p className="mt-2 text-xs text-slate-500 dark:text-zinc-400">
                Duration: {String((leave as any).duration ?? "")} day(s) \u2022
                Status: {String((leave as any).status ?? "")}
              </p>
            </div>
          )}
          {holiday && (
            <div className="rounded-xl border border-fuchsia-100 bg-fuchsia-50/50 p-4 dark:border-pink-900 dark:bg-[#25000d]">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-fuchsia-800">Holiday</p>
                  <p className="mt-1 text-base font-semibold text-slate-900 dark:text-zinc-100">
                    {String((holiday as any).title ?? "Company holiday")}
                  </p>
                </div>
                <span className="rounded-full bg-fuchsia-100 px-2 py-1 text-xs font-bold text-fuchsia-700 dark:bg-pink-950 dark:text-pink-400">
                  Holiday
                </span>
              </div>
              {((holiday as any).description ?? "") && (
                <p className="mt-3 text-sm text-slate-700 dark:text-zinc-300">
                  {String((holiday as any).description)}
                </p>
              )}
              <p className="mt-2 text-xs text-slate-500 dark:text-zinc-400">
                Duration: {String((holiday as any).duration ?? "")} day(s)
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
