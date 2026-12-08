import {
  EnvironmentId,
  ProviderDriverKind,
  ProviderInstanceId,
  UsageLimitSourceId,
  type ServerProvider,
  type ServerProviderUsageWindow,
} from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";

import "~/index.css";

import { render } from "../../../test/render";
import { UsageLimitsPooled } from "../usage/UsageLimitsPooled";
import { SidebarQuotaPanel } from "./SidebarQuotaPanel";

const quota = vi.hoisted(() => ({ presentations: new Map() }));
vi.mock("../../state/presentation", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../state/presentation")>();
  const { Atom } = await import("effect/reactivity");
  return {
    ...original,
    environmentPresentations: {
      ...original.environmentPresentations,
      presentationsWithProvidersAtom: Atom.make(() => quota.presentations),
    },
  };
});

it("shows separate provider and model quotas in the sidebar and reuses the native detail cards", async () => {
  const checkedAt = "2026-11-27T12:00:00.000Z";
  const windows: ServerProviderUsageWindow[] = [
    { id: "gemini-5h", kind: "session", label: "Gemini 5h", usedPercent: 25 },
    { id: "gemini-weekly", kind: "weekly", label: "Gemini week", usedPercent: 12 },
    { id: "3p-5h", kind: "session", label: "Legacy 5h", usedPercent: 100 },
    { id: "3p-weekly", kind: "weekly", label: "Legacy week", usedPercent: 4 },
  ];
  const codex: ServerProvider = {
    instanceId: ProviderInstanceId.make("codex"),
    driver: ProviderDriverKind.make("codex"),
    displayName: "Codex",
    enabled: true,
    installed: true,
    version: "1.0.0",
    status: "ready",
    auth: { status: "authenticated" },
    checkedAt,
    models: [],
    slashCommands: [],
    skills: [],
    usageLimits: {
      checkedAt,
      windows: [{ id: "weekly", kind: "weekly", label: "Weekly", usedPercent: 18 }],
    },
  };
  const presentations = new Map([
    [
      EnvironmentId.make("quota-test"),
      {
        entry: { target: { label: "Test environment" } },
        serverConfig: {
          providers: [codex],
          usageLimitSources: [
            {
              id: UsageLimitSourceId.make("local-antigravity-quota"),
              label: "Antigravity (local)",
              kind: "http" as const,
              checkedAt,
              accounts: [],
              quotaAccounts: [
                {
                  id: "local-agy",
                  label: "Local CLI",
                  providerInstanceId: ProviderInstanceId.make("antigravity"),
                  windows,
                },
              ],
            },
          ],
        },
      },
    ],
  ]);
  quota.presentations = presentations;

  await using screen = await render(
    <>
      <aside aria-label="Sidebar quota">
        <SidebarQuotaPanel />
      </aside>
      <main aria-label="Detailed quota">
        <UsageLimitsPooled presentations={presentations} now={Date.parse(checkedAt)} />
      </main>
    </>,
  );

  const sidebar = screen.getByRole("complementary", { name: "Sidebar quota" });
  const codexGroup = sidebar.getByRole("region", { name: "Codex" });
  const antiGroup = sidebar.getByRole("region", { name: "Antigravity" });
  await expect.element(codexGroup.getByText("82%", { exact: true })).toBeVisible();
  await expect.element(antiGroup.getByText("Gemini · 5-hour")).toBeVisible();
  await expect.element(antiGroup.getByText("Gemini · Weekly")).toBeVisible();
  await expect.element(antiGroup.getByText("Claude · 5-hour")).toBeVisible();
  await expect.element(antiGroup.getByText("Claude · Weekly")).toBeVisible();
  await expect.element(antiGroup.getByText("0%", { exact: true })).toBeVisible();

  const detail = screen.getByRole("main", { name: "Detailed quota" });
  await expect.element(detail.getByText("Antigravity (local)")).toBeVisible();
  await expect.element(detail.getByText("Gemini · Weekly")).toBeVisible();
  await expect.element(detail.getByText("Claude · 5-hour")).toBeVisible();
});
