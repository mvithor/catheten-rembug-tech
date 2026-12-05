import type { ReactNode } from "react";
import { cn } from "cn";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="sr-only md:not-sr-only md:mb-4 md:text-title md:font-bold">{children}</h1>;
}

export function EmptyState({ title, description, action }: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl bg-card p-5 md:rounded-xl md:bg-muted md:p-6">
      <p className="text-section font-bold">{title}</p>
      <p className="mt-1 max-w-prose text-tinta-700">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingState({ message = "Memuat halaman…", className, children }: {
  message?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div role="status" className={cn("rounded-2xl bg-card p-5 md:rounded-xl md:bg-muted md:p-6", className)}>
      <p className="mb-4 font-semibold">{message}</p>
      <div aria-hidden="true">
        {children ?? (
          <div className="grid gap-2">
            <Skeleton className="h-4 w-48 max-w-full animate-none bg-secondary md:bg-card" />
            <Skeleton className="h-4 w-72 max-w-full animate-none bg-secondary md:bg-card" />
          </div>
        )}
      </div>
    </div>
  );
}

export function ErrorState({ message, onRetry }: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="rounded-2xl bg-gagal-bg p-5 md:rounded-xl md:p-6">
      <p role="alert" className="flex items-start gap-2 text-gagal">
        <TriangleAlert className="size-5 shrink-0" aria-hidden="true" strokeWidth={1.75} />
        {message}
      </p>
      <Button
        type="button"
        onClick={onRetry}
        className="mt-4 h-touch px-4 font-semibold md:h-9"
      >
        Coba lagi
      </Button>
    </div>
  );
}

export function UpcomingPage({ title, description }: { title: string; description: string }) {
  return (
    <>
      <PageTitle>{title}</PageTitle>
      <EmptyState title="Segera" description={description} />
    </>
  );
}
