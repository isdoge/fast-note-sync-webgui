import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { McpSettings } from "./mcp-settings"
import zhCN from "@/i18n/locales/zh-CN"
import en from "@/i18n/locales/en"
import ja from "@/i18n/locales/ja"
import ko from "@/i18n/locales/ko"
import zhTW from "@/i18n/locales/zh-TW"
import type { AdminMCPConfig } from "@/lib/types/mcp-config"

const mocks = vi.hoisted(() => ({
  getConfig: vi.fn(),
  updateConfig: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}))

const translate = (key: string, options?: Record<string, unknown>) => {
  const template = (zhCN as Record<string, string>)[key] || key
  return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options?.[name] ?? ""))
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: translate }),
}))
vi.mock("@/components/api-handle/mcp-config-handle", () => ({
  useMcpConfigHandle: () => ({ getConfig: mocks.getConfig, updateConfig: mocks.updateConfig }),
}))
vi.mock("@/components/common/Toast", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}))

const baseConfig: AdminMCPConfig = {
  enabled: true,
  ssePingInterval: 30,
  disableLocalhostProtection: false,
  extApiUrl: "https://notes.example.test",
  oauth: {
    enabled: false,
    allowStaticFnsToken: true,
    resourceName: "",
    resource: "",
    issuer: "",
    authorizationServers: [],
    audience: [],
    vaults: [],
    defaultVaultName: "",
    defaultClient: "ChatGPT",
    defaultClientName: "ChatGPT",
    defaultFnsScope: "",
    scopesSupported: ["notes:read", "files:read"],
    requiredScopes: ["notes:read"],
    subjectMapping: { mode: "email_or_fixed_uid", claim: "email", fixedUid: 0 },
    stytch: { enabled: false, kind: "consumer", domain: "", secretConfigured: false },
  },
}

const fullOAuthConfig: AdminMCPConfig = {
  ...baseConfig,
  oauth: {
    enabled: true,
    allowStaticFnsToken: false,
    resourceName: "My Vault MCP",
    resource: "https://notes.example.test/api/mcp",
    issuer: "https://auth.example.test",
    authorizationServers: ["https://auth.example.test"],
    audience: ["https://notes.example.test/api/mcp"],
    vaults: ["doge", "work"],
    defaultVaultName: "doge",
    defaultClient: "Claude",
    defaultClientName: "Claude Desktop",
    defaultFnsScope: "p:mcp n:*",
    scopesSupported: ["notes:read", "notes:write"],
    requiredScopes: ["notes:read"],
    subjectMapping: { mode: "email_or_fixed_uid", claim: "email", fixedUid: 1 },
    stytch: { enabled: true, kind: "b2b", domain: "auth.example.test", secretConfigured: true },
  },
}

describe("McpSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
    mocks.getConfig.mockResolvedValue(baseConfig)
  })

  it("renders endpoints, folded MCP boundary description, and token guide without read-only OAuth summary", async () => {
    render(<McpSettings />)
    expect(await screen.findByText("https://notes.example.test/api/mcp")).toBeInTheDocument()
    expect(screen.getByText("https://notes.example.test/api/mcp/sse")).toBeInTheDocument()
    expect(screen.getByText(zhCN["ui.extensions.boundary.mcpDesc"])).toBeInTheDocument()
    expect(screen.getByText(zhCN["ui.mcp.tokenGuideDesc"])).toBeInTheDocument()
    expect(screen.queryByText(/OAuth 状态/)).not.toBeInTheDocument()
    expect(screen.queryByText("secretConfigured")).not.toBeInTheDocument()
  })

  it("still omits OAuth card even when server reports OAuth enabled", async () => {
    mocks.getConfig.mockResolvedValue(fullOAuthConfig)
    render(<McpSettings />)
    expect(await screen.findByText("https://notes.example.test/api/mcp")).toBeInTheDocument()
    expect(screen.queryByText("My Vault MCP")).not.toBeInTheDocument()
    expect(screen.queryByText("Stytch 集成")).not.toBeInTheDocument()
  })

  it("validates ssePingInterval client-side without calling updateConfig", async () => {
    render(<McpSettings />)
    const pingInput = await screen.findByLabelText("SSE 心跳间隔（秒）")
    fireEvent.change(pingInput, { target: { value: "3" } })
    fireEvent.click(screen.getByRole("button", { name: "保存设置" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("5 到 3600")
    expect(mocks.updateConfig).not.toHaveBeenCalled()

    fireEvent.change(pingInput, { target: { value: "3601" } })
    fireEvent.click(screen.getByRole("button", { name: "保存设置" }))
    expect(mocks.updateConfig).not.toHaveBeenCalled()
  })

  it("saves toggle immediately vs reload-required toast paths", async () => {
    mocks.updateConfig
      .mockResolvedValueOnce({ ...baseConfig, enabled: false, reloadRequired: false })
      .mockResolvedValueOnce({ ...baseConfig, enabled: true, ssePingInterval: 45, reloadRequired: true })

    render(<McpSettings />)
    const toggle = await screen.findByRole("checkbox", { name: "启用 MCP 服务" })
    expect(toggle).toBeChecked()

    fireEvent.click(toggle)
    fireEvent.click(screen.getByRole("button", { name: "保存设置" }))
    await waitFor(() => expect(mocks.updateConfig).toHaveBeenCalledWith({
      enabled: false,
      ssePingInterval: 30,
      disableLocalhostProtection: false,
    }))
    expect(mocks.toastSuccess).toHaveBeenCalledWith("MCP 设置已保存并即时生效")

    fireEvent.click(toggle)
    fireEvent.change(screen.getByLabelText("SSE 心跳间隔（秒）"), { target: { value: "45" } })
    fireEvent.click(screen.getByRole("button", { name: "保存设置" }))
    await waitFor(() => expect(mocks.updateConfig).toHaveBeenLastCalledWith({
      enabled: true,
      ssePingInterval: 45,
      disableLocalhostProtection: false,
    }))
    expect(mocks.toastSuccess).toHaveBeenLastCalledWith("MCP 设置已保存，部分参数需要服务重载后生效（约 5 秒内自动重载）")
  })

  it("keeps all five locales aligned for ui.mcp.*, ui.extensions.*, and ui.settings.extensionsConfig", () => {
    const mcpKeys = Object.keys(zhCN).filter((key) => key.startsWith("ui.mcp.")).sort()
    const extKeys = Object.keys(zhCN).filter((key) => key.startsWith("ui.extensions.")).sort()
    expect(mcpKeys.length).toBeGreaterThanOrEqual(18)
    expect(mcpKeys.some((key) => key.startsWith("ui.mcp.oauth."))).toBe(false)
    expect(extKeys.length).toBeGreaterThanOrEqual(7)
    for (const dict of [en, ja, ko, zhTW]) {
      const record = dict as Record<string, string>
      expect(record["ui.settings.extensionsConfig"]).toBeTruthy()
      expect(Object.keys(dict).filter((key) => key.startsWith("ui.mcp.")).sort()).toEqual(mcpKeys)
      expect(Object.keys(dict).filter((key) => key.startsWith("ui.extensions.")).sort()).toEqual(extKeys)
    }
  })
})
