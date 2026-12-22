"use client";

import Link, { useLinkStatus } from "next/link";
import { LoaderCircle } from "lucide-react";
import { createPortal } from "react-dom";
import type { ComponentProps } from "react";

function LinkProgress({label}:{label?:string}) {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return <>
    <LoaderCircle className="inline-block ml-1 size-4 shrink-0 motion-safe:animate-spin" role="status" aria-label="Memuat halaman" />
    {label && <span className="ml-1 text-sm" role="status">{label}</span>}
    {createPortal(<span className="ui-progress" aria-hidden />,document.body)}
  </>;
}

export default function ProgressLink({children,pendingLabel,...props}:ComponentProps<typeof Link> & {pendingLabel?:string}) {
  return <Link {...props}>{children}<LinkProgress label={pendingLabel}/></Link>;
}
