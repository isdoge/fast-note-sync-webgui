import { useCallback, useMemo } from "react"
import { addCacheBuster } from "@/lib/utils/cache-buster"
import { buildApiHeaders } from "@/lib/utils/api-headers"
import env from "@/env"
import type { AdminMCPConfig, AdminMCPConfigUpdateRequest } from "@/lib/types/mcp-config"

interface ApiResponse<T> {
  code: number
  message?: string
  details?: string | string[]
  status?: boolean
  data: T
}

const BASE_PATH = "/api/admin/config/mcp"

function isSuccess<T>(response: ApiResponse<T>) {
  return response.code > 0 && response.code <= 200 && response.status !== false
}

function responseError<T>(response: ApiResponse<T>) {
  const details = Array.isArray(response.details) ? response.details.join(", ") : response.details
  return new Error([response.message, details].filter(Boolean).join(": "))
}

export function useMcpConfigHandle() {
  const token = localStorage.getItem("token")

  const request = useCallback(async <T,>(method = "GET", body?: unknown): Promise<T> => {
    const response = await fetch(addCacheBuster(env.API_URL + BASE_PATH), {
      method,
      headers: buildApiHeaders({ token, includeContentType: body !== undefined }),
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
    const result = await response.json() as ApiResponse<T>
    if (!response.ok || !isSuccess(result)) throw responseError(result)
    return result.data
  }, [token])

  const getConfig = useCallback(() => request<AdminMCPConfig>("GET"), [request])
  const updateConfig = useCallback((payload: AdminMCPConfigUpdateRequest) => request<AdminMCPConfig>("POST", payload), [request])

  return useMemo(() => ({
    getConfig,
    updateConfig,
  }), [getConfig, updateConfig])
}
