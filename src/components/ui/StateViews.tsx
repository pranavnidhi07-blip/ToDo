"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";

export function SkeletonCard() {
  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3 animate-pulse">
      <div className="h-4 w-1/3 rounded bg-[var(--bg-elevated)]" />
      <div className="h-7 w-1/2 rounded bg-[var(--bg-elevated)]" />
      <div className="h-3 w-2/3 rounded bg-[var(--bg-elevated)]" />
    </div>
  );
}

export function SkeletonList({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  illustration = "/illustrations/routine.svg",
  ctaLabel,
  ctaHref,
  onCtaClick,
}: {
  title: string;
  description: string;
  illustration?: string;
  ctaLabel?: string;
  ctaHref?: string;
  onCtaClick?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 sm:p-10 text-center space-y-4">
      <Image
        src={illustration}
        alt=""
        aria-hidden="true"
        width={64}
        height={64}
        className="h-16 w-16 mx-auto"
      />
      <div className="space-y-1 max-w-md mx-auto">
        <p className="font-bold text-base">{title}</p>
        <p className="text-sm text-[var(--text-muted)]">{description}</p>
      </div>
      {ctaLabel && ctaHref && (
        <Link
          href={ctaHref}
          className="inline-flex items-center justify-center rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] hover:opacity-95 transition min-h-[44px]"
        >
          {ctaLabel}
        </Link>
      )}
      {ctaLabel && onCtaClick && !ctaHref && (
        <button
          type="button"
          onClick={onCtaClick}
          className="inline-flex items-center justify-center rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-primary-contrast)] hover:opacity-95 transition min-h-[44px]"
        >
          {ctaLabel}
        </button>
      )}
    </div>
  );
}

export function AnimatedProgressBar({
  percent,
  colorClass = "bg-[var(--accent-primary)]",
  label,
}: {
  percent: number;
  colorClass?: string;
  label?: string;
}) {
  const safePercent = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className="w-full space-y-1">
      {label && (
        <div className="flex justify-between text-xs font-medium text-[var(--text-muted)]">
          <span>{label}</span>
          <span>{safePercent}%</span>
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={safePercent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]"
      >
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${safePercent}%` }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          className={`h-full rounded-full ${colorClass}`}
        />
      </div>
    </div>
  );
}
