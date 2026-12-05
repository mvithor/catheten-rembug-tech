import { cn } from "cn";

// Hiasan: menunjukkan bentuk balasan bot. Alamatnya bukan tautan yang bisa diketuk.
export function ContohChat({ balasan, className }: { balasan: string; className?: string }) {
  return (
    <div className={cn("grid gap-2 md:gap-2.5", className)}>
      <div className="justify-self-end rounded-2xl rounded-br-sm bg-pucuk-300 px-3.5 py-2 text-right">
        <p>WEB</p>
        <p className="text-xs text-tinta-700">09.12</p>
      </div>
      <div className="max-w-[19rem] justify-self-start rounded-2xl rounded-bl-sm bg-card px-3.5 py-2.5 leading-snug md:max-w-[18.5rem]">
        <p>
          {balasan} <span className="font-bold break-words text-primary underline">catheten.abseninaja.com/masuk</span>
        </p>
        <p>Berlaku 30 menit.</p>
        <p className="mt-1 text-right text-xs text-muted-foreground">09.12</p>
      </div>
    </div>
  );
}
