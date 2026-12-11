import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { SystemSettings } from "./system-settings"
import zhCN from "@/i18n/locales/zh-CN"

const mocks = vi.hoisted(() => ({
  setDirty: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}))

const translate = (key: string, options?: Record<string, unknown>) => {
  const template = (zhCN as Record<string, string>)[key] || key
  return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options?.[name] ?? ""))
}

vi.mock("react-i18next", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-i18next")>()
  return {
    ...actual,
    useTranslation: () => ({ t: translate }),
  }
})
vi.mock("@/stores/app-store", () => ({
  useAppStore: (selector: (state: { setDirty: typeof mocks.setDirty }) => unknown) => selector({ setDirty: mocks.setDirty }),
}))
vi.mock("@/components/common/Toast", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}))
vi.mock("./version-overview", () => ({ VersionOverview: () => <div data-testid="version-overview" /> }))
vi.mock("./ws-client-list", () => ({ WSClientList: () => <div data-testid="ws-client-list" /> }))
vi.mock("./support-list", () => ({ SupportList: () => <div data-testid="support-list" /> }))
vi.mock("./overview", () => ({ Overview: ({ children }: { children?: ReactNode }) => <div data-testid="overview">{children}</div> }))
vi.mock("./user-managment", () => ({ UserManagment: () => <div data-testid="user-managment" /> }))
vi.mock("./source-probe-panel", () => ({ SourceProbePanel: () => <div data-testid="source-probe-panel" /> }))
vi.mock("./mcp-settings", () => ({
  McpSettings: () => (
    <div>
      <h2>{zhCN["ui.mcp.title"]}</h2>
    </div>
  ),
}))
vi.mock("./native-directory-settings", () => ({
  NativeDirectorySettings: () => (
    <div>
      <h2>{zhCN["ui.nativeDirectory.title"]}</h2>
    </div>
  ),
}))

describe("SystemSettings Extensions tab layout", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
    Element.prototype.scrollIntoView = vi.fn()
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
    vi.stubGlobal("localStorage", { getItem: vi.fn(() => "test-token"), setItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn() })
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes("/api/admin/config/cloudflare")) {
        return Promise.resolve({
          json: () => Promise.resolve({ code: 1, status: true, data: { enabled: false, token: "", logEnabled: false } }),
        } as Response)
      }
      if (url.includes("/api/admin/config/user_database")) {
        return Promise.resolve({
          json: () => Promise.resolve({ code: 1, status: true, data: { type: "" } }),
        } as Response)
      }
      return Promise.resolve({
        json: () => Promise.resolve({
          code: 1,
          status: true,
          data: {
            fontSet: "",
            authTokenKey: "",
            tokenExpiry: "",
            shareTokenKey: "",
            shareTokenExpiry: "",
            registerIsEnable: false,
            fileChunkSize: "512KB",
            softDeleteRetentionTime: "90d",
            uploadSessionTimeout: "1d",
            historyKeepVersions: 100,
            historySaveDelay: "10s",
            adminUid: 1,
            pullSource: "github",
            pullReleaseChannel: "release",
            webguiLoginTokenExpiry: "7d",
            webguiLoginTokenBindIp: false,
            defaultPageSize: 100,
            maxPageSize: 1000,
            defaultContextTimeout: 10,
            tempPath: "",
            isReturnSussess: true,
            syncLogRetentionTime: "7d",
            downloadSessionTimeout: "1h",
            workerPoolMaxWorkers: 100,
            workerPoolQueueSize: 1000,
            writeQueueCapacity: 1000,
            writeQueueTimeout: "30s",
            writeQueueIdleTime: "10m",
            wsReadMaxPayloadSize: "128MB",
            wsWriteMaxPayloadSize: "128MB",
            wsParallelEnabled: false,
            wsParallelGolimit: 5,
            wsCheckUtf8Enabled: false,
            wsCompressionEnabled: false,
            wsCompressionLevel: 1,
            wsCompressionThreshold: 512,
            ftsBleveEnabled: false,
            ftsBleveStoreRaw: false,
            gitName: "",
            gitEmail: "",
          },
        }),
      } as Response)
    }))
  })

  it("merges database and tunnel tabs into Extensions in the requested order without standalone boundary banner", async () => {
    render(<SystemSettings isDashboard={false} />)

    const extTab = await screen.findByRole("tab", { name: "扩展" })
    const tabNames = screen.getAllByRole("tab").map((tab) => tab.textContent?.trim())
    expect(tabNames).toEqual([
      zhCN["ui.settings.fontConfig"],
      zhCN["ui.settings.noteRelatedConfig"],
      zhCN["ui.settings.securityConfig"],
      zhCN["ui.settings.systemConfig"],
      zhCN["ui.settings.extensionsConfig"],
      zhCN["ui.settings.advancedConfig"],
    ])
    expect(screen.queryByRole("tab", { name: "数据库增强" })).toBeNull()
    expect(screen.queryByRole("tab", { name: "中继网关" })).toBeNull()

    fireEvent.mouseDown(extTab, { button: 0 })
    fireEvent.click(extTab)

    const tunnelHeading = await screen.findByRole("heading", { name: "中继网关" })
    const databaseHeading = screen.getByRole("heading", { name: "数据库增强" })
    const mcpHeading = screen.getByRole("heading", { name: "MCP 服务" })
    const nativeDirHeading = screen.getByRole("heading", { name: "本地目录 / CLI" })

    await waitFor(() => {
      expect(tunnelHeading.compareDocumentPosition(databaseHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(databaseHeading.compareDocumentPosition(mcpHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(mcpHeading.compareDocumentPosition(nativeDirHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    expect(screen.queryByText(zhCN["ui.extensions.boundary.title"])).toBeNull()
  })
})
