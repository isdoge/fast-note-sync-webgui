import { describe, expect, it } from "vitest"
import { buildMigrationAgentPrompt } from "./migration-agent-prompt"

describe("buildMigrationAgentPrompt", () => {
  it("builds Chinese migration and decommission prompt with live non-secret context", () => {
    const prompt = buildMigrationAgentPrompt({
      serverBaseUrl: "https://fns.example.test",
      allowedRoots: ["/fast-note-sync/native"],
      onlineLegacyClients: [
        { uid: "1", clientName: "nas-cli", clientType: "fns-cli", clientVersion: "1.4.2", remoteAddr: "127.0.0.1:43410", tokenId: 12, startTime: "2026-12-02T01:00:00Z" },
      ],
      candidates: [
        { root: "/fast-note-sync/native", relativePath: "doge", path: "/fast-note-sync/native/doge", hasStateFile: true, alreadyAdopted: false },
      ],
      existingMappings: [
        { id: 3, name: "doge", path: "/fast-note-sync/native/doge", vaultName: "doge", mode: "readonly", enabled: false },
      ],
      language: "zh-CN",
    })

    expect(prompt).toContain("https://fns.example.test")
    expect(prompt).toContain("/fast-note-sync/native")
    expect(prompt).toContain("nas-cli (fns-cli 1.4.2")
    expect(prompt).toContain("/fast-note-sync/native/doge")
    expect(prompt).toContain("#3 doge")
    expect(prompt).toContain("<YOUR_ADMIN_API_TOKEN>")
    expect(prompt).toContain("五阶段迁移与拆除流程")
    expect(prompt).toContain("等我明确确认后")
  })

  it("handles unset allowedRoots and switches cleanly to English for non-zh locales", () => {
    const prompt = buildMigrationAgentPrompt({
      serverBaseUrl: "http://127.0.0.1:9000",
      allowedRoots: [],
      onlineLegacyClients: [],
      candidates: [],
      existingMappings: [],
      language: "en",
    })

    expect(prompt).toContain("NOT CONFIGURED YET")
    expect(prompt).toContain("5-Stage Migration & Decommission Workflow")
    expect(prompt).toContain("STOP and get user confirmation")
    expect(prompt).toContain("<YOUR_ADMIN_API_TOKEN>")
  })
})
