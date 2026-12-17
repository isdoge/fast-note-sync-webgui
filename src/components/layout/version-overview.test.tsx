import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore } from "@/stores/app-store";
import zhCN from "@/i18n/locales/zh-CN";
import zhTW from "@/i18n/locales/zh-TW";
import en from "@/i18n/locales/en";
import ja from "@/i18n/locales/ja";
import ko from "@/i18n/locales/ko";
import { VersionOverview } from "./version-overview";

const mocks = vi.hoisted(() => ({
  versionInfo: {
    version: "3.8.0",
    gitTag: "2000.01.01.release",
    buildTime: "2000-01-01T00:00:00+0800",
    versionIsNew: true,
    versionNewName: "3.9.0",
    versionNewLink: "https://github.com/isdoge/fast-note-sync-service/releases/tag/3.9.0",
    versionNewChangelog: "",
    versionNewChangelogContent: "",
    versionHistory: null,
  },
}));

vi.mock("react-i18next", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-i18next")>();
  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string) => key,
    }),
  };
});

vi.mock("@/components/api-handle/use-version", () => ({
  useVersion: () => ({
    versionInfo: mocks.versionInfo,
    isLoading: false,
  }),
}));

vi.mock("@/components/api-handle/use-update-check", () => ({
  useUpdateCheck: () => ({
    checkUpdate: vi.fn(),
    isChecking: false,
    updateResult: null,
  }),
}));

vi.mock("@/components/context/theme-context", () => ({
  useTheme: () => ({
    resolvedTheme: "light",
  }),
}));

vi.mock("@/components/context/confirm-dialog-context", () => ({
  useConfirmDialog: () => ({
    openConfirmDialog: vi.fn(),
  }),
}));

describe("VersionOverview version links and container mode", () => {
  beforeEach(() => {
    useAppStore.getState().setServerInContainer(false);
    useAppStore.getState().setServerUpgradeDisabled(false);
  });

  it("links current version to its own release tag while keeping new version link on update banner", () => {
    render(<VersionOverview showUpgrade={false} />);

    const currentVersionLink = screen.getByRole("link", { name: "3.8.0" });
    expect(currentVersionLink).toHaveAttribute(
      "href",
      "https://github.com/isdoge/fast-note-sync-service/releases/tag/3.8.0"
    );

    const viewReleaseLink = screen.getByRole("link", { name: /ui\.system\.viewRelease/ });
    expect(viewReleaseLink).toHaveAttribute(
      "href",
      "https://github.com/isdoge/fast-note-sync-service/releases/tag/3.9.0"
    );
  });

  it("shows in-place upgrade button without container note when server runs outside a container", () => {
    render(<VersionOverview showUpgrade={true} />);

    expect(screen.getByRole("button", { name: /ui\.system\.upgrade/ })).toBeInTheDocument();
    expect(screen.queryByText("ui.system.upgradeContainerNote")).not.toBeInTheDocument();
    expect(screen.queryByText("ui.system.upgradeContainerHint")).not.toBeInTheDocument();
  });

  it("keeps in-place upgrade button and adds small container reminder when running in a container by default", () => {
    useAppStore.getState().setServerInContainer(true);
    useAppStore.getState().setServerUpgradeDisabled(false);
    render(<VersionOverview showUpgrade={true} />);

    expect(screen.getByRole("button", { name: /ui\.system\.upgrade/ })).toBeInTheDocument();
    expect(screen.getByText("ui.system.upgradeContainerNote")).toBeInTheDocument();
    expect(screen.queryByText("ui.system.upgradeContainerHint")).not.toBeInTheDocument();
  });

  it("replaces in-place upgrade button with container hint when container in-place upgrade is disabled", () => {
    useAppStore.getState().setServerInContainer(true);
    useAppStore.getState().setServerUpgradeDisabled(true);
    render(<VersionOverview showUpgrade={true} />);

    expect(screen.queryByRole("button", { name: /ui\.system\.upgrade/ })).not.toBeInTheDocument();
    expect(screen.getByText("ui.system.upgradeContainerHint")).toBeInTheDocument();
  });

  it("defines container upgrade keys across all five locales", () => {
    for (const dict of [zhCN, zhTW, en, ja, ko]) {
      for (const key of ["ui.system.upgradeContainerHint", "ui.system.upgradeContainerNote"] as const) {
        expect(typeof dict[key]).toBe("string");
        expect(dict[key].trim().length).toBeGreaterThan(0);
      }
    }
  });
});
