import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import zhCN from "@/i18n/locales/zh-CN";
import zhTW from "@/i18n/locales/zh-TW";
import en from "@/i18n/locales/en";
import ja from "@/i18n/locales/ja";
import ko from "@/i18n/locales/ko";
import type { NoteHistory, NoteHistoryDetail, NoteHistoryListResponse } from "@/lib/types/note";
import { NoteHistoryModal } from "./note-history-modal";

const mocks = vi.hoisted(() => ({
  handleNoteHistoryList: vi.fn(),
  handleNoteHistoryDetail: vi.fn(),
  handleRestoreFromHistory: vi.fn(),
}));

vi.mock("react-i18next", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-i18next")>();
  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string, options?: Record<string, unknown>) => {
        if (!options) return key;
        if ("count" in options) return `${key}:${String(options.count)}`;
        if ("version" in options) return `${key}:v${String(options.version)}`;
        return key;
      },
    }),
  };
});

vi.mock("@/components/api-handle/note-handle", () => ({
  useNoteHandle: () => ({
    handleNoteHistoryList: mocks.handleNoteHistoryList,
    handleNoteHistoryDetail: mocks.handleNoteHistoryDetail,
    handleRestoreFromHistory: mocks.handleRestoreFromHistory,
  }),
}));

const longDeviceName = "MacBook-Pro-Studio-Workstation-Extremely-Long-Device-Identifier-2026";

const sampleHistory: NoteHistory[] = [
  {
    id: 101,
    noteId: 10,
    vaultId: 1,
    path: "notes/demo.md",
    clientName: "MacBook Air",
    clientType: "macOS",
    clientVersion: "2.7.7",
    version: 3,
    createdAt: "2026-12-29T10:00:00.000Z",
  },
  {
    id: 102,
    noteId: 10,
    vaultId: 1,
    path: "notes/demo.md",
    clientName: longDeviceName,
    clientType: "windows",
    clientVersion: "2.7.7",
    version: 2,
    createdAt: "2026-12-29T09:00:00.000Z",
  },
  {
    id: 103,
    noteId: 10,
    vaultId: 1,
    path: "notes/demo.md",
    clientName: "   ",
    clientType: "web",
    clientVersion: "3.9.8",
    version: 1,
    createdAt: "2026-12-29T08:00:00.000Z",
  },
];

describe("NoteHistoryModal device name column and locales", () => {
  beforeEach(() => {
    mocks.handleNoteHistoryList.mockReset();
    mocks.handleNoteHistoryDetail.mockReset();
    mocks.handleRestoreFromHistory.mockReset();
  });

  it("renders five scoped columns, truncated long names, N/A fallback, mobile device rows, pagination, and detail view", async () => {
    mocks.handleNoteHistoryList.mockImplementation(
      (
        _vault: string,
        _notePath: string,
        _pathHash: string | undefined,
        page: number,
        pageSize: number,
        _isRecycle: boolean,
        callback: (data: NoteHistoryListResponse) => void
      ) => {
        callback({
          list: page === 1 ? sampleHistory : [sampleHistory[0]],
          pager: { page, pageSize, totalRows: 7 },
        });
      }
    );

    mocks.handleNoteHistoryDetail.mockImplementation(
      (_vault: string, id: number, callback: (data: NoteHistoryDetail) => void) => {
        callback({
          ...sampleHistory[0],
          id,
          content: "hello",
          diffs: [{ Type: 0, Text: "hello" }],
        });
      }
    );

    render(
      <NoteHistoryModal
        isOpen={true}
        onClose={vi.fn()}
        vault="doge"
        notePath="notes/demo.md"
      />
    );

    await waitFor(() => {
      expect(screen.getByRole("table")).toBeInTheDocument();
    });

    const table = screen.getByRole("table");
    const headers = within(table).getAllByRole("columnheader");
    expect(headers).toHaveLength(5);
    expect(headers.map((h) => h.textContent)).toEqual([
      "ui.history.versionLabel",
      "ui.history.clientSource",
      "ui.history.deviceName",
      "ui.common.updatedAt",
      "ui.common.viewDetail",
    ]);
    headers.forEach((header) => {
      expect(header).toHaveAttribute("scope", "col");
    });

    const bodyRows = within(table).getAllByRole("row").slice(1);
    expect(bodyRows).toHaveLength(3);

    expect(within(bodyRows[0]).getByText("MacBook Air")).toBeInTheDocument();

    const longDeviceCell = within(bodyRows[1]).getByText(longDeviceName);
    expect(longDeviceCell).toHaveAttribute("title", longDeviceName);
    expect(longDeviceCell).toHaveClass("truncate", "max-w-[168px]");

    expect(within(bodyRows[2]).getByText("ui.common.na")).toBeInTheDocument();

    // Mobile cards render device name row with label and fallback
    expect(screen.getAllByText("ui.history.deviceName:")).toHaveLength(3);
    expect(screen.getAllByText("ui.common.na")).toHaveLength(2);
    // On light green, 70% foreground falls below 4.5:1 on both layouts.
    for (const fallback of screen.getAllByText("ui.common.na")) {
      expect(fallback).toHaveClass("text-foreground");
    }

    // Clicking view calls detail handler
    const viewButtons = within(table).getAllByRole("button", { name: "ui.common.view" });
    fireEvent.click(viewButtons[0]);
    expect(mocks.handleNoteHistoryDetail).toHaveBeenCalledWith("doge", 101, expect.any(Function));
    await waitFor(() => {
      expect(screen.getByText("ui.history.diffDetails:v3")).toBeInTheDocument();
    });

    // Pagination triggers page 2 fetch, renders new row, and clears selected detail
    fireEvent.click(screen.getByRole("button", { name: "ui.common.next" }));
    await waitFor(() => {
      expect(mocks.handleNoteHistoryList).toHaveBeenLastCalledWith(
        "doge",
        "notes/demo.md",
        undefined,
        2,
        5,
        false,
        expect.any(Function)
      );
      expect(screen.queryByText("ui.history.diffDetails:v3")).not.toBeInTheDocument();
      expect(within(table).getAllByRole("row").slice(1)).toHaveLength(1);
    });
  });

  it("ignores in-flight detail response after changing page", async () => {
    let resolveDetail: ((data: NoteHistoryDetail) => void) | null = null;
    mocks.handleNoteHistoryList.mockImplementation(
      (
        _vault: string,
        _notePath: string,
        _pathHash: string | undefined,
        page: number,
        pageSize: number,
        _isRecycle: boolean,
        callback: (data: NoteHistoryListResponse) => void
      ) => {
        callback({
          list: page === 1 ? sampleHistory : [sampleHistory[1]],
          pager: { page, pageSize, totalRows: 7 },
        });
      }
    );
    mocks.handleNoteHistoryDetail.mockImplementation(
      (_vault: string, _id: number, callback: (data: NoteHistoryDetail) => void) => {
        resolveDetail = callback;
      }
    );

    render(
      <NoteHistoryModal
        isOpen={true}
        onClose={vi.fn()}
        vault="doge"
        notePath="notes/demo.md"
      />
    );

    await waitFor(() => {
      expect(screen.getByRole("table")).toBeInTheDocument();
    });

    const viewButtons = within(screen.getByRole("table")).getAllByRole("button", { name: "ui.common.view" });
    fireEvent.click(viewButtons[0]);

    // Turn page before detail resolves
    fireEvent.click(screen.getByRole("button", { name: "ui.common.next" }));
    await waitFor(() => {
      expect(mocks.handleNoteHistoryList).toHaveBeenCalledTimes(2);
    });

    // Late detail response from page 1 must not populate page 2
    resolveDetail?.({
      ...sampleHistory[0],
      content: "stale",
      diffs: [{ Type: 0, Text: "stale" }],
    });
    expect(screen.queryByText("ui.history.diffDetails:v3")).not.toBeInTheDocument();
  });

  it("uses colSpan=5 for both loading and empty states", async () => {
    let resolveList: ((data: NoteHistoryListResponse) => void) | null = null;
    mocks.handleNoteHistoryList.mockImplementation(
      (
        _vault: string,
        _notePath: string,
        _pathHash: string | undefined,
        _page: number,
        _pageSize: number,
        _isRecycle: boolean,
        callback: (data: NoteHistoryListResponse) => void
      ) => {
        resolveList = callback;
      }
    );

    render(
      <NoteHistoryModal
        isOpen={true}
        onClose={vi.fn()}
        vault="doge"
        notePath="notes/empty.md"
      />
    );

    const table = screen.getByRole("table");
    const loadingCell = within(table).getByText("ui.history.loading").closest("td");
    expect(loadingCell).toHaveAttribute("colSpan", "5");

    resolveList?.({
      list: [],
      pager: { page: 1, pageSize: 5, totalRows: 0 },
    });

    await waitFor(() => {
      const emptyCell = within(table).getByText("ui.history.noHistory").closest("td");
      expect(emptyCell).toHaveAttribute("colSpan", "5");
    });
  });

  it("defines ui.history.deviceName across all five locales", () => {
    for (const dict of [zhCN, zhTW, en, ja, ko]) {
      expect(typeof dict["ui.history.deviceName"]).toBe("string");
      expect(dict["ui.history.deviceName"].trim().length).toBeGreaterThan(0);
    }
  });
});
