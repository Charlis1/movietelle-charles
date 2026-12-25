import { cn } from "@/lib/cn";
import Image from "next/image";
import Link from "next/link";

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
      aria-label="MovieTelle home"
    >
      {compact ? (
        <Image
          src="/svg/movietelle-s-mark.svg"
          alt="MovieTelle"
          width={16}
          height={34}
          priority
          unoptimized
          className="block h-8 w-auto"
        />
      ) : (
        <Image
          src="/svg/movietelle-logo.svg"
          alt="MovieTelle"
          width={97}
          height={40}
          priority
          unoptimized
          className="block h-8 w-auto"
        />
      )}
    </Link>
  );
}
