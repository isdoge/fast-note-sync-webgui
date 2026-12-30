import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import zhCN from "@/i18n/locales/zh-CN";
import zhTW from "@/i18n/locales/zh-TW";
import en from "@/i18n/locales/en";
import ja from "@/i18n/locales/ja";
import ko from "@/i18n/locales/ko";
import type { SyncLogItem, SyncLogListRes } from "@/lib/types/sync-log";
import type { VaultType } from "@/lib/types/vault";
import { SyncLogManager } from "./sync-log-manager";

interface PendingRequest {
  keyword?: string;
  page?: number;
  callback: (data: SyncLogListRes) => void;
  failCallback?: () => void;
}

const mocks = vi.hoisted(() => ({
  handleSyncLogList: vi.fn(),
  handleVaultList: vi.fn(),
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

vi.mock("@/components/api-handle/sync-log-handle", () => ({
  useSyncLogHandle: () => ({
    handleSyncLogList: mocks.handleSyncLogList,
  }),
}));

vi.mock("@/components/api-handle/vault-handle", () => ({
  useVaultHandle: () => ({
    handleVaultList: mocks.handleVaultList,
  }),
}));

const sampleLog: SyncLogItem = {
  id: 1,
  vaultId: 1,
  type: "note",
  action: "modify",
  changedFields: "content",
  path: "folder/note.md",
  pathHash: "abc123",
  size: 1024,
  clientName: "MacBook Pro",
  clientType: "macOS",
  clientVersion: "2.7.7",
  status: 1,
  message: "",
  createdAt: "2026-12-29T10:00:00.000Z",
};

const sampleVaults: VaultType[] = [
  { id: "1", vault: "doge" },
];

describe("SyncLogManager search UX, IME Escape guard, and table a11y", () => {
  let pendingRequests: PendingRequest[];

  beforeEach(() => {
    vi.useFakeTimers();
    pendingRequests = [];
    mocks.handleVaultList.mockImplementation((callback: (data: VaultType[]) => void) => {
      callback(sampleVaults);
    });
    mocks.handleSyncLogList.mockImplementation(
      (
        params: { keyword?: string; page?: number },
        callback: (data: SyncLogListRes) => void,
        failCallback?: () => void
      ) => {
        pendingRequests.push({
          keyword: params.keyword,
          page: params.page,
          callback,
          failCallback,
        });
      }
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    mocks.handleSyncLogList.mockReset();
    mocks.handleVaultList.mockReset();
  });

  it("exposes search aria-label, scrollable table region, scoped headers, and pagination labels", () => {
    render(<SyncLogManager />);

    expect(screen.getByRole("textbox", { name: "ui.syncLog.searchPlaceholder" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ui.common.refresh" })).toBeInTheDocument();
    const statusRegion = screen.getByRole("status");
    expect(statusRegion).toHaveAttribute("aria-live", "polite");
    expect(statusRegion).toHaveClass("sr-only");
    expect(statusRegion).toHaveTextContent("");

    act(() => {
      pendingRequests[0].callback({
        list: [],
        pager: { page: 1, pageSize: 20, totalRows: 0 },
      });
    });

    const statuses = screen.getAllByRole("status");
    expect(statuses.length).toBeGreaterThanOrEqual(2);

    fireEvent.click(screen.getByRole("button", { name: "ui.common.refresh" }));
    act(() => {
      pendingRequests[1].callback({
        list: [sampleLog],
        pager: { page: 1, pageSize: 20, totalRows: 45 },
      });
    });

    const region = screen.getByRole("region", { name: "ui.syncLog.title" });
    expect(region).toHaveAttribute("tabindex", "0");

    const headers = within(region).getAllByRole("columnheader");
    expect(headers).toHaveLength(10);
    headers.forEach((header) => {
      expect(header).toHaveAttribute("scope", "col");
    });

    expect(screen.getByRole("button", { name: "ui.common.previous" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ui.common.next" })).toBeInTheDocument();
    expect(screen.queryByText(/ui\.syncLog\.searchMatches/)).not.toBeInTheDocument();
  });

  it("shows match count only for settled active keywords and drops stale out-of-order responses", () => {
    render(<SyncLogManager />);

    act(() => {
      pendingRequests.shift()?.callback({
        list: [sampleLog],
        pager: { page: 1, pageSize: 20, totalRows: 10 },
      });
    });

    const input = screen.getByRole("textbox", { name: "ui.syncLog.searchPlaceholder" });
    fireEvent.change(input, { target: { value: "  alpha  " } });

    act(() => {
      vi.advanceTimersByTime(300);
    });

    // While in flight, no match count is displayed
    const reqAlpha = pendingRequests.shift();
    expect(reqAlpha?.keyword).toBe("alpha");
    expect(screen.queryByText(/ui\.syncLog\.searchMatches/)).not.toBeInTheDocument();

    // User changes keyword to "beta" before "alpha" resolves
    fireEvent.change(input, { target: { value: "beta" } });
    act(() => {
      vi.advanceTimersByTime(300);
    });

    const reqBeta = pendingRequests.shift();
    expect(reqBeta?.keyword).toBe("beta");

    // Newer response arrives first with 12 matches
    act(() => {
      reqBeta?.callback({
        list: [sampleLog],
        pager: { page: 1, pageSize: 20, totalRows: 12 },
      });
    });
    expect(screen.getByText(/ui\.syncLog\.searchMatches/).textContent).toBe(
      "ui.syncLog.searchMatches 12"
    );

    // Late stale response for "alpha" must be ignored
    act(() => {
      reqAlpha?.callback({
        list: [],
        pager: { page: 1, pageSize: 20, totalRows: 99 },
      });
    });
    expect(screen.getByText(/ui\.syncLog\.searchMatches/).textContent).toBe(
      "ui.syncLog.searchMatches 12"
    );

    // Typing hides stale match count immediately during debounce
    fireEvent.change(input, { target: { value: "zero" } });
    expect(screen.queryByText(/ui\.syncLog\.searchMatches/)).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(300);
    });
    const reqZero = pendingRequests.shift();
    act(() => {
      reqZero?.callback({
        list: [],
        pager: { page: 1, pageSize: 20, totalRows: 0 },
      });
    });
    expect(screen.getByText(/ui\.syncLog\.searchMatches/).textContent).toBe(
      "ui.syncLog.searchMatches 0"
    );
  });

  it("clears match count on request failure and ignores stale failures or late responses after clear", () => {
    render(<SyncLogManager />);

    act(() => {
      pendingRequests.shift()?.callback({
        list: [sampleLog],
        pager: { page: 1, pageSize: 20, totalRows: 5 },
      });
    });

    const input = screen.getByRole("textbox", { name: "ui.syncLog.searchPlaceholder" });
    fireEvent.change(input, { target: { value: "first" } });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    const reqFirst = pendingRequests.shift();

    // Active request fails -> badge stays hidden
    act(() => {
      reqFirst?.failCallback?.();
    });
    expect(screen.queryByText(/ui\.syncLog\.searchMatches/)).not.toBeInTheDocument();

    // Start second and third requests; third succeeds, second fails late -> keep third count
    fireEvent.change(input, { target: { value: "second" } });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    const reqSecond = pendingRequests.shift();

    fireEvent.change(input, { target: { value: "third" } });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    const reqThird = pendingRequests.shift();

    act(() => {
      reqThird?.callback({
        list: [sampleLog],
        pager: { page: 1, pageSize: 20, totalRows: 7 },
      });
    });
    expect(screen.getByText(/ui\.syncLog\.searchMatches/).textContent).toBe(
      "ui.syncLog.searchMatches 7"
    );

    act(() => {
      reqSecond?.failCallback?.();
    });
    expect(screen.getByText(/ui\.syncLog\.searchMatches/).textContent).toBe(
      "ui.syncLog.searchMatches 7"
    );

    // Clear while a request is in flight -> late callback must not resurrect badge
    fireEvent.change(input, { target: { value: "pending-clear" } });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    const reqPending = pendingRequests.shift();
    fireEvent.click(screen.getByRole("button", { name: "ui.common.clear" }));
    act(() => {
      reqPending?.callback({
        list: [sampleLog],
        pager: { page: 1, pageSize: 20, totalRows: 42 },
      });
    });
    expect(screen.queryByText(/ui\.syncLog\.searchMatches/)).not.toBeInTheDocument();
  });

  it("protects IME composition from Escape and clears search via Escape, clear button, and reset button", () => {
    render(<SyncLogManager />);

    act(() => {
      pendingRequests.shift()?.callback({
        list: [sampleLog],
        pager: { page: 1, pageSize: 20, totalRows: 1 },
      });
    });

    const input = screen.getByRole("textbox", { name: "ui.syncLog.searchPlaceholder" });
    fireEvent.change(input, { target: { value: "note" } });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    act(() => {
      pendingRequests.shift()?.callback({
        list: [sampleLog],
        pager: { page: 1, pageSize: 20, totalRows: 3 },
      });
    });
    expect(screen.getByText(/ui\.syncLog\.searchMatches/).textContent).toBe(
      "ui.syncLog.searchMatches 3"
    );

    // IME compositionStart/End guard
    fireEvent.compositionStart(input);
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input).toHaveValue("note");
    expect(screen.getByText(/ui\.syncLog\.searchMatches/)).toBeInTheDocument();
    fireEvent.compositionEnd(input);

    // nativeEvent.isComposing guard
    fireEvent.keyDown(input, { key: "Escape", isComposing: true });
    expect(input).toHaveValue("note");

    // keyCode 229 guard
    fireEvent.keyDown(input, { key: "Escape", keyCode: 229 });
    expect(input).toHaveValue("note");

    // Real Escape clears input and match count
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input).toHaveValue("");
    expect(screen.queryByText(/ui\.syncLog\.searchMatches/)).not.toBeInTheDocument();
    act(() => {
      pendingRequests.shift()?.callback({
        list: [sampleLog],
        pager: { page: 1, pageSize: 20, totalRows: 1 },
      });
    });

    // Clear button clears keyword and hides match count
    fireEvent.change(input, { target: { value: "abc" } });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    act(() => {
      pendingRequests.shift()?.callback({
        list: [sampleLog],
        pager: { page: 1, pageSize: 20, totalRows: 5 },
      });
    });
    expect(screen.getByText(/ui\.syncLog\.searchMatches/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "ui.common.clear" }));
    expect(input).toHaveValue("");
    expect(screen.queryByText(/ui\.syncLog\.searchMatches/)).not.toBeInTheDocument();
    act(() => {
      pendingRequests.shift()?.callback({
        list: [sampleLog],
        pager: { page: 1, pageSize: 20, totalRows: 1 },
      });
    });

    // Reset filters button clears keyword and hides match count
    fireEvent.change(input, { target: { value: "xyz" } });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    act(() => {
      pendingRequests.shift()?.callback({
        list: [sampleLog],
        pager: { page: 1, pageSize: 20, totalRows: 2 },
      });
    });
    expect(screen.getByText(/ui\.syncLog\.searchMatches/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "ui.syncLog.resetFilters" }));
    expect(input).toHaveValue("");
    expect(screen.queryByText(/ui\.syncLog\.searchMatches/)).not.toBeInTheDocument();
  });

  it("defines ui.syncLog.searchMatches across all five locales", () => {
    for (const dict of [zhCN, zhTW, en, ja, ko]) {
      expect(typeof dict["ui.syncLog.searchMatches"]).toBe("string");
      expect(dict["ui.syncLog.searchMatches"].trim().length).toBeGreaterThan(0);
    }
  });
});
