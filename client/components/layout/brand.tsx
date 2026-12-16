import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/cn";

export function Brand({
  compact = false,
  href = "/",
  className,
}: {
  compact?: boolean;
  href?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center", className)}
      aria-label="MOVIETELLE home"
    >
      {compact ? (
        <Image
          src="/svg/movietelle-s-mark.svg"
          alt="MOVIETELLE"
          width={16}
          height={34}
          priority
          unoptimized
          className="h-8 w-auto"
        />
      ) : (
        <Image
          src="/svg/movietelle-logo.svg"
          alt="MOVIETELLE"
          width={97}
          height={40}
          priority
          unoptimized
          className="h-9 w-auto"
        />
      )}
    </Link>
  );
}
