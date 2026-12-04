import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import { AlertCircle, Check, Copy, KeyRound, Loader2, Plug, RefreshCw, Save } from "lucide-react"
import { useMcpConfigHandle } from "@/components/api-handle/mcp-config-handle"
import { toast } from "@/components/common/Toast"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import env from "@/env"
import { copyText } from "@/lib/utils/clipboard"
import type { AdminMCPConfig } from "@/lib/types/mcp-config"

export function McpSettings() {
  const { t } = useTranslation()
  const { getConfig, updateConfig } = useMcpConfigHandle()
  const [config, setConfig] = useState<AdminMCPConfig | null>(null)
  const [enabledDraft, setEnabledDraft] = useState(true)
  const [ssePingDraft, setSsePingDraft] = useState("30")
  const [disableLocalhostDraft, setDisableLocalhostDraft] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [validationError, setValidationError] = useState("")
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const copyTimerRef = useRef<number | null>(null)

  useEffect(() => () => {
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
  }, [])

  const applyLoadedConfig = useCallback((data: AdminMCPConfig) => {
    setConfig(data)
    setEnabledDraft(data.enabled)
    setSsePingDraft(String(data.ssePingInterval ?? 30))
    setDisableLocalhostDraft(data.disableLocalhostProtection)
    setValidationError("")
  }, [])

  const loadConfig = useCallback(async (initial = false) => {
    if (initial) setLoading(true)
    try {
      const data = await getConfig()
      applyLoadedConfig(data)
      setError("")
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : t("ui.mcp.loadError"))
    } finally {
      if (initial) setLoading(false)
    }
  }, [applyLoadedConfig, getConfig, t])

  useEffect(() => { void loadConfig(true) }, [loadConfig])

  const handleCopy = async (key: string, value: string) => {
    const ok = await copyText(value)
    if (!ok) {
      toast.error(t("ui.mcp.copyFailed"))
      return
    }
    setCopiedKey(key)
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 1500)
    toast.success(t("ui.common.copied"))
  }

  const handleSave = async (event: FormEvent) => {
    event.preventDefault()
    const parsedPing = Number(ssePingDraft.trim())
    if (!Number.isInteger(parsedPing) || parsedPing < 5 || parsedPing > 3600) {
      setValidationError(t("ui.mcp.validation.ssePingRange"))
      return
    }
    setValidationError("")
    setSaving(true)
    try {
      const updated = await updateConfig({
        enabled: enabledDraft,
        ssePingInterval: parsedPing,
        disableLocalhostProtection: disableLocalhostDraft,
      })
      applyLoadedConfig(updated)
      toast.success(updated.reloadRequired ? t("ui.mcp.savedReloadRequired") : t("ui.mcp.savedImmediate"))
    } catch (reason: unknown) {
      toast.error(reason instanceof Error ? reason.message : t("ui.mcp.saveError"))
    } finally {
      setSaving(false)
    }
  }

  if (loading && !config) {
    return (
      <div className="flex justify-center py-10 text-muted-foreground">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        {t("ui.common.loading")}
      </div>
    )
  }

  const originFallback = typeof window !== "undefined" ? window.location.origin : ""
  const baseUrl = (config?.extApiUrl || env.API_URL || originFallback).replace(/\/+$/, "")
  const streamableEndpoint = `${baseUrl}/api/mcp`
  const sseEndpoint = `${baseUrl}/api/mcp/sse`

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Plug className="h-5 w-5" />
              {t("ui.mcp.title")}
            </h2>
            {config && (
              <Badge variant={config.enabled ? "outline" : "secondary"}>
                {config.enabled ? t("ui.mcp.status.enabled") : t("ui.mcp.status.disabled")}
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{t("ui.mcp.description")}</p>
          <p className="text-xs text-muted-foreground">{t("ui.extensions.boundary.mcpDesc")}</p>
        </div>
        <Button variant="ghost" size="icon" onClick={() => void loadConfig()} disabled={loading} aria-label={t("ui.common.refresh")}>
          <RefreshCw className="h-4 w-4" />
        </Button>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="whitespace-pre-wrap">{error}</span>
          <Button variant="link" className="ml-auto h-auto p-0" onClick={() => void loadConfig(true)}>
            {t("ui.common.retry")}
          </Button>
        </div>
      )}

      {config && (
        <>
          <form noValidate onSubmit={handleSave} className="rounded-xl border bg-background/60 p-4 space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="mcp-global-enabled"
                  checked={enabledDraft}
                  onCheckedChange={(checked) => setEnabledDraft(Boolean(checked))}
                />
                <Label htmlFor="mcp-global-enabled" className="font-medium">
                  {t("ui.mcp.enabled")}
                </Label>
              </div>
              <p className="text-xs text-muted-foreground">{t("ui.mcp.enabledHelp")}</p>
            </div>

            <div className="space-y-2 border-t border-border/50 pt-3">
              <div className="text-xs font-medium text-foreground">{t("ui.mcp.endpointsTitle")}</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  { key: "streamable", label: t("ui.mcp.streamableEndpoint"), url: streamableEndpoint },
                  { key: "sse", label: t("ui.mcp.sseEndpoint"), url: sseEndpoint },
                ].map((item) => (
                  <div key={item.key} className="flex items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2">
                    <div className="min-w-0">
                      <div className="text-[11px] text-muted-foreground">{item.label}</div>
                      <div className="truncate font-mono text-xs text-foreground" title={item.url}>
                        {item.url}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 shrink-0"
                      onClick={() => void handleCopy(item.key, item.url)}
                      aria-label={`${t("ui.common.copy")} ${item.label}`}
                    >
                      {copiedKey === item.key ? <Check className="h-3.5 w-3.5 text-primary" /> : <Copy className="h-3.5 w-3.5" />}
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-4 border-t border-border/50 pt-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="mcp-sse-ping">{t("ui.mcp.ssePingInterval")}</Label>
                <Input
                  id="mcp-sse-ping"
                  type="number"
                  min={5}
                  max={3600}
                  value={ssePingDraft}
                  onChange={(e) => {
                    setSsePingDraft(e.target.value)
                    setValidationError("")
                  }}
                />
                <p className="text-xs text-muted-foreground">{t("ui.mcp.ssePingIntervalHelp")}</p>
              </div>
              <div className="space-y-1.5 sm:pt-6">
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="mcp-disable-localhost"
                    checked={disableLocalhostDraft}
                    onCheckedChange={(checked) => setDisableLocalhostDraft(Boolean(checked))}
                  />
                  <Label htmlFor="mcp-disable-localhost" className="font-medium">
                    {t("ui.mcp.disableLocalhostProtection")}
                  </Label>
                </div>
                <p className="text-xs text-muted-foreground">{t("ui.mcp.disableLocalhostProtectionHelp")}</p>
              </div>
            </div>

            {validationError && (
              <p role="alert" className="text-xs text-destructive">
                {validationError}
              </p>
            )}

            <div className="flex items-center gap-3">
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                {t("ui.settings.saveSettings")}
              </Button>
            </div>
          </form>

          <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground flex items-start gap-2">
            <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div>
              <span className="font-medium text-foreground">{t("ui.mcp.tokenGuideTitle")}: </span>
              <span>{t("ui.mcp.tokenGuideDesc")}</span>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
