import Image from "next/image";

export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <div
        className="flex h-10 w-10 shrink-0 items-center justify-center"
        aria-hidden
      >
        <Image src="/logo.svg" alt="Jeebly" width={40} height={40} />
      </div>
      <div className="leading-tight">
        <p className="text-lg font-bold tracking-tight text-foreground">
          Jeeron
        </p>
        <p className="text-xs font-medium text-primary">Asset Management</p>
      </div>
    </div>
  );
}
