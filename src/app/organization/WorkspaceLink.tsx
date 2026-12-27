"use client";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";
import Link from "@/components/ProgressLink";

export function WorkspaceLink({
  href,
  ...props
}: Omit<ComponentProps<"a">, "href"> & { href: string }) {
  const path = usePathname();
  if (href.split("?")[0] !== path) return <Link href={href} {...props} />;
  return (
    <a
      {...props}
      href={href}
      onClick={(event) => {
        if (
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          event.button !== 0
        )
          return;
        event.preventDefault();
        if (location.pathname + location.search !== href)
          window.history.pushState(null, "", href);
      }}
    />
  );
}
