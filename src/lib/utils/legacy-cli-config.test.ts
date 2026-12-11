import { describe, expect, it } from "vitest"
import { matchAllowedRoot, parseLegacyCliConfig, suggestMappingName } from "./legacy-cli-config"

describe("parseLegacyCliConfig", () => {
  it("extracts vault, booleans, watch_path, and block exclude_patterns while discarding secrets", () => {
    const sample = `
server:
  api: "https://notes.example.com"
  token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.secret" # sensitive token
  vault: "doge"

sync:
  watch_path: "/opt/FastNodeSync-CLI/vault"
  sync_notes: true
  sync_files: true
  sync_config: false
  exclude_patterns:
    - ".git/**"
    - ".trash/**"
    - "*.tmp"
    - ".qoder/**"
`
    const parsed = parseLegacyCliConfig(sample)
    expect(parsed.hasAnyField).toBe(true)
    expect(parsed.ignoredSecrets).toBe(true)
    expect(parsed.vaultName).toBe("doge")
    expect(parsed.watchPath).toBe("/opt/FastNodeSync-CLI/vault")
    expect(parsed.includeNotes).toBe(true)
    expect(parsed.includeAttachments).toBe(true)
    expect(parsed.includeSettings).toBe(false)
    expect(parsed.excludePatterns).toEqual([".git/**", ".trash/**", "*.tmp", ".qoder/**"])
    expect(JSON.stringify(parsed)).not.toContain("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9")
  })

  it("supports inline array exclude_patterns and empty input", () => {
    const parsed = parseLegacyCliConfig(`
server:
  vault: work
sync:
  exclude_patterns: [".git/**", "*.bak"]
`)
    expect(parsed.hasAnyField).toBe(true)
    expect(parsed.ignoredSecrets).toBe(false)
    expect(parsed.vaultName).toBe("work")
    expect(parsed.excludePatterns).toEqual([".git/**", "*.bak"])

    expect(parseLegacyCliConfig("# empty").hasAnyField).toBe(false)
  })

  it("matches watch_path against longest allowed root and suggests mapping name", () => {
    expect(matchAllowedRoot("/vol1/1000/notes/doge/", ["/vol1/1000", "/vol1/1000/notes"])).toEqual({
      root: "/vol1/1000/notes",
      relativePath: "doge",
    })
    expect(matchAllowedRoot("/vol1/1000/notes", ["/vol1/1000/notes"])).toEqual({
      root: "/vol1/1000/notes",
      relativePath: "",
    })
    expect(matchAllowedRoot("/other/host/notes/doge", ["/vol1/1000/notes"])).toBeNull()
    expect(suggestMappingName("doge", "vaults/work", "/x/y")).toBe("doge")
    expect(suggestMappingName(undefined, "vaults/work", "/x/y")).toBe("work")
    expect(suggestMappingName(undefined, "", "/x/archive")).toBe("archive")
  })

  it("parses PyYAML flush-aligned exclude_patterns, empty token, and relative watch_path", () => {
    const sample = `server:
  api: http://127.0.0.1:9000
  token: 
  vault: doge
sync:
  watch_path: ./vault
  sync_notes: true
  sync_files: true
  sync_config: true
  exclude_patterns:
  - .git/**
  - .trash/**
  - '*.tmp'
  - .qoder/**
  file_chunk_size: 524288
client:
  reconnect_max_retries: 15
  reconnect_base_delay: 3
  heartbeat_interval: 30
logging:
  level: INFO
  file: ''
`
    const parsed = parseLegacyCliConfig(sample)
    expect(parsed.hasAnyField).toBe(true)
    expect(parsed.ignoredSecrets).toBe(false)
    expect(parsed.vaultName).toBe("doge")
    expect(parsed.watchPath).toBe("./vault")
    expect(parsed.includeNotes).toBe(true)
    expect(parsed.includeAttachments).toBe(true)
    expect(parsed.includeSettings).toBe(true)
    expect(parsed.excludePatterns).toEqual([".git/**", ".trash/**", "*.tmp", ".qoder/**"])
  })
})
