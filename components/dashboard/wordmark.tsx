import Image from "next/image";
import { cn } from "cn";

export function Wordmark({ className }: { className?: string }) {
  return (
    <Image
      src="/logo-catheten.svg"
      alt="CATHETEN"
      width={350}
      height={48}
      className={cn("h-auto w-40", className)}
      unoptimized
    />
  );
}

/** Tanda tanpa tulisan, sama bentuknya dengan logo. `terbalik` untuk latar gelap. */
export function Tanda({ className, terbalik }: { className?: string; terbalik?: boolean }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={cn("size-8 shrink-0", className)}>
      <rect width="48" height="48" rx="10" fill={terbalik ? "var(--background)" : "var(--zaitun-500)"} />
      <path
        d="M13 9h22a5 5 0 0 1 5 5v13a5 5 0 0 1-5 5H21l-9 7 2-7h-1a5 5 0 0 1-5-5V14a5 5 0 0 1 5-5Z"
        fill={terbalik ? "var(--foreground)" : "var(--background)"}
      />
      <path
        d="m16 21 5 5 11-12"
        fill="none"
        stroke={terbalik ? "var(--background)" : "var(--primary)"}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="3.2"
      />
    </svg>
  );
}
