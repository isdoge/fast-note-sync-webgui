import { render, screen, waitFor, within } from "@testing-library/react";
import { forwardRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import zhCN from "@/i18n/locales/zh-CN";
import zhTW from "@/i18n/locales/zh-TW";
import en from "@/i18n/locales/en";
import ja from "@/i18n/locales/ja";
import ko from "@/i18n/locales/ko";
import type { VaultType } from "@/lib/types/vault";
import { computeVaultUsage, formatVaultBytes } from "./vault-usage";
import { VaultList } from "./vault-list";

const MIB = 1024 * 1024;
const GIB = 1024 * MIB;
const TIB = 1024 * GIB;

const mocks = vi.hoisted(() => ({
  vaults: [] as VaultType[],
  handleVaultList: vi.fn(),
  handleVaultDelete: vi.fn(),
  handleVaultUpdate: vi.fn(),
  handleVaultRebuildIndex: vi.fn(),
  handleVaultForceDeleteItem: vi.fn(),
  openConfirmDialog: vi.fn(),
}));

vi.mock("react-i18next", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-i18next")>();
  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string, options?: Record<string, unknown>) =>
        options && "size" in options ? `${key}:${String(options.size)}` : key,
    }),
  };
});

vi.mock("@/components/api-handle/vault-handle", () => ({
  useVaultHandle: () => ({
    handleVaultList: mocks.handleVaultList,
    handleVaultDelete: mocks.handleVaultDelete,
    handleVaultUpdate: mocks.handleVaultUpdate,
    handleVaultRebuildIndex: mocks.handleVaultRebuildIndex,
    handleVaultForceDeleteItem: mocks.handleVaultForceDeleteItem,
  }),
}));

vi.mock("@/components/context/confirm-dialog-context", () => ({
  useConfirmDialog: () => ({
    openConfirmDialog: mocks.openConfirmDialog,
  }),
}));

vi.mock("@/components/user/token-manager", () => ({
  TokenManager: forwardRef(() => <div data-testid="token-manager-mock" />),
}));

vi.mock("@/components/user/obsidian-auth-modal", () => ({
  ObsidianAuthModal: () => null,
}));

vi.mock("./vault-force-delete-modal", () => ({
  VaultForceDeleteModal: () => null,
}));

describe("vault-usage helpers", () => {
  it("formats non-positive, invalid, and B through TB+ byte values cleanly", () => {
    expect(formatVaultBytes(0)).toBe("0 B");
    expect(formatVaultBytes(undefined)).toBe("0 B");
    expect(formatVaultBytes("")).toBe("0 B");
    expect(formatVaultBytes(-1024)).toBe("0 B");
    expect(formatVaultBytes(Number.NaN)).toBe("0 B");
    expect(formatVaultBytes(Number.POSITIVE_INFINITY)).toBe("0 B");
    expect(formatVaultBytes(512)).toBe("512 B");
    expect(formatVaultBytes(0.4)).toBe("0 B");
    expect(formatVaultBytes(1024)).toBe("1.00 KB");
    expect(formatVaultBytes(300 * MIB)).toBe("300.00 MB");
    expect(formatVaultBytes(1.5 * GIB)).toBe("1.50 GB");
    expect(formatVaultBytes(2 * TIB)).toBe("2.00 TB");
    expect(formatVaultBytes(2048 * TIB)).toBe("2048.00 TB");
  });

  it("computes proportional widths with a 5% floor on both ends and never exceeds 100%", () => {
    const empty = computeVaultUsage(0, 0, 0);
    expect(empty.noteWidth).toBe(0);
    expect(empty.fileWidth).toBe(0);
    expect(empty.noteShareLabel).toBe("0%");
    expect(empty.fileShareLabel).toBe("0%");

    const mixed = computeVaultUsage(300 * MIB, 900 * MIB, 1200 * MIB);
    expect(mixed.noteWidth).toBeCloseTo(25, 5);
    expect(mixed.fileWidth).toBeCloseTo(75, 5);
    expect(mixed.noteWidth + mixed.fileWidth).toBeCloseTo(100, 5);

    const tinyNote = computeVaultUsage(1 * MIB, 999 * MIB);
    expect(tinyNote.noteWidth).toBe(5);
    expect(tinyNote.fileWidth).toBe(95);
    expect(tinyNote.noteShareLabel).toBe("<1%");
    expect(tinyNote.fileShareLabel).toBe(">99%");

    const tinyFile = computeVaultUsage(999 * MIB, 1 * MIB);
    expect(tinyFile.noteWidth).toBe(95);
    expect(tinyFile.fileWidth).toBe(5);
    expect(tinyFile.noteShareLabel).toBe(">99%");
    expect(tinyFile.fileShareLabel).toBe("<1%");

    const invalidTotal = computeVaultUsage(300 * MIB, 900 * MIB, 0);
    expect(invalidTotal.displaySize).toBe(1200 * MIB);
    expect(computeVaultUsage(" 300 ", " 700 ", "-10").displaySize).toBe(1000);
    expect(computeVaultUsage("300", "700", "invalid").displaySize).toBe(1000);
    expect(computeVaultUsage(0, 0, "invalid").displaySize).toBe(0);

    const noteOnly = computeVaultUsage(500 * MIB, 0);
    expect(noteOnly.noteWidth).toBe(100);
    expect(noteOnly.fileWidth).toBe(0);

    const fileOnly = computeVaultUsage(0, 500 * MIB);
    expect(fileOnly.noteWidth).toBe(0);
    expect(fileOnly.fileWidth).toBe(100);

    for (const usage of [empty, mixed, tinyNote, tinyFile, noteOnly, fileOnly]) {
      const sum = usage.noteWidth + usage.fileWidth;
      expect(Number.isFinite(usage.noteWidth)).toBe(true);
      expect(Number.isFinite(usage.fileWidth)).toBe(true);
      expect(sum).toBeLessThanOrEqual(100.0001);
    }
  });
});

describe("VaultList used space card and locales", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mocks.vaults = [
      {
        id: "1",
        vault: "empty-vault",
        noteCount: 0,
        noteSize: 0,
        fileCount: 0,
        fileSize: 0,
        size: 0,
      },
      {
        id: "2",
        vault: "mixed-vault",
        noteCount: 12,
        noteSize: 300 * MIB,
        fileCount: 8,
        fileSize: 900 * MIB,
        size: 1200 * MIB,
      },
      {
        id: "3",
        vault: "gb-vault",
        noteCount: 100,
        noteSize: 1.5 * GIB,
        fileCount: 0,
        fileSize: 0,
        size: 1.5 * GIB,
      },
      {
        id: "4",
        vault: "tb-vault",
        noteCount: 0,
        noteSize: 0,
        fileCount: 20,
        fileSize: 2 * TIB,
        size: 2 * TIB,
      },
      {
        id: "5",
        vault: "skewed-vault",
        noteCount: 1,
        noteSize: 1 * MIB,
        fileCount: 10,
        fileSize: 999 * MIB,
        size: 0,
      },
    ];
    mocks.handleVaultList.mockImplementation(async (callback: (data: VaultType[]) => void) => {
      callback(mocks.vaults);
    });
  });

  it("renders used space labels, dynamic units, and proportional segments for 0 B to 2 TB vaults", async () => {
    render(<VaultList />);

    await waitFor(() => {
      expect(screen.getByText("empty-vault")).toBeInTheDocument();
    });

    expect(screen.queryByText(/ui\.vault\.totalSize/)).not.toBeInTheDocument();
    expect(screen.getByText("ui.vault.usedSpace:0 B")).toBeInTheDocument();
    expect(screen.getByText("ui.vault.usedSpace:1.17 GB")).toBeInTheDocument();
    expect(screen.getByText("ui.vault.usedSpace:1.50 GB")).toBeInTheDocument();
    expect(screen.getByText("ui.vault.usedSpace:2.00 TB")).toBeInTheDocument();

    const emptyCard = screen.getByText("empty-vault").closest("article");
    expect(emptyCard).not.toBeNull();
    expect(emptyCard?.querySelector("[data-segment='note']")).toBeNull();
    expect(emptyCard?.querySelector("[data-segment='file']")).toBeNull();
    expect(within(emptyCard as HTMLElement).getByRole("img")).toHaveAttribute(
      "aria-label",
      "ui.vault.usedSpace:0 B"
    );

    const mixedCard = screen.getByText("mixed-vault").closest("article");
    expect(mixedCard).not.toBeNull();
    const noteSegment = mixedCard?.querySelector("[data-segment='note']") as HTMLElement;
    const fileSegment = mixedCard?.querySelector("[data-segment='file']") as HTMLElement;
    expect(noteSegment.style.width).toBe("25%");
    expect(fileSegment.style.width).toBe("75%");

    const gbCard = screen.getByText("gb-vault").closest("article");
    expect((gbCard?.querySelector("[data-segment='note']") as HTMLElement).style.width).toBe("100%");
    expect(gbCard?.querySelector("[data-segment='file']")).toBeNull();

    const tbCard = screen.getByText("tb-vault").closest("article");
    expect(tbCard?.querySelector("[data-segment='note']")).toBeNull();
    expect((tbCard?.querySelector("[data-segment='file']") as HTMLElement).style.width).toBe("100%");

    const skewedCard = screen.getByText("skewed-vault").closest("article");
    expect(within(skewedCard as HTMLElement).getByText("ui.vault.usedSpace:1000.00 MB")).toBeInTheDocument();
    expect((skewedCard?.querySelector("[data-segment='note']") as HTMLElement).style.width).toBe("5%");
    expect((skewedCard?.querySelector("[data-segment='file']") as HTMLElement).style.width).toBe("95%");
  });

  it("allows the stat tiles, size labels and actions to wrap inside narrow cards", async () => {
    render(<VaultList />);
    const card = (await screen.findByText("mixed-vault")).closest("article")!;
    const stats = within(card).getByText("ui.vault.attachmentCount").closest(".grid");
    expect(stats).toHaveClass("grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))]");
    for (const size of ["300.00 MB", "900.00 MB"]) {
      expect(within(card).getByText(size).parentElement).toHaveClass("flex-wrap");
    }
    expect(card.querySelector("footer")).toHaveClass("flex-wrap");
  });

  it("replaces ui.vault.totalSize with ui.vault.usedSpace across all five locales", () => {
    for (const dict of [zhCN, zhTW, en, ja, ko]) {
      const record = dict as Record<string, string>;
      expect(typeof record["ui.vault.usedSpace"]).toBe("string");
      expect(record["ui.vault.usedSpace"].trim().length).toBeGreaterThan(0);
      expect(record["ui.vault.usedSpace"]).toContain("{{size}}");
      expect("ui.vault.totalSize" in record).toBe(false);
    }
  });
});
