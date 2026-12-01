export type NativeDirectoryMode = "readonly" | "bidirectional"

export type NativeDirectoryStatus = "disabled" | "idle" | "running" | "paused" | "error" | "scanning"

export type NativeDirectoryAction = "enable" | "disable" | "scan" | "adopt" | "rescan" | "pause" | "resume"

export type NativeDirectoryConflictAction = "keep_server" | "keep_local" | "keep_both" | "skip"

export interface NativeDirectoryScanPreview {
  matchedCount: number
  remoteOnlyCount: number
  localOnlyCount: number
  conflictCount: number
  truncated?: boolean
  entries: {
    path: string
    kind: string
    action: string
    reason: string
  }[]
}

export interface NativeDirectoryMapping {
  id: number
  name: string
  uid: number
  vaultId: number
  vaultName?: string
  path: string
  root: string
  relativePath: string
  initialized: boolean
  mode: NativeDirectoryMode
  includeNotes: boolean
  includeAttachments: boolean
  includeFolders: boolean
  includeSettings: boolean
  excludePatterns: string[]
  enabled: boolean
  status: NativeDirectoryStatus
  lastScanAt?: number
  lastSyncAt?: number
  pendingCount: number
  failedCount: number
  conflictCount: number
  lastError: string
}

export interface NativeDirectoryActionResult {
  action: NativeDirectoryAction
  mapping: NativeDirectoryMapping
  preview?: NativeDirectoryScanPreview
}

export interface NativeDirectoryOverview {
  enabled: boolean
  allowedRoots: string[]
  mappings: NativeDirectoryMapping[]
}

export interface NativeDirectoryMappingRequest {
  name: string
  uid: number
  vaultId: number
  root: string
  relativePath: string
  mode: NativeDirectoryMode
  includeNotes: boolean
  includeAttachments: boolean
  includeFolders: boolean
  includeSettings: boolean
  excludePatterns: string[]
  enabled: boolean
}

export interface NativeDirectoryConflict {
  id: number
  mappingId: number
  path: string
  kind: string
  reason: string
  localHash: string
  serverHash: string
  state: "pending" | "resolved" | "skipped"
  createdAt: string
}
