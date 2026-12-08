import { useAtomValue } from "@effect/atom-react";
import { normalizeProviderAccentColor } from "@t3tools/client-runtime/state/provider-instance-display";
import {
  collectHttpQuotaSources,
  collectLimitAccounts,
  remainingPercent,
  type LimitAccount,
} from "@t3tools/shared/usageLimits";
import { formatResetsIn } from "@t3tools/shared/usageLimitsCopy";
import { T, useMessages } from "gt-react";
import { ChevronDownIcon } from "lucide-react";

import { useNowMinute } from "../../hooks/useNowMinute";
import { environmentPresentations } from "../../state/presentation";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { providerClients } from "../settings/providerDriverMeta";
import { QuotaWindowLabel } from "../usage/QuotaWindowLabel";
import { barColor, WindowBar } from "../usage/UsageLimits";
import { collectLocalAntigravityAccounts } from "../usage/localAntigravityLimits";

const providerOrder: readonly string[] = ["codex", "antigravity"];

function providerRank(driver: LimitAccount["driver"]) {
  const index = providerOrder.indexOf(driver);
  return index < 0 ? providerOrder.length : index;
}

function accountName(account: LimitAccount) {
  return account.displayName ?? account.email ?? account.sourceLabel ?? account.driver;
}

function SidebarQuotaAccount({
  account,
  showName,
  now,
}: {
  account: LimitAccount;
  showName: boolean;
  now: number;
}) {
  const m = useMessages();
  const color = normalizeProviderAccentColor(account.accentColor) ?? barColor(account.driver);

  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      {showName ? (
        <div className="truncate text-2xs text-muted-foreground">{accountName(account)}</div>
      ) : null}
      {account.limits.windows.map((window) => {
        const resets = formatResetsIn(window, now, m);
        return (
          <div key={`${window.kind}:${window.id}`} className="flex min-w-0 flex-col">
            <div className="flex min-w-0 items-center justify-between gap-1.5 text-2xs">
              <QuotaWindowLabel
                driver={account.driver}
                window={window}
                className="text-muted-foreground"
              />
              <span className="shrink-0 font-medium text-foreground tabular-nums">
                {remainingPercent(window)}%
              </span>
            </div>
            <WindowBar color={color} window={window} now={now} slim />
            {resets ? (
              <span className="text-right text-3xs text-muted-foreground tabular-nums">
                {resets}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export function SidebarQuotaPanel() {
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const now = Date.parse(`${useNowMinute()}Z`);
  const accounts = [
    ...collectLimitAccounts(presentations),
    ...collectLocalAntigravityAccounts(collectHttpQuotaSources(presentations)),
  ];
  const accountsByProvider = new Map<LimitAccount["driver"], LimitAccount[]>();
  for (const account of accounts) {
    const providerAccounts = accountsByProvider.get(account.driver);
    if (providerAccounts) providerAccounts.push(account);
    else accountsByProvider.set(account.driver, [account]);
  }
  const groups = [...accountsByProvider].toSorted(
    ([left], [right]) => providerRank(left) - providerRank(right) || left.localeCompare(right),
  );
  if (!groups.length) return null;

  return (
    <details open className="group/quota min-w-0 rounded-lg border border-border/60 bg-sidebar">
      <summary className="flex cursor-pointer list-none items-center justify-between px-2.5 py-1.5 text-xs font-medium text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
        <T>Limits</T>
        <ChevronDownIcon
          aria-hidden
          className="size-3 text-muted-foreground group-open/quota:rotate-180"
        />
      </summary>
      <div className="flex max-h-[min(33dvh,23rem)] flex-col gap-1.5 overflow-auto px-1.5 pb-1.5">
        {groups.map(([driver, group]) => {
          const name = providerClients.get(driver)?.label ?? driver;
          return (
            <section
              key={driver}
              aria-label={name}
              className="flex min-w-0 flex-col gap-1.5 rounded-md border border-border/60 p-2"
            >
              <div className="flex items-center gap-1.5 text-xs font-medium">
                <ProviderInstanceIcon
                  driverKind={driver}
                  displayName={name}
                  className="size-4"
                  iconClassName="size-3.5"
                />
                {name}
              </div>
              {group.map((account) => (
                <SidebarQuotaAccount
                  key={account.key}
                  account={account}
                  showName={group.length > 1}
                  now={now}
                />
              ))}
            </section>
          );
        })}
      </div>
    </details>
  );
}
