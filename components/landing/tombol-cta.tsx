import Link from "next/link";
import type { ReactNode } from "react";
import type { TautanCtaLanding } from "./tautan-wa";

interface TombolCtaProps {
  cta: TautanCtaLanding;
  className?: string;
  children: ReactNode;
}

export function TombolCta({ cta, className, children }: TombolCtaProps) {
  if (cta.eksternal) {
    return (
      <a href={cta.href} target="_blank" rel="noopener noreferrer" className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={cta.href} className={className}>
      {children}
    </Link>
  );
}
