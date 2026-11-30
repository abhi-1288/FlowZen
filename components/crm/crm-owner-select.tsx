"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "@/lib/client-utils";

type OwnerUser = {
  id: string;
  name: string;
  email?: string;
  role: string;
  regionLabel?: string;
};

type AssignDirectory = {
  ownRegion?: string;
  region?: string;
  regions?: string[];
  members?: OwnerUser[];
};

type CrmOwnerSelectProps = {
  label: string;
  value: string;
  onChange: (id: string) => void;
  currentUser?: { id: string; name: string; role: string };
  className?: string;
};

/**
 * Full app-role list from the User model. `others` is offered as
 * "Other role users" so non-standard roles are never hidden from CRM forms.
 */
const ROLE_OPTIONS = [
  { value: "admin", label: "Admin" },
  { value: "employee", label: "Employee" },
  { value: "finance", label: "Finance" },
  { value: "human-resource", label: "Human Resource" },
  { value: "it-admin", label: "IT Admin" },
  { value: "it-administration", label: "IT Administration" },
  { value: "others", label: "Other role users" },
  { value: "project-manager", label: "Project Manager" },
  { value: "qa-tester", label: "QA Tester" },
  { value: "security", label: "Security" },
  { value: "warehouse", label: "Warehouse" },
];

const roleLabel = (role: string) =>
  ROLE_OPTIONS.find((option) => option.value === role)?.label ||
  String(role || "")
    .replaceAll("-", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());

const selectClass =
  "w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg bg-white text-xs outline-none focus:border-blue-500 disabled:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100";

/**
 * Region → role → member picker shared by every CRM owner/assignee form field.
 * All candidates come from the approved app directory for the selected region.
 */
export function CrmOwnerSelect({
  label,
  value,
  onChange,
  currentUser,
  className = "",
}: CrmOwnerSelectProps) {
  const [ownRegion, setOwnRegion] = useState("");
  const [regions, setRegions] = useState<string[]>([]);
  const [region, setRegion] = useState("");
  const [members, setMembers] = useState<OwnerUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState("");
  const firstScope = useRef(true);

  useEffect(() => {
    let active = true;
    apiFetch<AssignDirectory>("/api/crm/assign", undefined, { toast: false })
      .then((data) => {
        if (!active) return;
        setOwnRegion(data?.ownRegion || "");
        setRegions(data?.regions || []);
        setMembers(data?.members || []);
        setRegion(data?.ownRegion ? "mine" : "all");
      })
      .catch(() => {
        if (!active) return;
        setRegion("all");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (firstScope.current) {
      firstScope.current = false;
      return;
    }
    const requested = region === "mine" ? ownRegion : region === "all" ? "all" : region;
    let active = true;
    setLoading(true);
    apiFetch<AssignDirectory>(
      `/api/crm/assign?region=${encodeURIComponent(requested || "all")}`,
      undefined,
      { toast: false },
    )
      .then((data) => {
        if (active) setMembers(data?.members || []);
      })
      .catch(() => {
        if (active) setMembers([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [region, ownRegion]);

  const allMembers = useMemo(() => {
    const list = [...members];
    if (
      currentUser?.id &&
      !list.some((member) => member.id === currentUser.id)
    ) {
      list.push({
        id: currentUser.id,
        name: currentUser.name,
        email: "",
        role: currentUser.role,
        regionLabel: ownRegion,
      });
    }
    return list;
  }, [members, currentUser?.id, currentUser?.name, currentUser?.role, ownRegion]);

  useEffect(() => {
    if (!value) return;
    const selected = allMembers.find((member) => member.id === value);
    const inferredRole = selected?.role || (value === currentUser?.id ? currentUser?.role : "");
    if (inferredRole && inferredRole !== role) setRole(inferredRole);
  }, [value, allMembers, currentUser?.id, currentUser?.role, role]);

  const roleMembers = role ? allMembers.filter((member) => member.role === role) : allMembers;

  return (
    <div className={`space-y-1.5 ${className}`}>
      <p className="font-semibold text-slate-700">{label}</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
      <div>
        <label className="font-semibold text-slate-700">Region</label>
        <select
          value={region}
          onChange={(event) => {
            setRegion(event.target.value);
            setRole("");
            onChange("");
          }}
          className={selectClass}
        >
          <option value="mine" disabled={!ownRegion}>
            {ownRegion ? `My region: ${ownRegion}` : "My region"}
          </option>
          <option value="all">All regions</option>
          {regions
            .filter((item) => item && item !== ownRegion)
            .map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
        </select>
      </div>
      <div>
        <label className="font-semibold text-slate-700">Role</label>
        <select
          value={role}
          onChange={(event) => {
            setRole(event.target.value);
            onChange("");
          }}
          className={selectClass}
        >
          <option value="">Select role</option>
          {ROLE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="font-semibold text-slate-700">Name</label>
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={loading || !roleMembers.length}
          className={selectClass}
        >
          <option value="">
            {loading
              ? "Loading members..."
              : roleMembers.length
                ? "Select name"
                : role
                  ? `No ${roleLabel(role)} members`
                  : "No members found"}
          </option>
          {roleMembers.map((member) => (
            <option key={member.id} value={member.id}>
              {member.name || member.email || "Team member"}
            </option>
          ))}
        </select>
        </div>
      </div>
    </div>
  );
}
