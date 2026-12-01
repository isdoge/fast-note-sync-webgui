export interface LegacyCliConfigDraft {
  vaultName?: string
  watchPath?: string
  includeNotes?: boolean
  includeAttachments?: boolean
  includeSettings?: boolean
  excludePatterns: string[]
  ignoredSecrets: boolean
  hasAnyField: boolean
}

function stripComment(line: string): string {
  let inSingle = false
  let inDouble = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle
    } else if (ch === '"' && !inSingle && line[i - 1] !== "\\") {
      inDouble = !inDouble
    } else if (ch === "#" && !inSingle && !inDouble && (i === 0 || /\s/.test(line[i - 1]))) {
      return line.slice(0, i)
    }
  }
  return line
}

function unquote(value: string): string {
  const trimmed = value.trim()
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

function parseBool(value: string): boolean | undefined {
  const v = unquote(value).toLowerCase()
  if (v === "true" || v === "yes" || v === "on") return true
  if (v === "false" || v === "no" || v === "off") return false
  return undefined
}

function parseInlineArray(value: string): string[] | undefined {
  const trimmed = value.trim()
  if (!trimmed.startsWith("[") || !trimmed.endsWith("]")) return undefined
  const inner = trimmed.slice(1, -1).trim()
  if (!inner) return []
  return inner.split(",").map((part) => unquote(part)).map((s) => s.trim()).filter(Boolean)
}

export function parseLegacyCliConfig(raw: string): LegacyCliConfigDraft {
  const draft: LegacyCliConfigDraft = {
    excludePatterns: [],
    ignoredSecrets: false,
    hasAnyField: false,
  }

  let section = ""
  let inExcludeList = false
  const excludeIndentRef = { value: -1 }

  for (const rawLine of raw.split(/\r?\n/)) {
    const cleaned = stripComment(rawLine)
    if (!cleaned.trim()) continue

    const indent = cleaned.length - cleaned.trimStart().length
    const trimmed = cleaned.trim()

    if (indent === 0 && trimmed.endsWith(":") && !trimmed.startsWith("-")) {
      section = trimmed.slice(0, -1).trim().toLowerCase()
      inExcludeList = false
      continue
    }

    if (inExcludeList) {
      if (trimmed.startsWith("-") && indent >= excludeIndentRef.value) {
        const item = unquote(trimmed.slice(1))
        if (item) {
          draft.excludePatterns.push(item)
          draft.hasAnyField = true
        }
        continue
      }
      if (indent <= excludeIndentRef.value && !trimmed.startsWith("-")) {
        inExcludeList = false
      }
    }

    const colonIdx = trimmed.indexOf(":")
    if (colonIdx <= 0) continue

    const key = trimmed.slice(0, colonIdx).trim().toLowerCase()
    const rawVal = trimmed.slice(colonIdx + 1).trim()

    if (key === "token" || key === "password" || key === "secret" || key === "api_key") {
      if (unquote(rawVal)) {
        draft.ignoredSecrets = true
      }
      continue
    }

    if (section === "server") {
      if (key === "vault") {
        const val = unquote(rawVal)
        if (val) {
          draft.vaultName = val
          draft.hasAnyField = true
        }
      }
      continue
    }

    if (section === "sync") {
      if (key === "watch_path") {
        const val = unquote(rawVal)
        if (val) {
          draft.watchPath = val
          draft.hasAnyField = true
        }
      } else if (key === "sync_notes") {
        const b = parseBool(rawVal)
        if (b !== undefined) {
          draft.includeNotes = b
          draft.hasAnyField = true
        }
      } else if (key === "sync_files") {
        const b = parseBool(rawVal)
        if (b !== undefined) {
          draft.includeAttachments = b
          draft.hasAnyField = true
        }
      } else if (key === "sync_config") {
        const b = parseBool(rawVal)
        if (b !== undefined) {
          draft.includeSettings = b
          draft.hasAnyField = true
        }
      } else if (key === "exclude_patterns") {
        if (!rawVal) {
          inExcludeList = true
          excludeIndentRef.value = indent
          draft.hasAnyField = true
        } else {
          const inline = parseInlineArray(rawVal)
          if (inline) {
            draft.excludePatterns.push(...inline)
            draft.hasAnyField = true
          }
        }
      }
    }
  }

  return draft
}

function normalizeFsPath(p: string): string {
  const replaced = p.trim().replace(/\\/g, "/").replace(/\/+$/, "")
  if (replaced === "" && p.trim().replace(/\\/g, "/").startsWith("/")) return "/"
  return replaced
}

export function matchAllowedRoot(
  watchPath: string,
  allowedRoots: string[],
): { root: string; relativePath: string } | null {
  const normWatch = normalizeFsPath(watchPath)
  if (!normWatch || allowedRoots.length === 0) return null
  const sorted = [...allowedRoots].sort((a, b) => normalizeFsPath(b).length - normalizeFsPath(a).length)
  for (const rawRoot of sorted) {
    const normRoot = normalizeFsPath(rawRoot)
    if (!normRoot) continue
    if (normWatch === normRoot) {
      return { root: rawRoot, relativePath: "" }
    }
    const prefix = normRoot === "/" ? "/" : `${normRoot}/`
    if (normWatch.startsWith(prefix)) {
      return { root: rawRoot, relativePath: normWatch.slice(prefix.length) }
    }
  }
  return null
}

export function suggestMappingName(vaultName?: string, relativePath?: string, watchPath?: string): string {
  if (vaultName?.trim()) return vaultName.trim()
  const rel = normalizeFsPath(relativePath || "")
  if (rel) {
    const parts = rel.split("/").filter(Boolean)
    if (parts.length > 0) return parts[parts.length - 1]
  }
  const wp = normalizeFsPath(watchPath || "")
  if (wp && wp !== "/") {
    const parts = wp.split("/").filter(Boolean)
    if (parts.length > 0) return parts[parts.length - 1]
  }
  return ""
}

