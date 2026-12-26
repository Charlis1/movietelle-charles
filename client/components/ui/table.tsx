import { cn } from "@/lib/cn";

export function Table({
  variant = "default",
  className,
  children,
}: {
  variant?: "default" | "full-bleed";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "w-full overflow-x-auto scrollbar-thin",
        variant === "full-bleed" && "bg-surface",
      )}
    >
      <table
        className={cn(
          "w-full text-sm",
          variant === "full-bleed"
            ? "min-w-[960px] border-collapse [&_td:first-child]:pl-6 [&_td:last-child]:pr-6 [&_th:first-child]:pl-6 [&_th:last-child]:pr-6 sm:[&_td:first-child]:pl-7 sm:[&_td:last-child]:pr-7 sm:[&_th:first-child]:pl-7 sm:[&_th:last-child]:pr-7"
            : "min-w-170",
          className,
        )}
      >
        {children}
      </table>
    </div>
  );
}

export function Thead({ children }: { children: React.ReactNode }) {
  return (
    <thead className="border-b border-line bg-canvas/80 text-left">
      {children}
    </thead>
  );
}

export function Th({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <th
      scope="col"
      className={cn(
        "px-4 py-2.5 font-brand text-[10px] font-semibold tracking-[0.12em] whitespace-nowrap text-muted uppercase",
        className,
      )}
    >
      {children}
    </th>
  );
}

export function Tbody({ children }: { children: React.ReactNode }) {
  return <tbody className="divide-y divide-line">{children}</tbody>;
}

export function Tr({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn("transition-colors hover:bg-canvas/70", className)}
      {...props}
    >
      {children}
    </tr>
  );
}

export function Td({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <td className={cn("px-4 py-3 align-middle", className)}>{children}</td>
  );
}
