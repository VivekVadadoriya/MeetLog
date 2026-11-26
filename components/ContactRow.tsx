import Link from "next/link";
import type { Contact } from "@/lib/db";
import { Avatar } from "./Avatar";

export function ContactRow({ c, eventName }: { c: Contact; eventName?: string }) {
  const sub = [c.role, c.company].filter(Boolean).join(" · ") || c.howWeMet || c.notes;
  return (
    <Link href={`/contact?id=${c.id}`} className="flex items-center gap-3 px-3 py-3 active:bg-slate-100 dark:active:bg-slate-800">
      <Avatar contactId={c.id} name={c.name} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-semibold">{c.name}</span>
          {c.status === "draft" && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              needs details
            </span>
          )}
        </div>
        {sub && <div className="truncate text-sm text-slate-500">{sub}</div>}
        {eventName && <div className="truncate text-xs text-slate-400">Met at {eventName}</div>}
      </div>
    </Link>
  );
}
