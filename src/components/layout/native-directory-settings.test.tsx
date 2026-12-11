import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { NativeDirectorySettings } from "./native-directory-settings"
import zhCN from "@/i18n/locales/zh-CN"
import en from "@/i18n/locales/en"
import ja from "@/i18n/locales/ja"
import ko from "@/i18n/locales/ko"
import zhTW from "@/i18n/locales/zh-TW"
import type { NativeDirectoryMapping } from "@/lib/types/native-directory"
import type { VaultType } from "@/lib/types/vault"

const mocks = vi.hoisted(() => ({
  getOverview: vi.fn(), getMigrationCheck: vi.fn(), saveSettings: vi.fn(), saveMapping: vi.fn(), deleteMapping: vi.fn(), runAction: vi.fn(), getConflicts: vi.fn(), resolveConflict: vi.fn(), getUsers: vi.fn(), getVaults: vi.fn(),
}))

const translate = (key: string, options?: Record<string, unknown>) => {
  const template = (zhCN as Record<string, string>)[key] || key
  return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options?.[name] ?? ""))
}
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: translate }),
}))
vi.mock("@/components/api-handle/native-directory-handle", () => ({ useNativeDirectoryHandle: () => mocks }))
vi.mock("@/components/common/Toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const mapping: NativeDirectoryMapping = {
  id: 7, name: "博客目录", uid: 2, vaultId: 3, path: "/srv/notes/notes/blog", root: "/srv/notes", relativePath: "notes/blog", initialized: true, mode: "bidirectional",
  includeNotes: true, includeAttachments: true, includeFolders: true, includeSettings: false,
  excludePatterns: [], enabled: true, status: "idle", pendingCount: 0, failedCount: 0, conflictCount: 1, lastError: "",
}
const overview = { enabled: false, allowedRoots: ["/srv/notes"], mappings: [mapping] }

function setup() {
  Element.prototype.scrollIntoView = vi.fn()
  Element.prototype.hasPointerCapture = vi.fn(() => false)
  Element.prototype.setPointerCapture = vi.fn()
  Element.prototype.releasePointerCapture = vi.fn()
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  return render(<NativeDirectorySettings />)
}

describe("NativeDirectorySettings", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.stubGlobal("localStorage", { getItem: vi.fn(() => "test-token"), setItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn() })
    vi.clearAllMocks()
    mocks.getOverview.mockResolvedValue(overview)
    mocks.getMigrationCheck.mockResolvedValue({ onlineLegacyClients: [], candidates: [], scanTruncated: false })
    mocks.saveSettings.mockResolvedValue({ ...overview, enabled: true })
    mocks.runAction.mockResolvedValue({ action: "enable", mapping })
    mocks.deleteMapping.mockResolvedValue(null)
    mocks.getConflicts.mockResolvedValue([{ id: 11, mappingId: 7, path: "a.md", kind: "note", reason: "本地与服务端均有改动", localHash: "0123456789abcdef0123456789abcdef", serverHash: "fedcba9876543210fedcba9876543210", state: "pending", createdAt: "2026-12-01T00:00:00Z" }])
    mocks.resolveConflict.mockResolvedValue({ state: "resolved" })
  })

  it("loads the global switch without enabling it implicitly and saves the draft settings path", async () => {
    setup()
    const checkbox = await screen.findByRole("checkbox", { name: "启用本地目录同步" })
    expect(checkbox).not.toBeChecked()
    fireEvent.click(checkbox)
    fireEvent.click(screen.getByRole("button", { name: "保存设置" }))
    await waitFor(() => expect(mocks.saveSettings).toHaveBeenCalledWith(true))
  })

  it("requires adoption confirmation and explains that scans and time do not overwrite files", async () => {
    setup()
    fireEvent.click(await screen.findByRole("button", { name: "初始化目录" }))
    expect(screen.getByText("建立目录与笔记库的初始对照基线，并写入内部安全标记（空目录与已有目录首次同步前都需要这一步）。这一步不会修改笔记文件；如果目录中已有内容不一致的文件，会先列入冲突列表，绝不会按修改时间盲目覆盖。")).toBeInTheDocument()
    expect(mocks.runAction).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "确认初始化" }))
    await waitFor(() => expect(mocks.runAction).toHaveBeenCalledWith(7, "adopt"))
  })

  it("only removes the mapping registration after a file-preserving confirmation", async () => {
    setup()
    fireEvent.click(await screen.findByRole("button", { name: "删除映射登记" }))
    expect(screen.getByText("只会停止并删除这条映射的管理登记，目录及其中已同步的普通文件都会保留。不会删除目录或文件。")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "删除登记，保留文件" }))
    await waitFor(() => expect(mocks.deleteMapping).toHaveBeenCalledWith(7))
  })

  it("shows server conflict data and refreshes after a confirmed keep-server action", async () => {
    setup()
    fireEvent.click(await screen.findByRole("button", { name: "冲突" }))
    expect(await screen.findByText("a.md")).toBeInTheDocument()
    expect(screen.getByText("本地与服务端均有改动")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "保留服务端" }))
    fireEvent.click(screen.getByRole("button", { name: "确定" }))
    await waitFor(() => expect(mocks.resolveConflict).toHaveBeenCalledWith(7, 11, "keep_server"))
    expect(mocks.getConflicts).toHaveBeenCalledTimes(2)
    expect(mocks.getOverview).toHaveBeenCalledTimes(2)
  })

  it("renders only the returned scan preview", async () => {
    mocks.runAction.mockResolvedValue({ action: "scan", mapping, preview: { matchedCount: 2, remoteOnlyCount: 1, localOnlyCount: 0, conflictCount: 0, entries: [{ path: "a.md", kind: "note", action: "write", reason: "仅服务端" }] } })
    setup()
    fireEvent.click(await screen.findByRole("button", { name: "扫描预览" }))
    expect(await screen.findByText("以下是服务端本次实际扫描的结果；扫描本身不会修改目录文件。")).toBeInTheDocument()
    expect(screen.getByText("a.md")).toBeInTheDocument()
  })

  it("restores root and relative path when editing with multiple allowed roots", async () => {
    mocks.getOverview.mockResolvedValue({ ...overview, allowedRoots: ["/srv/notes", "/srv/archive"] })
    mocks.getUsers.mockResolvedValue([{ uid: 2, username: "editor" }])
    mocks.getVaults.mockResolvedValue([{ id: "3", vault: "博客" }])
    setup()
    fireEvent.click(await screen.findByRole("button", { name: "编辑" }))
    const relativePath = await screen.findByLabelText("保存子目录（可选）")
    expect(relativePath).toHaveValue("notes/blog")
    fireEvent.change(screen.getByLabelText("映射名称"), { target: { value: "博客映射" } })
    fireEvent.click(screen.getByRole("button", { name: "保存" }))
    await waitFor(() => expect(mocks.saveMapping).toHaveBeenCalledWith(expect.objectContaining({ root: "/srv/notes", relativePath: "notes/blog" }), 7))
  })

  it("formats millisecond timestamps and treats zero as never", async () => {
    mocks.getOverview.mockResolvedValue({ ...overview, mappings: [{ ...mapping, lastScanAt: 1767225600000, lastSyncAt: 0 }] })
    setup()
    await screen.findByText("博客目录")
    expect(screen.getByText(`上次扫描: ${new Date(1767225600000).toLocaleString()}`)).toBeInTheDocument()
    expect(screen.getByText("上次同步: 从未使用")).toBeInTheDocument()
  })

  it("keeps all five locales aligned for the new UI keys", () => {
    const keys = Object.keys(zhCN).filter((key) => key.startsWith("ui.nativeDirectory."))
    expect(keys.length).toBeGreaterThan(80)
    for (const dictionary of [en, ja, ko, zhTW]) {
      expect(Object.keys(dictionary).filter((key) => key.startsWith("ui.nativeDirectory.")).sort()).toEqual(keys.sort())
    }
  })

  it("shows vault name, un-adopted badge and disables enable/rescan before adopt", async () => {
    mocks.getOverview.mockResolvedValue({
      ...overview,
      mappings: [{ ...mapping, enabled: false, initialized: false, vaultName: "主库", status: "disabled" }],
    })
    setup()
    expect(await screen.findByText("主库 (#3)")).toBeInTheDocument()
    expect(screen.getByText("待初始化")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "启用" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "重新扫描" })).toBeDisabled()
  })

  it("locks uid/vault/root/relativePath after initialization and allows empty relativePath on new mapping", async () => {
    mocks.getUsers.mockResolvedValue([{ uid: 2, username: "editor" }])
    mocks.getVaults.mockResolvedValue([{ id: "3", vault: "主库" }])
    mocks.saveMapping.mockResolvedValue({ ...mapping, id: 8 })
    setup()

    fireEvent.click(await screen.findByRole("button", { name: "编辑" }))
    expect(await screen.findByText(/已初始化的映射不能修改用户/)).toBeInTheDocument()
    expect(screen.getByLabelText("保存子目录（可选）")).toBeDisabled()

    fireEvent.click(screen.getByRole("button", { name: "新增" }))
    await screen.findByLabelText("映射名称")
    fireEvent.change(screen.getByLabelText("映射名称"), { target: { value: "root-only" } })
    // Select user/vault/root via triggers
    const comboboxes = screen.getAllByRole("combobox")
    fireEvent.click(comboboxes[0])
    fireEvent.click(await screen.findByRole("option", { name: "editor (#2)" }))
    await waitFor(() => expect(mocks.getVaults).toHaveBeenCalledWith(2))
    fireEvent.click(comboboxes[1])
    fireEvent.click(await screen.findByRole("option", { name: "主库" }))
    fireEvent.click(screen.getByRole("button", { name: "保存" }))
    await waitFor(() => expect(mocks.saveMapping).toHaveBeenCalledWith(expect.objectContaining({ relativePath: "" }), undefined))
  })

  it("disables keep_local in readonly conflict dialog and preserves keep_both", async () => {
    mocks.getOverview.mockResolvedValue({
      ...overview,
      mappings: [{ ...mapping, mode: "readonly" }],
    })
    setup()
    fireEvent.click(await screen.findByRole("button", { name: "冲突" }))
    expect(await screen.findByRole("button", { name: "保留本地" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "保留服务端" })).not.toBeDisabled()
    expect(screen.getByRole("button", { name: "两者都保留" })).not.toBeDisabled()
    expect(screen.getByRole("button", { name: "跳过" })).not.toBeDisabled()
  })

  it("renders truncation notice in scan preview and expands old CLI migration guide", async () => {
    mocks.getMigrationCheck.mockResolvedValue({
      onlineLegacyClients: [
        { uid: "2", clientName: "nas-cli", clientType: "fns-cli", clientVersion: "1.4.2", remoteAddr: "127.0.0.1:45122", tokenId: 9, startTime: "2026-12-01T10:00:00Z" },
      ],
      candidates: [],
      scanTruncated: false,
    })
    mocks.runAction.mockResolvedValue({
      action: "scan",
      mapping,
      preview: { matchedCount: 250, remoteOnlyCount: 0, localOnlyCount: 0, conflictCount: 0, truncated: true, entries: [{ path: "a.md", kind: "note", action: "in_sync", reason: "" }] },
    })
    setup()
    fireEvent.click(await screen.findByRole("button", { name: "扫描预览" }))
    expect(await screen.findByText(/预览明细已达 200 条上限/)).toBeInTheDocument()
    const closeButtons = screen.getAllByRole("button", { name: "关闭" })
    fireEvent.click(closeButtons[closeButtons.length - 1])

    const toggle = screen.getByRole("button", { name: /从旧版 FastNodeSync-CLI 迁移与处置引导/ })
    expect(toggle).toHaveAttribute("aria-expanded", "false")
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByText(/旧版 CLI 服务与残留清理建议/)).toBeInTheDocument()
  })

  it("shows live legacy CLI warning and fills mapping form from detected candidates", async () => {
    mocks.getUsers.mockResolvedValue([{ uid: 2, username: "doge" }])
    mocks.getVaults.mockResolvedValue([{ id: "3", vault: "legacy" }])
    mocks.getMigrationCheck.mockResolvedValue({
      onlineLegacyClients: [
        { uid: "2", clientName: "nas-cli", clientType: "fns-cli", clientVersion: "1.4.2", remoteAddr: "127.0.0.1:45122", tokenId: 9, startTime: "2026-12-01T10:00:00Z" },
      ],
      candidates: [
        { root: "/srv/notes", relativePath: "legacy/vault", path: "/srv/notes/legacy/vault", hasStateFile: true, alreadyAdopted: false },
      ],
      scanTruncated: false,
    })

    setup()
    expect(await screen.findByText(/检测到 1 个旧版 FastNodeSync-CLI 正在连接/)).toBeInTheDocument()
    expect(screen.getByText(/nas-cli \(fns-cli 1.4.2\)/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: /从旧版 FastNodeSync-CLI 迁移与处置引导/ }))
    expect(screen.getByText("/srv/notes/legacy/vault")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "填入映射表单" }))

    expect(await screen.findByLabelText("映射名称")).toHaveValue("vault")
    expect(screen.getByLabelText("保存子目录（可选）")).toHaveValue("legacy/vault")
    expect(screen.getByLabelText("排除规则")).toHaveValue(".git/**\n.trash/**\n*.tmp")
    expect(screen.getByRole("checkbox", { name: "启用此映射" })).not.toBeChecked()
  })

  it("parses pasted legacy config.yaml locally without retaining secrets and pre-fills form", async () => {
    mocks.getUsers.mockResolvedValue([{ uid: 2, username: "doge" }])
    mocks.getVaults.mockResolvedValue([{ id: "8", vault: "doge" }])
    mocks.getMigrationCheck.mockResolvedValue({
      onlineLegacyClients: [
        { uid: "2", clientName: "nas-cli", clientType: "fns-cli", clientVersion: "1.4.2", remoteAddr: "127.0.0.1:45122", tokenId: 9, startTime: "2026-12-01T10:00:00Z" },
      ],
      candidates: [],
      scanTruncated: false,
    })
    mocks.saveMapping.mockResolvedValue({ ...mapping, id: 12 })

    setup()
    fireEvent.click(await screen.findByRole("button", { name: /从旧版 FastNodeSync-CLI 迁移与处置引导/ }))
    const yamlToggle = screen.getByRole("button", { name: /可选：手动粘贴旧 config\.yaml/ })
    expect(yamlToggle).toHaveAttribute("aria-expanded", "false")
    fireEvent.click(yamlToggle)
    const yamlBox = screen.getByLabelText(/粘贴旧版 FastNodeSync-CLI 的 config\.yaml/)
    fireEvent.change(yamlBox, {
      target: {
        value: [
          "server:",
          "  vault: doge",
          "  token: top-secret-should-not-remain",
          "sync:",
          "  watch_path: /srv/notes/doge-vault",
          "  sync_notes: true",
          "  sync_files: false",
          "  sync_config: true",
          "  exclude_patterns:",
          "    - \".trash/**\"",
        ].join("\n"),
      },
    })
    fireEvent.click(screen.getByRole("button", { name: "解析并预填表单" }))

    expect(yamlBox).toHaveValue("")
    expect(document.body.textContent).not.toContain("top-secret-should-not-remain")
    expect(screen.getByText(/自动忽略敏感凭据/)).toBeInTheDocument()
    expect(await screen.findByLabelText("映射名称")).toHaveValue("doge")
    expect(screen.getByLabelText("保存子目录（可选）")).toHaveValue("doge-vault")
    await waitFor(() => expect(mocks.getVaults).toHaveBeenCalledWith(2))
    await waitFor(() => expect(screen.getByRole("button", { name: "保存" })).not.toBeDisabled())
    fireEvent.click(screen.getByRole("button", { name: "保存" }))
    await waitFor(() => {
      expect(mocks.saveMapping).toHaveBeenCalledWith(expect.objectContaining({
        name: "doge",
        uid: 2,
        vaultId: 8,
        root: "/srv/notes",
        relativePath: "doge-vault",
        mode: "readonly",
        enabled: false,
        includeNotes: true,
        includeAttachments: false,
        includeSettings: true,
        excludePatterns: [".trash/**"],
      }), undefined)
    })
  })

  it("expands CLI quick reference with dynamic mapping values and copies agent snippet without secrets", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } })
    mocks.getOverview.mockResolvedValue({
      ...overview,
      mappings: [{ ...mapping, vaultName: "doge" }],
    })

    setup()
    const cliToggle = await screen.findByRole("button", { name: /命令行与本地智能体调用速查/ })
    expect(cliToggle).toHaveAttribute("aria-expanded", "false")
    fireEvent.click(cliToggle)
    expect(cliToggle).toHaveAttribute("aria-expanded", "true")

    expect(screen.getByText(/fast-note-sync-service native-dir --json scan --id 7/)).toBeInTheDocument()
    expect(screen.getByText(/note get --vault "doge"/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "一键复制给智能体" }))
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
    const copied = writeText.mock.calls[0][0] as string
    expect(copied).toContain("fast-note-sync-service native-dir --json status")
    expect(copied).toContain("<YOUR_ADMIN_API_TOKEN>")
    expect(copied).toContain("/api/mcp")
    expect(copied).not.toContain("test-token")
  })

  it("renders plain-language allowlist scope and copies live migration/decommission prompt", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } })
    mocks.getOverview.mockResolvedValue({ enabled: false, allowedRoots: [], mappings: [] })
    mocks.getMigrationCheck.mockResolvedValue({
      onlineLegacyClients: [
        { uid: "1", clientName: "nas-cli", clientType: "fns-cli", clientVersion: "1.4.2", remoteAddr: "127.0.0.1:43410", tokenId: 9, startTime: "2026-12-02T01:00:00Z" },
      ],
      candidates: [
        { root: "/fast-note-sync/native", relativePath: "doge", path: "/fast-note-sync/native/doge", hasStateFile: true, alreadyAdopted: false },
      ],
      scanTruncated: false,
    })

    setup()
    expect(await screen.findByText("允许同步的文件夹")).toBeInTheDocument()
    expect(screen.getByText(/尚未设置存放文件夹/)).toBeInTheDocument()
    const setupToggle = screen.getByRole("button", { name: /怎么配置？（含复制示例）/ })
    expect(setupToggle).toHaveAttribute("aria-expanded", "false")
    fireEvent.click(setupToggle)
    expect(setupToggle).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByText(/docker-compose\.yml/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "复制配置示例" }))
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
    expect(writeText.mock.calls[0][0]).toContain("allowed-roots:")
    writeText.mockClear()

    fireEvent.click(screen.getByRole("button", { name: /从旧版 FastNodeSync-CLI 迁移与处置引导/ }))
    fireEvent.click(screen.getByRole("button", { name: "一键复制迁移与拆除提示词给智能体" }))
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))

    const prompt = writeText.mock.calls[0][0] as string
    expect(prompt).toContain("nas-cli (fns-cli 1.4.2")
    expect(prompt).toContain("/fast-note-sync/native/doge")
    expect(prompt).toContain("五阶段迁移与拆除流程")
    expect(prompt).toContain("<YOUR_ADMIN_API_TOKEN>")
    expect(prompt).not.toContain("test-token")
  })

  it("enables YAML parse and previews pre-filled form even when allowed-roots is not configured", async () => {
    mocks.getUsers.mockResolvedValue([{ uid: 1, username: "doge" }])
    mocks.getVaults.mockResolvedValue([{ id: "5", vault: "doge" }])
    mocks.getOverview.mockResolvedValue({ enabled: false, allowedRoots: [], mappings: [] })
    mocks.getMigrationCheck.mockResolvedValue({
      onlineLegacyClients: [
        { uid: "1", clientName: "nas-cli", clientType: "fns-cli", clientVersion: "1.4.2", remoteAddr: "127.0.0.1:45122", tokenId: 9, startTime: "2026-12-01T10:00:00Z" },
      ],
      candidates: [],
      scanTruncated: false,
    })

    const sampleYaml = [
      "server:",
      "  api: http://127.0.0.1:9000",
      "  token: ",
      "  vault: doge",
      "sync:",
      "  watch_path: ./vault",
      "  sync_notes: true",
      "  sync_files: true",
      "  sync_config: true",
      "  exclude_patterns:",
      "  - .git/**",
      "  - .trash/**",
      "  - '*.tmp'",
      "  - .qoder/**",
      "  file_chunk_size: 524288",
      "client:",
      "  reconnect_max_retries: 15",
      "  reconnect_base_delay: 3",
      "  heartbeat_interval: 30",
      "logging:",
      "  level: INFO",
      "  file: ''",
    ].join("\n")

    setup()
    expect(await screen.findByRole("heading", { name: "本地目录 / CLI" })).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: /从旧版 FastNodeSync-CLI 迁移与处置引导/ }))
    fireEvent.click(screen.getByRole("button", { name: /可选：手动粘贴旧 config\.yaml/ }))
    const yamlBox = screen.getByLabelText(/粘贴旧版 FastNodeSync-CLI 的 config\.yaml/)
    fireEvent.change(yamlBox, { target: { value: sampleYaml } })

    const parseBtn = screen.getByRole("button", { name: "解析并预填表单" })
    expect(parseBtn).not.toBeDisabled()
    fireEvent.click(parseBtn)

    expect(yamlBox).toHaveValue("")
    expect(screen.getByText(/watch_path（\.\/vault）/)).toBeInTheDocument()
    expect(await screen.findByLabelText("映射名称")).toHaveValue("doge")
    expect(screen.getByRole("checkbox", { name: "笔记" })).toBeChecked()
    expect(screen.getByRole("checkbox", { name: "附件" })).toBeChecked()
    expect(screen.getByRole("checkbox", { name: "库配置" })).toBeChecked()
    expect(screen.getByLabelText("排除规则")).toHaveValue(".git/**\n.trash/**\n*.tmp\n.qoder/**")
    expect(screen.getByText(/当前暂无法保存/)).toBeInTheDocument()
    await waitFor(() => expect(mocks.getVaults).toHaveBeenCalledWith(1))
    expect(screen.getByRole("button", { name: "保存" })).toBeDisabled()
  })

  it("renders MappingForm without crashing when getVaults returns null", async () => {
    mocks.getUsers.mockResolvedValue([{ uid: 1, username: "admin" }])
    mocks.getVaults.mockResolvedValueOnce(null as unknown as VaultType[])
    mocks.getOverview.mockResolvedValue({ enabled: false, allowedRoots: [], mappings: [] })
    mocks.getMigrationCheck.mockResolvedValue({
      onlineLegacyClients: [
        { uid: "1", clientName: "nas-cli", clientType: "fns-cli", clientVersion: "1.4.2", remoteAddr: "127.0.0.1:45122", tokenId: 9, startTime: "2026-12-01T10:00:00Z" },
      ],
      candidates: [],
      scanTruncated: false,
    })

    setup()
    fireEvent.click(await screen.findByRole("button", { name: /从旧版 FastNodeSync-CLI 迁移与处置引导/ }))
    fireEvent.click(screen.getByRole("button", { name: /可选：手动粘贴旧 config\.yaml/ }))
    fireEvent.change(screen.getByLabelText(/粘贴旧版 FastNodeSync-CLI 的 config\.yaml/), {
      target: { value: "server:\n  vault: doge\nsync:\n  watch_path: ./vault\n" },
    })
    fireEvent.click(screen.getByRole("button", { name: "解析并预填表单" }))

    await waitFor(() => expect(mocks.getVaults).toHaveBeenCalledWith(1))
    expect(await screen.findByLabelText("映射名称")).toHaveValue("doge")
    expect(screen.getByRole("button", { name: "保存" })).toBeDisabled()
  })

  it("hides allowedRoot dropdown when single root is configured and updates live final path preview", async () => {
    mocks.getUsers.mockResolvedValue([{ uid: 1, username: "doge" }])
    mocks.getVaults.mockResolvedValue([{ id: "5", vault: "doge" }])
    mocks.getOverview.mockResolvedValue({ enabled: true, allowedRoots: ["/fast-note-sync/native"], mappings: [] })

    setup()
    fireEvent.click(await screen.findByRole("button", { name: "新增" }))
    await screen.findByLabelText("映射名称")

    // User + Vault + Sync mode = 3 comboboxes (no root selector).
    expect(screen.getAllByRole("combobox")).toHaveLength(3)
    expect(screen.getByText("已自动选中允许的文件夹：/fast-note-sync/native")).toBeInTheDocument()
    expect(screen.getByText("最终同步路径：/fast-note-sync/native")).toBeInTheDocument()
    expect(screen.getByLabelText("排除规则")).toHaveValue(".git/**\n.trash/**\n*.tmp")

    fireEvent.change(screen.getByLabelText("保存子目录（可选）"), { target: { value: "notes/blog" } })
    expect(screen.getByText("最终同步路径：/fast-note-sync/native/notes/blog")).toBeInTheDocument()
  })

  it("auto-fills defaults from server suggestedConfig and shows badge while keeping manual YAML paste collapsed", async () => {
    mocks.getUsers.mockResolvedValue([{ uid: 1, username: "doge" }])
    mocks.getVaults.mockResolvedValue([{ id: "9", vault: "doge" }])
    mocks.getOverview.mockResolvedValue({ enabled: true, allowedRoots: ["/fast-note-sync/legacy"], mappings: [] })
    mocks.getMigrationCheck.mockResolvedValue({
      onlineLegacyClients: [],
      candidates: [
        {
          root: "/fast-note-sync/legacy",
          relativePath: "vault",
          path: "/fast-note-sync/legacy/vault",
          hasStateFile: true,
          alreadyAdopted: false,
          suggestedConfig: {
            vaultName: "doge",
            includeNotes: true,
            includeAttachments: false,
            includeSettings: true,
            excludePatterns: [".git/**", ".qoder/**"],
          },
        },
      ],
      scanTruncated: false,
    })

    setup()
    fireEvent.click(await screen.findByRole("button", { name: /从旧版 FastNodeSync-CLI 迁移与处置引导/ }))
    expect(screen.getByRole("button", { name: /可选：手动粘贴旧 config\.yaml/ })).toHaveAttribute("aria-expanded", "false")
    expect(screen.queryByLabelText(/粘贴旧版 FastNodeSync-CLI 的 config\.yaml/)).not.toBeInTheDocument()
    expect(screen.getByText("已读取非敏感配置默认值")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "填入映射表单" }))
    expect(await screen.findByText(/邻近旧配置自动预填笔记库与同步选项/)).toBeInTheDocument()
    expect(screen.getByLabelText("映射名称")).toHaveValue("doge")
    expect(screen.getByRole("checkbox", { name: "笔记" })).toBeChecked()
    expect(screen.getByRole("checkbox", { name: "附件" })).not.toBeChecked()
    expect(screen.getByRole("checkbox", { name: "库配置" })).toBeChecked()
    expect(screen.getByLabelText("排除规则")).toHaveValue(".git/**\n.qoder/**")
    await waitFor(() => expect(mocks.getVaults).toHaveBeenCalledWith(1))
  })

  it("hides legacy CLI migration guide and warnings when no legacy CLI or candidate is detected", async () => {
    mocks.getOverview.mockResolvedValue({ enabled: true, allowedRoots: ["/srv/notes"], mappings: [] })
    mocks.getMigrationCheck.mockResolvedValue({ onlineLegacyClients: [], candidates: [], scanTruncated: false })

    setup()
    expect(await screen.findByRole("heading", { name: "本地目录 / CLI" })).toBeInTheDocument()
    expect(screen.getByRole("checkbox", { name: "启用本地目录同步" })).toBeInTheDocument()
    expect(screen.getByText("允许同步的文件夹")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "目录映射" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /命令行与本地智能体调用速查/ })).toBeInTheDocument()

    expect(screen.queryByRole("button", { name: /从旧版 FastNodeSync-CLI 迁移与处置引导/ })).toBeNull()
    expect(screen.queryByText(/检测到 .* 旧版 FastNodeSync-CLI/)).toBeNull()
    expect(screen.queryByText(/可选：手动粘贴旧 config\.yaml/)).toBeNull()
  })

  it("renders distinct plain-language states for 0, 1, and multiple allowed folders without middot joining", async () => {
    mocks.getOverview.mockResolvedValue({ enabled: true, allowedRoots: [], mappings: [] })
    const view = setup()
    expect(await screen.findByText(/完成上方文件夹配置并重启服务后/)).toBeInTheDocument()
    expect(screen.queryByText(/不会动到服务器其它位置/)).toBeNull()
    view.unmount()

    mocks.getOverview.mockResolvedValue({ enabled: true, allowedRoots: ["/data/notes"], mappings: [] })
    const singleView = setup()
    expect(await screen.findByText("/data/notes")).toBeInTheDocument()
    expect(screen.getByText("网页端只能将笔记同步到该文件夹或其子文件夹内，不会动到服务器其它位置。")).toBeInTheDocument()
    expect(screen.getByText(/还没有绑定任何文件夹/)).toBeInTheDocument()
    singleView.unmount()

    mocks.getOverview.mockResolvedValue({ enabled: true, allowedRoots: ["/data/notes", "/data/archive"], mappings: [] })
    setup()
    const listItems = await screen.findAllByRole("listitem")
    expect(listItems.map((node) => node.textContent)).toEqual(["/data/notes", "/data/archive"])
    expect(document.body.textContent).not.toContain("/data/notes · /data/archive")
    expect(screen.getByText("网页端只能将笔记同步到上面列出的文件夹或其子文件夹内，不会动到服务器其它位置。")).toBeInTheDocument()
  })

  it("re-checks legacy CLI on enable and proceeds immediately when cleared or other UID only", async () => {
    const legacyClient = { uid: "2", clientName: "nas-cli", clientType: "fns-cli", clientVersion: "1.4.2", remoteAddr: "127.0.0.1:45122", tokenId: 9, startTime: "2026-12-01T10:00:00Z" }
    mocks.getOverview.mockResolvedValue({ ...overview, mappings: [{ ...mapping, enabled: false, status: "disabled" }] })
    mocks.getMigrationCheck
      .mockResolvedValueOnce({ onlineLegacyClients: [legacyClient], candidates: [], scanTruncated: false })
      .mockResolvedValueOnce({ onlineLegacyClients: [], candidates: [], scanTruncated: false })

    const view = setup()
    expect(await screen.findByText(/检测到 1 个旧版 FastNodeSync-CLI 正在连接/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "启用" }))
    await waitFor(() => expect(mocks.runAction).toHaveBeenCalledWith(7, "enable"))
    await waitFor(() => expect(screen.queryByText(/检测到 1 个旧版 FastNodeSync-CLI 正在连接/)).toBeNull())
    expect(screen.queryByText("该账号仍有旧版 FastNodeSync-CLI 正在连接")).toBeNull()
    view.unmount()

    vi.clearAllMocks()
    mocks.getOverview.mockResolvedValue({ ...overview, mappings: [{ ...mapping, enabled: false, status: "disabled", uid: 2 }] })
    mocks.runAction.mockResolvedValue({ action: "enable", mapping })
    mocks.getMigrationCheck.mockResolvedValue({
      onlineLegacyClients: [{ ...legacyClient, uid: "99" }],
      candidates: [],
      scanTruncated: false,
    })

    setup()
    fireEvent.click(await screen.findByRole("button", { name: "启用" }))
    await waitFor(() => expect(mocks.runAction).toHaveBeenCalledWith(7, "enable"))
    expect(screen.queryByText("该账号仍有旧版 FastNodeSync-CLI 正在连接")).toBeNull()
  })

  it("shows moderate confirmation on same-UID online legacy CLI without overlap, including bidirectional note", async () => {
    mocks.getOverview.mockResolvedValue({
      ...overview,
      mappings: [{ ...mapping, enabled: false, status: "disabled", mode: "bidirectional", path: "/srv/notes/notes/blog" }],
    })
    mocks.getMigrationCheck.mockResolvedValue({
      onlineLegacyClients: [
        { uid: "2", clientName: "nas-cli", clientType: "fns-cli", clientVersion: "1.4.2", remoteAddr: "127.0.0.1:45122", tokenId: 9, startTime: "2026-12-01T10:00:00Z" },
      ],
      candidates: [
        // Non-overlapping sibling prefix (/blog2 vs /blog) must stay moderate rather than high-risk.
        { root: "/srv/notes", relativePath: "notes/blog2", path: "/srv/notes/notes/blog2", hasStateFile: true, alreadyAdopted: false },
      ],
      scanTruncated: false,
    })

    setup()
    fireEvent.click(await screen.findByRole("button", { name: "启用" }))
    expect(await screen.findByText("该账号仍有旧版 FastNodeSync-CLI 正在连接")).toBeInTheDocument()
    expect(screen.getAllByText(/nas-cli \(fns-cli 1\.4\.2\)/).length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText(/当前映射为双向同步，也请确认下游应用只挂载了新目录/)).toBeInTheDocument()
    expect(mocks.runAction).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("button", { name: "确认不是同一目录，继续启用" }))
    await waitFor(() => expect(mocks.runAction).toHaveBeenCalledWith(7, "enable"))
  })

  it("shows high-risk warning when same-UID online legacy CLI overlaps a .fns_state.json candidate", async () => {
    mocks.getOverview.mockResolvedValue({
      ...overview,
      mappings: [{ ...mapping, enabled: false, status: "disabled", path: "/srv/notes/notes/blog" }],
    })
    mocks.getMigrationCheck.mockResolvedValue({
      onlineLegacyClients: [
        { uid: "2", clientName: "nas-cli", clientType: "fns-cli", clientVersion: "1.4.2", remoteAddr: "127.0.0.1:45122", tokenId: 9, startTime: "2026-12-01T10:00:00Z" },
      ],
      candidates: [
        { root: "/srv/notes", relativePath: "notes/blog", path: "/srv/notes/notes/blog", hasStateFile: true, alreadyAdopted: false },
      ],
      scanTruncated: false,
    })

    setup()
    fireEvent.click(await screen.findByRole("button", { name: "启用" }))
    expect(await screen.findByText("检测到旧版 CLI 可能正在同步同一目录")).toBeInTheDocument()
    expect(screen.getByText("检测到 .fns_state.json 的相关路径")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "先去停用旧 CLI" })).toBeInTheDocument()
    expect(mocks.runAction).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("button", { name: "我已确认不会写同一目录，强制继续" }))
    await waitFor(() => expect(mocks.runAction).toHaveBeenCalledWith(7, "enable"))
  })

  it("guards resume and first rescan, while skipping guard after first sync", async () => {
    mocks.getMigrationCheck.mockResolvedValue({
      onlineLegacyClients: [
        { uid: "2", clientName: "nas-cli", clientType: "fns-cli", clientVersion: "1.4.2", remoteAddr: "127.0.0.1:45122", tokenId: 9, startTime: "2026-12-01T10:00:00Z" },
      ],
      candidates: [],
      scanTruncated: false,
    })

    mocks.getOverview.mockResolvedValue({
      ...overview,
      mappings: [{ ...mapping, enabled: true, status: "paused", lastSyncAt: 0 }],
    })
    const pauseView = setup()
    fireEvent.click(await screen.findByRole("button", { name: "恢复" }))
    expect(await screen.findByText("该账号仍有旧版 FastNodeSync-CLI 正在连接")).toBeInTheDocument()
    expect(mocks.runAction).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "确认不是同一目录，继续同步" }))
    await waitFor(() => expect(mocks.runAction).toHaveBeenCalledWith(7, "resume"))
    pauseView.unmount()

    vi.clearAllMocks()
    mocks.runAction.mockResolvedValue({ action: "rescan", mapping })
    mocks.getMigrationCheck.mockResolvedValue({
      onlineLegacyClients: [
        { uid: "2", clientName: "nas-cli", clientType: "fns-cli", clientVersion: "1.4.2", remoteAddr: "127.0.0.1:45122", tokenId: 9, startTime: "2026-12-01T10:00:00Z" },
      ],
      candidates: [],
      scanTruncated: false,
    })
    mocks.getOverview.mockResolvedValue({
      ...overview,
      mappings: [{ ...mapping, enabled: true, status: "idle", lastSyncAt: 0 }],
    })
    const firstRescanView = setup()
    fireEvent.click(await screen.findByRole("button", { name: "重新扫描" }))
    expect(await screen.findByText("该账号仍有旧版 FastNodeSync-CLI 正在连接")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "确认不是同一目录，继续同步" }))
    await waitFor(() => expect(mocks.runAction).toHaveBeenCalledWith(7, "rescan"))
    firstRescanView.unmount()

    vi.clearAllMocks()
    mocks.runAction.mockResolvedValue({ action: "rescan", mapping })
    mocks.getMigrationCheck.mockResolvedValue({
      onlineLegacyClients: [
        { uid: "2", clientName: "nas-cli", clientType: "fns-cli", clientVersion: "1.4.2", remoteAddr: "127.0.0.1:45122", tokenId: 9, startTime: "2026-12-01T10:00:00Z" },
      ],
      candidates: [],
      scanTruncated: false,
    })
    mocks.getOverview.mockResolvedValue({
      ...overview,
      mappings: [{ ...mapping, enabled: true, status: "running", lastSyncAt: 1767225600000 }],
    })
    setup()
    fireEvent.click(await screen.findByRole("button", { name: "重新扫描" }))
    await waitFor(() => expect(mocks.runAction).toHaveBeenCalledWith(7, "rescan"))
    expect(screen.queryByText("该账号仍有旧版 FastNodeSync-CLI 正在连接")).toBeNull()
  })

  it("shows synced file count and per-kind breakdown, and includes enabled settings", async () => {
    mocks.getOverview.mockResolvedValue({
      ...overview,
      mappings: [{
        ...mapping,
        syncedCountsAvailable: true,
        syncedFileCount: 2412,
        syncedNoteCount: 1603,
        syncedAttachmentCount: 809,
        syncedFolderCount: 286,
        syncedSettingCount: 0,
      }],
    })
    const populatedView = setup()
    expect(await screen.findByText("已同步文件")).toBeInTheDocument()
    expect(screen.getByText("2412")).toBeInTheDocument()
    expect(screen.getByText("笔记 1603 · 附件 809 · 文件夹 286")).toBeInTheDocument()
    expect(screen.getByText("按已确认的同步记录统计")).toBeInTheDocument()
    populatedView.unmount()

    mocks.getOverview.mockResolvedValue({
      ...overview,
      mappings: [{
        ...mapping,
        includeSettings: true,
        syncedCountsAvailable: true,
        syncedFileCount: 2420,
        syncedNoteCount: 1603,
        syncedAttachmentCount: 809,
        syncedFolderCount: 286,
        syncedSettingCount: 8,
      }],
    })
    setup()
    expect(await screen.findByText("2420")).toBeInTheDocument()
    expect(screen.getByText("笔记 1603 · 附件 809 · 文件夹 286 · 库配置 8")).toBeInTheDocument()
  })

  it("marks explicit unavailable statistics without affecting task counts", async () => {
    mocks.getOverview.mockResolvedValue({
      ...overview,
      mappings: [{ ...mapping, syncedCountsAvailable: false, pendingCount: 7, failedCount: 2 }],
    })
    setup()
    expect(await screen.findByText("统计暂不可用")).toBeInTheDocument()
    expect(screen.queryByText(/笔记 .*附件/)).toBeNull()
    expect(screen.getByText("待处理").previousSibling).toHaveTextContent("7")
    expect(screen.getByText("失败").previousSibling).toHaveTextContent("2")
  })

  it("supports legacy totals and breakdowns without a capability flag", async () => {
    mocks.getOverview.mockResolvedValue({
      ...overview,
      mappings: [{ ...mapping, syncedFileCount: 3, syncedNoteCount: 2, syncedAttachmentCount: 1 }],
    })
    const totalView = setup()
    expect(await screen.findByText("已同步文件")).toBeInTheDocument()
    expect(screen.getByText("3")).toBeInTheDocument()
    expect(screen.getByText(/笔记 2 · 附件 1/)).toBeInTheDocument()
    totalView.unmount()

    mocks.getOverview.mockResolvedValue({
      ...overview,
      mappings: [{ ...mapping, syncedNoteCount: 2, syncedAttachmentCount: 1 }],
    })
    setup()
    expect(await screen.findByText("3")).toBeInTheDocument()
    expect(screen.getByText(/笔记 2 · 附件 1/)).toBeInTheDocument()
  })

  it("does not show a false zero when count fields are missing", async () => {
    mocks.getOverview.mockResolvedValue({
      ...overview,
      mappings: [{ ...mapping, syncedCountsAvailable: true }],
    })
    setup()
    expect(await screen.findByText("已同步文件")).toBeInTheDocument()
    expect(screen.getByText("已同步文件").previousSibling).toHaveTextContent("-")
    expect(screen.getByText("笔记 - · 附件 - · 文件夹 -")).toBeInTheDocument()
    expect(screen.queryByText("笔记 0 · 附件 0 · 文件夹 0")).toBeNull()
  })

  it("keeps real zero counts visible without a capability flag", async () => {
    mocks.getOverview.mockResolvedValue({
      ...overview,
      mappings: [{ ...mapping, syncedFileCount: 0, syncedNoteCount: 0, syncedAttachmentCount: 0, syncedFolderCount: 0 }],
    })
    setup()
    expect(await screen.findByText("已同步文件")).toBeInTheDocument()
    expect(screen.getByText("已同步文件").previousSibling).toHaveTextContent("0")
    expect(screen.getByText("笔记 0 · 附件 0 · 文件夹 0")).toBeInTheDocument()
    expect(screen.queryByText("统计暂不可用")).toBeNull()
  })
})
