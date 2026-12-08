import { ProviderDriverKind } from "@t3tools/contracts";
import type { ServerProviderUsageWindow } from "@t3tools/contracts";
import type { collectHttpQuotaSources, LimitAccount } from "@t3tools/shared/usageLimits";

export const LOCAL_ANTIGRAVITY = ProviderDriverKind.make("antigravity");

export function isLocalAntigravityAccount(
  sourceId: string,
  account: { readonly providerInstanceId?: string | undefined },
) {
  return sourceId === "local-antigravity-quota" && account.providerInstanceId === LOCAL_ANTIGRAVITY;
}

function normalizeAntigravityWindow(window: ServerProviderUsageWindow): ServerProviderUsageWindow {
  const period = window.kind === "session" ? "5-hour" : window.kind === "weekly" ? "Weekly" : null;
  return {
    ...window,
    ...(window.id.startsWith("3p-") ? { label: period ? `Claude · ${period}` : "Claude" } : {}),
    ...(window.kind === "session" ? { windowDurationMins: 5 * 60 } : {}),
    ...(window.kind === "weekly" ? { windowDurationMins: 7 * 24 * 60 } : {}),
  };
}

export function collectLocalAntigravityAccounts(
  sources: ReturnType<typeof collectHttpQuotaSources>,
): readonly LimitAccount[] {
  return sources.flatMap((source) =>
    (source.quotaAccounts ?? []).flatMap((account) => {
      if (!isLocalAntigravityAccount(source.id, account)) return [];

      return [
        {
          key: `${source.key}:${account.id}`,
          driver: LOCAL_ANTIGRAVITY,
          displayName: account.label,
          email: undefined,
          plan: undefined,
          accentColor: undefined,
          environments: [],
          sourceLabel: source.label,
          redeem: null,
          limits: {
            checkedAt: source.checkedAt,
            windows: account.windows.map(normalizeAntigravityWindow),
          },
        },
      ];
    }),
  );
}
