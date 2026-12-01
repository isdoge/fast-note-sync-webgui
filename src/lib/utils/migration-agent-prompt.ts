import type { NativeDirectoryLegacyCandidate, NativeDirectoryLegacyClient } from "@/lib/types/native-directory"

export interface MigrationAgentPromptMapping {
  id: number
  name: string
  path: string
  vaultName?: string
  mode: string
  enabled: boolean
}

export interface MigrationAgentPromptParams {
  serverBaseUrl: string
  allowedRoots: string[]
  onlineLegacyClients: NativeDirectoryLegacyClient[]
  candidates: NativeDirectoryLegacyCandidate[]
  existingMappings: MigrationAgentPromptMapping[]
  language?: string
}

export function buildMigrationAgentPrompt(params: MigrationAgentPromptParams): string {
  const isZh = (params.language || "zh-CN").toLowerCase().startsWith("zh")
  const baseUrl = params.serverBaseUrl.trim() || "<YOUR_SERVER_URL>"

  if (!isZh) {
    const rootsText = params.allowedRoots.length > 0
      ? params.allowedRoots.join(", ")
      : "NOT CONFIGURED YET (must mount host folder in Docker if containerized, add paths to config.yaml native-directory.allowed-roots, and restart server first)"
    const onlineText = params.onlineLegacyClients.length > 0
      ? params.onlineLegacyClients
          .map((c) => `  - ${c.clientName || c.clientType} (${c.clientType} ${c.clientVersion || "-"}, ${c.remoteAddr || "-"}, token #${c.tokenId})`)
          .join("\n")
      : "  - None currently connected"
    const candidatesText = params.candidates.length > 0
      ? params.candidates
          .map((c) => `  - ${c.path}${c.alreadyAdopted ? " [marker.json already present]" : ""}`)
          .join("\n")
      : "  - None detected under current allowlist (legacy watch_path may be outside allowed-roots or not mounted yet)"
    const mappingsText = params.existingMappings.length > 0
      ? params.existingMappings
          .map((m) => `  - #${m.id} ${m.name}: ${m.path} (vault=${m.vaultName || "-"}, mode=${m.mode}, enabled=${m.enabled})`)
          .join("\n")
      : "  - None"

    return [
      "Please migrate our legacy Python FastNodeSync-CLI directory sync to Fast Note Sync built-in Native Directory Sync, and safely decommission the legacy CLI only after explicit user confirmation at each gate.",
      "",
      "## Current Non-Secret Context (exported from WebGUI)",
      `- Server URL: ${baseUrl}`,
      `- Configured allowlist (native-directory.allowed-roots): ${rootsText}`,
      `- Online legacy CLI connections:`,
      onlineText,
      `- Detected candidate directories containing .fns_state.json:`,
      candidatesText,
      `- Existing native directory mappings:`,
      mappingsText,
      "",
      "## Safety Rules",
      "- Do NOT print, commit, or persist real tokens, passwords, or private keys; ask the user or use <YOUR_ADMIN_API_TOKEN> (manual admin API token from Token Management, not a WebGUI login JWT) only at runtime.",
      "- Never let legacy FastNodeSync-CLI and built-in Native Directory Sync run writes concurrently on the same folder.",
      "- Stop and wait for explicit user confirmation before adopting/enabling sync and before removing the legacy service or revoking tokens.",
      "",
      "## 5-Stage Migration & Decommission Workflow",
      "1. **Read-only Inspection**: Check how Fast Note Sync is deployed (Docker/Compose vs bare-metal), inspect container volume mounts (`docker-compose.yml` or equivalent) and server `config.yaml` (`native-directory.*`), and locate the legacy FastNodeSync-CLI service/container/cron unit plus its `config.yaml` (`watch_path`, `exclude_patterns`, `sync_*` — never echo `token`). Report findings cleanly.",
      "2. **Stop Legacy CLI & Backup First**: Before changing any directory state, stop the legacy FastNodeSync-CLI process (`systemctl --user stop ...` / system service / Docker / cron) and create recoverable backups of both the legacy CLI folder and the server `config` + `storage` directories.",
      "3. **Configure Mount & Server Allowlist**: If containerized, mount the host note directory into the container; add the server/container path to `native-directory.allowed-roots` in server `config.yaml`, then recreate/restart the server cleanly and verify health.",
      "4. **Create Read-only Mapping -> Preview Scan -> Adopt (Gated)**:",
      "   - Create a mapping with `mode: \"readonly\"` and `enabled: false`, carrying over legacy `exclude_patterns` and content switches.",
      "   - Run `fast-note-sync-service native-dir --server \"" + baseUrl + "\" --token \"<YOUR_ADMIN_API_TOKEN>\" --json scan --id <MAPPING_ID>` (or scan in WebGUI) and report matched/remote-only/local-only/conflict counts.",
      "   - **STOP and get user confirmation** before running `adopt` and `enable`. Monitor 1-2 reconcile cycles and resolve any conflicts without mtime overwriting; only switch to `bidirectional` if the user wants two-way writes.",
      "5. **Decommission Legacy CLI (Gated)**: Only after the user confirms built-in sync is stable, stop/disable/remove the legacy FastNodeSync-CLI systemd unit, container, or cron job, remind the user to revoke the legacy CLI token under WebGUI Token Management, and optionally clean up the now-ignored `.fns_state.json`.",
    ].join("\n")
  }

  const rootsText = params.allowedRoots.length > 0
    ? params.allowedRoots.join("、")
    : "尚未配置（若为 Docker 部署需先把宿主机目录挂载进容器，并在服务端 config.yaml 的 native-directory.allowed-roots 填入允许同步的目录后重启服务）"
  const onlineText = params.onlineLegacyClients.length > 0
    ? params.onlineLegacyClients
        .map((c) => `  - ${c.clientName || c.clientType} (${c.clientType} ${c.clientVersion || "-"}，${c.remoteAddr || "-"}，Token #${c.tokenId})`)
        .join("\n")
    : "  - 当前未检测到在线连接"
  const candidatesText = params.candidates.length > 0
    ? params.candidates
        .map((c) => `  - ${c.path}${c.alreadyAdopted ? " [已有接管标记 marker.json]" : ""}`)
        .join("\n")
    : "  - 当前白名单下未扫描到候选目录（可能尚未挂载或尚未配置 allowed-roots）"
  const mappingsText = params.existingMappings.length > 0
    ? params.existingMappings
        .map((m) => `  - #${m.id} ${m.name}: ${m.path}（库=${m.vaultName || "-"}，模式=${m.mode}，启用=${m.enabled ? "是" : "否"}）`)
        .join("\n")
    : "  - 暂无"

  return [
    "请帮我将旧版 Python FastNodeSync-CLI 目录同步平滑迁移为 Fast Note Sync 服务端内置「本地目录同步」，并在每个关键确认点停下来让我确认后再继续，最后安全拆除旧版服务。",
    "",
    "## 当前环境状态（由 WebGUI 导出，不含任何密钥）",
    `- 服务端地址：${baseUrl}`,
    `- 当前允许同步的目录范围（config.yaml 中 native-directory.allowed-roots）：${rootsText}`,
    `- 检测到的在线旧版 CLI 连接：`,
    onlineText,
    `- 发现含 .fns_state.json 的候选目录：`,
    candidatesText,
    `- 当前已有目录映射：`,
    mappingsText,
    "",
    "## 安全边界",
    "- 严禁打印、写入文档或泄露任何真实 token / 密码 / 私钥；仅在执行 CLI 时由我提供或在运行时使用环境变量 `FNS_TOKEN=\"<YOUR_ADMIN_API_TOKEN>\"`（必须是「令牌管理」创建的管理员手动 API 令牌，不能用 WebGUI 登录 JWT）。",
    "- 迁移切换期间禁止旧版 FastNodeSync-CLI 与服务端内置目录同步同时写入同一目录。",
    "- 执行「接管现有目录（adopt）/ 启用（enable）」以及最终「拆除旧 CLI / 吊销旧令牌」前，必须先汇报结果并等我明确确认。",
    "",
    "## 五阶段迁移与拆除流程",
    "1. **只读核查现状**：确认 Fast Note Sync 部署方式（Docker/Compose 或宿主机直跑），检查容器挂载配置（如 `docker-compose.yml`）与服务端 `config.yaml` 的 `native-directory` 配置；定位旧版 FastNodeSync-CLI 的运行方式（systemd 用户/系统服务、Docker 或定时任务）及 `config.yaml` 中的 `watch_path`、`exclude_patterns`、`sync_*`（不输出 `token`），向我汇报现状。",
    "2. **先停旧 CLI 并做好可回滚备份**：在修改任何目录或配置前，先停止旧版 FastNodeSync-CLI 进程，并对旧 CLI 目录与服务端 `config`、`storage`（含数据库）分别做完整备份。",
    "3. **配置容器挂载与服务端安全白名单**：如运行在 Docker 容器中，先把宿主机笔记目录挂载进容器；再在服务端 `config.yaml` 的 `native-directory.allowed-roots` 添加容器/宿主机允许同步的父目录路径，重启/重建服务端容器并验证健康状态与原有数据无异常。",
    "4. **创建只读映射 → 扫描预览 → 确认后再接管**：",
    "   - 新建目录映射，初始设为 `mode: \"readonly\"`（只读导出）、`enabled: false`（暂不启用），继承旧版 `exclude_patterns` 与内容开关；",
    "   - 使用 `fast-note-sync-service native-dir --server \"" + baseUrl + "\" --token \"<YOUR_ADMIN_API_TOKEN>\" --json scan --id <MAPPING_ID>`（或页面「扫描预览」）核对匹配数、仅服务端/仅本地/冲突数并向我汇报；",
    "   - **等我明确确认后**再执行 `adopt`（接管基线，不按修改时间盲目覆盖）与 `enable`；观察 1–2 个同步周期确认稳定、冲突已处理后，再按我的需要切换为 `bidirectional`（双向同步）。",
    "5. **稳定后拆除旧版 FastNodeSync-CLI（需确认）**：经我确认内置同步运行稳定后，停止并禁用/移除旧版 FastNodeSync-CLI 的 systemd 服务、Docker 容器或计划任务，提醒我在 WebGUI「令牌管理」吊销旧 CLI 专用令牌，并按需清理已自动忽略的 `.fns_state.json`。",
  ].join("\n")
}
