"use client";

import React from "react";
import { AlertCircle, Calendar, CheckCircle2 } from "lucide-react";
import { AgendaStatus } from "@/actions/director.action";
import { cn } from "@/lib/utils";

interface AgendaStatusBadgeProps {
  status: AgendaStatus;
  className?: string;
}

export function AgendaStatusBadge({
  status,
  className = "",
}: AgendaStatusBadgeProps) {
  switch (status) {
    case "AKAN_DATANG":
      return (
        <span
          className={cn(
            "inline-flex items-center gap-1 sm:gap-1.5 px-2 md:px-2.5 py-0.5 rounded-md text-[10px] md:text-[11px] font-semibold",
            "bg-blue-50 text-blue-700 border border-blue-200",
            className
          )}
        >
          <Calendar className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
          <span>Akan Datang</span>
        </span>
      );

    case "TERLAMBAT":
      return (
        <span
          className={cn(
            "inline-flex items-center gap-1 sm:gap-1.5 px-2 md:px-2.5 py-0.5 rounded-md text-[10px] md:text-[11px] font-semibold",
            "bg-rose-50 text-rose-700 border border-rose-200",
            className
          )}
        >
          <AlertCircle className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
          <span>Terlambat</span>
        </span>
      );

    case "TERLAKSANA":
      return (
        <span
          className={cn(
            "inline-flex items-center gap-1 sm:gap-1.5 px-2 md:px-2.5 py-0.5 rounded-md text-[10px] md:text-[11px] font-semibold",
            "bg-emerald-50 text-emerald-700 border border-emerald-200",
            className
          )}
        >
          <CheckCircle2 className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
          <span>Terlaksana</span>
        </span>
      );
  }
}
