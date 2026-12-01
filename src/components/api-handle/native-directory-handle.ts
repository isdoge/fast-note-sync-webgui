import { useCallback, useMemo } from "react"
import { addCacheBuster } from "@/lib/utils/cache-buster"
import { buildApiHeaders } from "@/lib/utils/api-headers"
import env from "@/env"
import type {
  NativeDirectoryAction,
  NativeDirectoryConflict,
  NativeDirectoryConflictAction,
  NativeDirectoryMapping,
  NativeDirectoryMappingRequest,
  NativeDirectoryOverview,
  NativeDirectoryScanPreview,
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

function isSuccess<T>(response: ApiResponse<T>) {
  return response.code > 0 && response.code < 200 && response.status !== false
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

  const getOverview = useCallback(() => request<NativeDirectoryOverview>(BASE_PATH), [request])
  const saveSettings = useCallback((enabled: boolean) => request<NativeDirectoryOverview>(`${BASE_PATH}/settings`, "POST", { enabled }), [request])
  const saveMapping = useCallback((mapping: NativeDirectoryMappingRequest, id?: number) => request<NativeDirectoryMapping>(id ? `${BASE_PATH}/${id}` : BASE_PATH, id ? "PUT" : "POST", mapping), [request])
  const deleteMapping = useCallback((id: number) => request<null>(`${BASE_PATH}/${id}`, "DELETE"), [request])
  const runAction = useCallback((id: number, action: NativeDirectoryAction) => request<NativeDirectoryMapping | NativeDirectoryScanPreview>(`${BASE_PATH}/${id}/actions`, "POST", { action }), [request])
  const getConflicts = useCallback((id: number) => request<NativeDirectoryConflict[]>(`${BASE_PATH}/${id}/conflicts`), [request])
  const resolveConflict = useCallback((id: number, conflictId: number, action: NativeDirectoryConflictAction) => request<NativeDirectoryConflict>(`${BASE_PATH}/${id}/conflicts/${conflictId}/actions`, "POST", { action }), [request])
  const getUsers = useCallback(async () => {
    const result = await request<{ list?: UserInfo[] } | UserInfo[]>("/api/admin/users/list?page=1&pageSize=100")
    return Array.isArray(result) ? result : result.list || []
  }, [request])
  // The server must honor uid for this administrator-only use, not just the token user.
  const getVaults = useCallback((uid: number) => request<VaultType[]>(`/api/vault?uid=${encodeURIComponent(uid)}&limit=100`), [request])

  return useMemo(() => ({
    getOverview,
    saveSettings,
    saveMapping,
    deleteMapping,
    runAction,
    getConflicts,
    resolveConflict,
    getUsers,
    getVaults,
  }), [getOverview, saveSettings, saveMapping, deleteMapping, runAction, getConflicts, resolveConflict, getUsers, getVaults])
}
