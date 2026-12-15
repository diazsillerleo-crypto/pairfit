"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck, ClipboardList, LineChart, HeartHandshake, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { t, type MessageKey } from "@/i18n";

const TABS: { href: string; label: MessageKey; icon: typeof Settings }[] = [
  { href: "/today", label: "nav.today", icon: CalendarCheck },
  { href: "/plan", label: "nav.plan", icon: ClipboardList },
  { href: "/progress", label: "nav.progress", icon: LineChart },
  { href: "/partner", label: "nav.partner", icon: HeartHandshake },
  { href: "/settings", label: "nav.settings", icon: Settings },
];

export function TabBar() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/90 backdrop-blur-md"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 pt-2 text-[11px] font-medium transition-colors",
                  active ? "text-accent-text" : "text-muted-foreground",
                )}
              >
                <Icon aria-hidden className={cn("h-6 w-6 transition-transform", active && "scale-110")} />
                {t(label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
