import { renderHook } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useNativeDirectoryHandle } from "./native-directory-handle"

const response = (data: unknown, code = 1) => Promise.resolve({ ok: true, json: () => Promise.resolve({ code, data }) })

describe("useNativeDirectoryHandle", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.setItem("token", "test-token")
    vi.stubGlobal("fetch", vi.fn(() => response({})))
  })

  it("uses the drafted management API without a hard-coded user id", async () => {
    const { result } = renderHook(() => useNativeDirectoryHandle())
    await result.current.getVaults(42)
    await result.current.runAction(7, "scan")
    await result.current.resolveConflict(7, 11, "keep_both")
    await result.current.getMigrationCheck()
    const calls = vi.mocked(fetch).mock.calls
    expect(new URL(calls[0][0] as string).pathname).toBe("/api/admin/native-directories/vaults")
    expect(new URL(calls[0][0] as string).searchParams.get("uid")).toBe("42")
    expect(calls[1][0]).toContain("/api/admin/native-directories/7/actions")
    expect(JSON.parse(calls[1][1]?.body as string)).toEqual({ action: "scan" })
    expect(calls[2][0]).toContain("/api/admin/native-directories/7/conflicts/11/actions")
    expect(JSON.parse(calls[2][1]?.body as string)).toEqual({ action: "keep_both" })
    expect(new URL(calls[3][0] as string).pathname).toBe("/api/admin/native-directories/migration-check")
    expect(calls[0][1]?.headers).toMatchObject({ Authorization: "Bearer test-token" })
  })

  it("submits the selected allowed root separately from the relative path", async () => {
    const { result } = renderHook(() => useNativeDirectoryHandle())
    const data = { name: "博客", uid: 42, vaultId: 9, root: "/admin/configured/root", relativePath: "notes/blog", mode: "readonly" as const, includeNotes: true, includeAttachments: true, includeFolders: true, includeSettings: false, excludePatterns: [], enabled: false }
    await result.current.saveMapping(data)
    expect(vi.mocked(fetch).mock.calls[0][0]).toContain("/api/admin/native-directories")
    expect(JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string)).toEqual(data)
  })

  it("accepts the project's successful code 200 responses", async () => {
    vi.mocked(fetch).mockImplementation(() => response({ enabled: true }, 200))
    const { result } = renderHook(() => useNativeDirectoryHandle())
    await expect(result.current.saveSettings(true)).resolves.toEqual({ enabled: true, allowedRoots: [], mappings: [] })
  })

  it("normalizes null array payloads to empty arrays", async () => {
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => response(null))
      .mockImplementationOnce(() => response(null))
      .mockImplementationOnce(() => response({ list: null }))
      .mockImplementationOnce(() => response({ enabled: false, allowedRoots: null, mappings: null }))
      .mockImplementationOnce(() => response({ onlineLegacyClients: null, candidates: null, scanTruncated: false }))
    vi.stubGlobal("fetch", fetchMock)
    const { result } = renderHook(() => useNativeDirectoryHandle())
    await expect(result.current.getVaults(1)).resolves.toEqual([])
    await expect(result.current.getConflicts(1)).resolves.toEqual([])
    await expect(result.current.getUsers()).resolves.toEqual([])
    await expect(result.current.getOverview()).resolves.toEqual({ enabled: false, allowedRoots: [], mappings: [] })
    await expect(result.current.getMigrationCheck()).resolves.toEqual({ onlineLegacyClients: [], candidates: [], scanTruncated: false })
  })
})
