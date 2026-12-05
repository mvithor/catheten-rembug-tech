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
