import type { ProviderDriverKind, ServerProviderUsageWindow } from "@t3tools/contracts";
import { useGT } from "gt-react";

import { ClaudeAI } from "../Icons";
import geminiLogo from "../mcp/logos/gemini.png";
import { cn } from "../../lib/utils";

export function QuotaWindowLabel({
  driver,
  window,
  className,
}: {
  driver: ProviderDriverKind;
  window: Pick<ServerProviderUsageWindow, "id" | "kind" | "label">;
  className?: string;
}) {
  const gt = useGT();
  const gemini = driver === "antigravity" && window.id.startsWith("gemini-");
  const claude = driver === "antigravity" && window.id.startsWith("3p-");
  const period =
    window.kind === "session" ? gt("5-hour") : window.kind === "weekly" ? gt("Weekly") : null;
  const label = gemini
    ? `Gemini · ${period ?? window.label}`
    : claude
      ? period
        ? `Claude · ${period}`
        : "Claude"
      : window.label;

  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      {gemini ? <img src={geminiLogo} className="size-3.5 shrink-0 object-contain" alt="" /> : null}
      {claude ? <ClaudeAI aria-hidden className="size-3.5 shrink-0 text-[#d97757]" /> : null}
      <span className="truncate">{label}</span>
    </span>
  );
}
