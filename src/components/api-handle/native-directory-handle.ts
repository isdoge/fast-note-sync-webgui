import { useCallback, useMemo } from "react"
import { addCacheBuster } from "@/lib/utils/cache-buster"
import { buildApiHeaders } from "@/lib/utils/api-headers"
import env from "@/env"
import type {
  NativeDirectoryAction,
  NativeDirectoryActionResult,
  NativeDirectoryConflict,
  NativeDirectoryConflictAction,
  NativeDirectoryMapping,
  NativeDirectoryMappingRequest,
  NativeDirectoryMigrationCheck,
  NativeDirectoryOverview,
} from "@/lib/types/native-directory"
import type { UserInfo } from "@/lib/types/user"
import type { VaultType } from "@/lib/types/vault"

interface ApiResponse<T> {
  code: number
  message?: string
  details?: string | string[]
  status?: boolean
  data: T
}

const BASE_PATH = "/api/admin/native-directories"

function toArray<T>(value: T[] | null | undefined): T[] {
  return Array.isArray(value) ? value : []
}

function normalizeOverview(data: NativeDirectoryOverview | null | undefined): NativeDirectoryOverview {
  return {
    enabled: Boolean(data?.enabled),
    allowedRoots: toArray(data?.allowedRoots),
    mappings: toArray(data?.mappings),
  }
}

function isSuccess<T>(response: ApiResponse<T>) {
  return response.code > 0 && response.code <= 200 && response.status !== false
}

function responseError<T>(response: ApiResponse<T>) {
  const details = Array.isArray(response.details) ? response.details.join(", ") : response.details
  return new Error([response.message, details].filter(Boolean).join(": "))
}

export function useNativeDirectoryHandle() {
  const token = localStorage.getItem("token")

  const request = useCallback(async <T,>(path: string, method = "GET", body?: unknown): Promise<T> => {
    const response = await fetch(addCacheBuster(env.API_URL + path), {
      method,
      headers: buildApiHeaders({ token, includeContentType: body !== undefined }),
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
    const result = await response.json() as ApiResponse<T>
    if (!response.ok || !isSuccess(result)) throw responseError(result)
    return result.data
  }, [token])

  const getOverview = useCallback(async () => normalizeOverview(await request<NativeDirectoryOverview>(BASE_PATH)), [request])
  const getMigrationCheck = useCallback(async (): Promise<NativeDirectoryMigrationCheck> => {
    const data = await request<NativeDirectoryMigrationCheck>(`${BASE_PATH}/migration-check`)
    return {
      onlineLegacyClients: toArray(data?.onlineLegacyClients),
      candidates: toArray(data?.candidates),
      scanTruncated: Boolean(data?.scanTruncated),
    }
  }, [request])
  const saveSettings = useCallback(async (enabled: boolean) => normalizeOverview(await request<NativeDirectoryOverview>(`${BASE_PATH}/settings`, "POST", { enabled })), [request])
  const saveMapping = useCallback((mapping: NativeDirectoryMappingRequest, id?: number) => request<NativeDirectoryMapping>(id ? `${BASE_PATH}/${id}` : BASE_PATH, id ? "PUT" : "POST", mapping), [request])
  const deleteMapping = useCallback((id: number) => request<null>(`${BASE_PATH}/${id}`, "DELETE"), [request])
  const runAction = useCallback((id: number, action: NativeDirectoryAction) => request<NativeDirectoryActionResult>(`${BASE_PATH}/${id}/actions`, "POST", { action }), [request])
  const getConflicts = useCallback(async (id: number) => toArray(await request<NativeDirectoryConflict[] | null>(`${BASE_PATH}/${id}/conflicts`)), [request])
  const resolveConflict = useCallback((id: number, conflictId: number, action: NativeDirectoryConflictAction) => request<NativeDirectoryConflict>(`${BASE_PATH}/${id}/conflicts/${conflictId}/actions`, "POST", { action }), [request])
  const getUsers = useCallback(async () => {
    const result = await request<{ list?: UserInfo[] | null } | UserInfo[] | null>("/api/admin/users/list?page=1&pageSize=100")
    return Array.isArray(result) ? result : toArray(result?.list)
  }, [request])
  const getVaults = useCallback(async (uid: number) => toArray(await request<VaultType[] | null>(`${BASE_PATH}/vaults?uid=${encodeURIComponent(uid)}`)), [request])

  return useMemo(() => ({
    getOverview,
    getMigrationCheck,
    saveSettings,
    saveMapping,
    deleteMapping,
    runAction,
    getConflicts,
    resolveConflict,
    getUsers,
    getVaults,
  }), [getOverview, getMigrationCheck, saveSettings, saveMapping, deleteMapping, runAction, getConflicts, resolveConflict, getUsers, getVaults])
}
