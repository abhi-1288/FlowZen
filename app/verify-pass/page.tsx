"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import { DEFAULT_ACCENT } from "@/lib/accent";
import { VerifyPassCard } from "@/components/profile/profile-hub/verify-pass-card";

function VerifyPassInner() {
  const searchParams = useSearchParams();
  const urlToken = searchParams?.get("token") || "";
  const accent = DEFAULT_ACCENT;

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f5f5f4] p-6 dark:bg-[#0a0a0a]">
      <div className="w-full max-w-md">
        <div className="overflow-hidden rounded-3xl border border-[var(--c-border-light)] bg-[var(--c-bg-card)] shadow-xl dark:bg-[#111111]">
          <div className="flex items-center justify-center gap-2 px-6 py-4 text-sm font-bold text-white" style={{ backgroundColor: accent }}>
            <ShieldCheck size={16} /> FlowZen Access Verification
          </div>
          <div className="p-6">
            <VerifyPassCard initialToken={urlToken} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function VerifyPassPage() {
  return (
    <Suspense fallback={
      <div className="grid min-h-screen place-items-center bg-[#f5f5f4] dark:bg-[#0a0a0a]">
        <Loader2 className="animate-spin text-slate-400" />
      </div>
    }>
      <VerifyPassInner />
    </Suspense>
  );
}
