import { useCallback, useEffect, useState, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import { AlertCircle, Check, ChevronDown, ChevronRight, FolderSync, Info, Loader2, Pause, Pencil, Play, Plus, RefreshCw, ScanSearch, ShieldAlert, Trash2, X } from "lucide-react"
import { useNativeDirectoryHandle } from "@/components/api-handle/native-directory-handle"
import { toast } from "@/components/common/Toast"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import type { NativeDirectoryAction, NativeDirectoryConflict, NativeDirectoryConflictAction, NativeDirectoryMapping, NativeDirectoryMappingRequest, NativeDirectoryOverview, NativeDirectoryScanPreview, NativeDirectoryStatus } from "@/lib/types/native-directory"
import type { UserInfo } from "@/lib/types/user"
import type { VaultType } from "@/lib/types/vault"

const ACTIVE_STATUSES: NativeDirectoryStatus[] = ["running", "scanning"]

function MappingForm({ mapping, allowedRoots, onSaved, onCancel }: { mapping?: NativeDirectoryMapping; allowedRoots: string[]; onSaved: () => void; onCancel: () => void }) {
  const { t } = useTranslation()
  const { saveMapping, getUsers, getVaults } = useNativeDirectoryHandle()
  const [users, setUsers] = useState<UserInfo[]>([])
  const [vaults, setVaults] = useState<VaultType[]>([])
  const [loadingUsers, setLoadingUsers] = useState(true)
  const [loadingVaults, setLoadingVaults] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [form, setForm] = useState({
    name: mapping?.name || "",
    uid: mapping?.uid ? String(mapping.uid) : "",
    vaultId: mapping?.vaultId ? String(mapping.vaultId) : "",
    root: mapping?.root || (allowedRoots.length === 1 ? allowedRoots[0] : ""),
    relativePath: mapping?.relativePath || "",
    mode: mapping?.mode || "readonly",
    includeNotes: mapping?.includeNotes ?? true,
    includeAttachments: mapping?.includeAttachments ?? true,
    includeFolders: mapping?.includeFolders ?? true,
    includeSettings: mapping?.includeSettings ?? false,
    excludePatterns: (mapping?.excludePatterns || []).join("\n"),
    enabled: mapping?.enabled ?? false,
  })

  useEffect(() => {
    let active = true
    getUsers().then((data) => {
      if (active) setUsers(data)
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : t("ui.nativeDirectory.form.loadUsersError"))
    }).finally(() => {
      if (active) setLoadingUsers(false)
    })
    return () => { active = false }
  }, [getUsers, t])

  useEffect(() => {
    if (!form.uid) {
      setVaults([])
      return
    }
    let active = true
    setLoadingVaults(true)
    getVaults(Number(form.uid)).then((data) => {
      if (active) setVaults(data)
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : t("ui.nativeDirectory.form.loadVaultsError"))
    }).finally(() => {
      if (active) setLoadingVaults(false)
    })
    return () => { active = false }
  }, [form.uid, getVaults, t])

  const isLocked = Boolean(mapping?.initialized)

  const update = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((current) => ({ ...current, [key]: value }))
    setError("")
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const path = form.relativePath.trim().replace(/\\/g, "/")
    if (!form.name.trim() || !form.uid || !form.vaultId || !form.root) {
      setError(t("ui.nativeDirectory.form.required"))
      return
    }
    if (path && (path.startsWith("/") || /^[A-Za-z]:/.test(path) || path.split("/").some((part: string) => part === ".." || part.includes("\0")))) {
      setError(t("ui.nativeDirectory.form.pathInvalid"))
      return
    }
    const data: NativeDirectoryMappingRequest = {
      name: form.name.trim(), uid: Number(form.uid), vaultId: Number(form.vaultId), root: form.root, relativePath: path,
      mode: form.mode, includeNotes: form.includeNotes, includeAttachments: form.includeAttachments, includeFolders: form.includeFolders,
      includeSettings: form.includeSettings, excludePatterns: form.excludePatterns.split("\n").map((item) => item.trim()).filter(Boolean), enabled: form.enabled,
    }
    setSaving(true)
    setError("")
    try {
      await saveMapping(data, mapping?.id)
      toast.success(t("ui.nativeDirectory.form.saved"))
      onSaved()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("ui.nativeDirectory.form.saveFailed"))
    } finally {
      setSaving(false)
    }
  }

  const contentTypes = [
    ["includeNotes", t("ui.nativeDirectory.content.notes")],
    ["includeAttachments", t("ui.nativeDirectory.content.attachments")],
    ["includeFolders", t("ui.nativeDirectory.content.folders")],
    ["includeSettings", t("ui.nativeDirectory.content.settings")],
  ] as const

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-primary/20 bg-primary/5 p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{t(mapping ? "ui.nativeDirectory.form.editTitle" : "ui.nativeDirectory.form.addTitle")}</h3>
        <Button type="button" variant="ghost" size="icon" onClick={onCancel} aria-label={t("ui.common.cancel")}><X className="h-4 w-4" /></Button>
      </div>
      {isLocked && <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-300">{t("ui.nativeDirectory.form.initializedLockHelp")}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="native-name">{t("ui.nativeDirectory.form.name")}</Label>
          <Input id="native-name" value={form.name} onChange={(event) => update("name", event.target.value)} />
        </div>
        <div className="space-y-2">
          <Label>{t("ui.nativeDirectory.form.user")}</Label>
          <Select value={form.uid} onValueChange={(value) => setForm((current) => ({ ...current, uid: value, vaultId: "" }))} disabled={loadingUsers || isLocked}>
            <SelectTrigger><SelectValue placeholder={t(loadingUsers ? "ui.common.loading" : "ui.nativeDirectory.form.selectUser")} /></SelectTrigger>
            <SelectContent>{users.map((user) => <SelectItem key={user.uid} value={String(user.uid)}>{user.username} (#{user.uid})</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>{t("ui.nativeDirectory.form.vault")}</Label>
          <Select value={form.vaultId} onValueChange={(value) => update("vaultId", value)} disabled={!form.uid || loadingVaults || isLocked}>
            <SelectTrigger><SelectValue placeholder={t(loadingVaults ? "ui.common.loading" : "ui.nativeDirectory.form.selectVault")} /></SelectTrigger>
            <SelectContent>{vaults.map((vault) => <SelectItem key={vault.id} value={String(vault.id)}>{vault.vault}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>{t("ui.nativeDirectory.form.allowedRoot")}</Label>
          <Select value={form.root} onValueChange={(value) => update("root", value)} disabled={allowedRoots.length === 0 || isLocked}>
            <SelectTrigger><SelectValue placeholder={t("ui.nativeDirectory.form.selectRoot")} /></SelectTrigger>
            <SelectContent>{allowedRoots.map((root) => <SelectItem key={root} value={root}>{root}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="native-path">{t("ui.nativeDirectory.form.relativePath")}</Label>
          <Input id="native-path" value={form.relativePath} disabled={isLocked} onChange={(event) => update("relativePath", event.target.value)} placeholder={t("ui.nativeDirectory.form.pathPlaceholder")} />
          <p className="text-xs text-muted-foreground">{t("ui.nativeDirectory.form.rootHelp")}</p>
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label>{t("ui.nativeDirectory.form.mode")}</Label>
          <Select value={form.mode} onValueChange={(value: "readonly" | "bidirectional") => update("mode", value)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="readonly">{t("ui.nativeDirectory.mode.readonly")}</SelectItem>
              <SelectItem value="bidirectional">{t("ui.nativeDirectory.mode.bidirectional")}</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">{t(`ui.nativeDirectory.mode.${form.mode}Desc`)}</p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {contentTypes.map(([key, label]) => <div key={key} className="flex items-center gap-2">
          <Checkbox id={`native-${key}`} checked={form[key]} onCheckedChange={(checked) => update(key, Boolean(checked))} />
          <Label htmlFor={`native-${key}`}>{label}</Label>
        </div>)}
      </div>
      <div className="space-y-2">
        <Label htmlFor="native-excludes">{t("ui.nativeDirectory.form.excludes")}</Label>
        <Textarea id="native-excludes" value={form.excludePatterns} onChange={(event) => update("excludePatterns", event.target.value)} placeholder={t("ui.nativeDirectory.form.excludesPlaceholder")} />
        <p className="text-xs text-muted-foreground">{t("ui.nativeDirectory.form.excludesHelp")}</p>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="native-enabled" checked={form.enabled} onCheckedChange={(checked) => update("enabled", Boolean(checked))} />
        <Label htmlFor="native-enabled">{t("ui.nativeDirectory.form.enableMapping")}</Label>
      </div>
      {error && <p role="alert" className="whitespace-pre-wrap text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>{t("ui.common.cancel")}</Button>
        <Button type="submit" disabled={saving || loadingUsers || loadingVaults || allowedRoots.length === 0}>
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t("ui.common.save")}
        </Button>
      </div>
    </form>
  )
}

function ScanPreviewDialog({ preview, onClose }: { preview: NativeDirectoryScanPreview | null; onClose: () => void }) {
  const { t } = useTranslation()
  const counts = ["matchedCount", "remoteOnlyCount", "localOnlyCount", "conflictCount"] as const
  return <Dialog open={Boolean(preview)} onOpenChange={(open) => { if (!open) onClose() }}>
    <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
      <DialogHeader><DialogTitle>{t("ui.nativeDirectory.preview.title")}</DialogTitle><DialogDescription>{t("ui.nativeDirectory.preview.description")}</DialogDescription></DialogHeader>
      {preview && <>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{counts.map((key) => <div key={key} className="rounded-lg bg-muted/50 p-3 text-center"><div className="text-xl font-semibold">{preview[key]}</div><div className="text-xs text-muted-foreground">{t(`ui.nativeDirectory.preview.${key}`)}</div></div>)}</div>
        {preview.truncated && <p role="note" className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-300">{t("ui.nativeDirectory.preview.truncated")}</p>}
        {preview.entries.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">{t("ui.nativeDirectory.preview.empty")}</p> : <div className="space-y-2">{preview.entries.map((entry, index) => <div key={`${entry.path}-${index}`} className="rounded-lg border p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2"><span className="break-all font-medium">{entry.path}</span><Badge variant="outline">{entry.kind}</Badge><Badge variant="secondary">{entry.action}</Badge></div>
          {entry.reason && <p className="mt-1 text-xs text-muted-foreground">{entry.reason}</p>}
        </div>)}</div>}
      </>}
      <DialogFooter><Button onClick={onClose}>{t("ui.common.close")}</Button></DialogFooter>
    </DialogContent>
  </Dialog>
}

export function NativeDirectorySettings() {
  const { t } = useTranslation()
  const { getOverview, saveSettings, deleteMapping, runAction: requestAction, getConflicts, resolveConflict: requestConflictResolution } = useNativeDirectoryHandle()
  const [overview, setOverview] = useState<NativeDirectoryOverview>({ enabled: false, allowedRoots: [], mappings: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [savingSettings, setSavingSettings] = useState(false)
  const [formMapping, setFormMapping] = useState<NativeDirectoryMapping | null | undefined>(undefined)
  const [busy, setBusy] = useState<Record<string, boolean>>({})
  const [preview, setPreview] = useState<NativeDirectoryScanPreview | null>(null)
  const [adoptId, setAdoptId] = useState<number | null>(null)
  const [deleteId, setDeleteId] = useState<number | null>(null)
  const [conflictMapping, setConflictMapping] = useState<NativeDirectoryMapping | null>(null)
  const [conflicts, setConflicts] = useState<NativeDirectoryConflict[]>([])
  const [loadingConflicts, setLoadingConflicts] = useState(false)
  const [conflictAction, setConflictAction] = useState<{ conflict: NativeDirectoryConflict; action: NativeDirectoryConflictAction } | null>(null)
  const [migrationOpen, setMigrationOpen] = useState(false)
  const loadOverview = useCallback(async (initial = false) => {
    if (initial) setLoading(true)
    try {
      const data = await getOverview()
      setOverview({ enabled: data.enabled ?? false, allowedRoots: data.allowedRoots || [], mappings: data.mappings || [] })
      setError("")
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("ui.nativeDirectory.loadError"))
    } finally {
      if (initial) setLoading(false)
    }
  }, [getOverview, t])

  useEffect(() => { loadOverview(true) }, [loadOverview])

  const hasActiveMappings = overview.mappings.some((mapping) => ACTIVE_STATUSES.includes(mapping.status) || mapping.pendingCount > 0)
  useEffect(() => {
    if (!hasActiveMappings) return
    const timer = window.setInterval(() => { void loadOverview() }, 10000)
    return () => window.clearInterval(timer)
  }, [hasActiveMappings, loadOverview])

  const saveGlobalSettings = async () => {
    setSavingSettings(true)
    try {
      const data = await saveSettings(overview.enabled)
      setOverview({ enabled: data.enabled ?? false, allowedRoots: data.allowedRoots || [], mappings: data.mappings || [] })
      toast.success(t("ui.nativeDirectory.settingsSaved"))
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : t("ui.nativeDirectory.saveError"))
    } finally { setSavingSettings(false) }
  }

  const runAction = async (id: number, action: NativeDirectoryAction) => {
    setBusy((current) => ({ ...current, [`${id}-${action}`]: true }))
    try {
      const result = await requestAction(id, action)
      if (result.preview && (action === "scan" || action === "adopt")) setPreview(result.preview)
      if (result.mapping) {
        setOverview((current) => ({ ...current, mappings: current.mappings.map((mapping) => mapping.id === id ? result.mapping : mapping) }))
      }
      await loadOverview()
      toast.success(t(`ui.nativeDirectory.actionSuccess.${action}`))
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : t("ui.nativeDirectory.actionError"))
    } finally {
      setBusy((current) => ({ ...current, [`${id}-${action}`]: false }))
      setAdoptId(null)
    }
  }

  const removeMapping = async () => {
    if (deleteId === null) return
    setBusy((current) => ({ ...current, [`${deleteId}-delete`]: true }))
    try {
      await deleteMapping(deleteId)
      setDeleteId(null)
      await loadOverview()
      toast.success(t("ui.nativeDirectory.deleteSuccess"))
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : t("ui.nativeDirectory.actionError"))
    } finally { setBusy((current) => ({ ...current, [`${deleteId}-delete`]: false })) }
  }

  const loadConflicts = useCallback(async () => {
    if (!conflictMapping) return
    setLoadingConflicts(true)
    try {
      setConflicts((await getConflicts(conflictMapping.id)) || [])
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : t("ui.nativeDirectory.conflicts.loadError"))
    } finally { setLoadingConflicts(false) }
  }, [getConflicts, conflictMapping, t])

  useEffect(() => { void loadConflicts() }, [loadConflicts])

  const resolveConflict = async () => {
    if (!conflictAction || !conflictMapping) return
    setBusy((current) => ({ ...current, [`conflict-${conflictAction.conflict.id}`]: true }))
    try {
      await requestConflictResolution(conflictMapping.id, conflictAction.conflict.id, conflictAction.action)
      setConflictAction(null)
      await Promise.all([loadConflicts(), loadOverview()])
      toast.success(t("ui.nativeDirectory.conflicts.resolved"))
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : t("ui.nativeDirectory.actionError"))
    } finally { setBusy((current) => ({ ...current, [`conflict-${conflictAction.conflict.id}`]: false })) }
  }

  const actionButton = (mapping: NativeDirectoryMapping, action: NativeDirectoryAction, label: string, icon: React.ReactNode, disabled = false) => <Button key={action} variant="outline" size="sm" disabled={Boolean(busy[`${mapping.id}-${action}`]) || disabled} onClick={() => runAction(mapping.id, action)}>
    {busy[`${mapping.id}-${action}`] ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : icon}{label}
  </Button>
  const userName = (uid: number) => t("ui.nativeDirectory.userId", { uid })
  const vaultName = (mapping: NativeDirectoryMapping) => mapping.vaultName ? `${mapping.vaultName} (#${mapping.vaultId})` : t("ui.nativeDirectory.vaultId", { id: mapping.vaultId })
  const formatTime = (value?: number | string) => value ? new Date(value).toLocaleString() : t("ui.common.never")
  const hash = (value: string) => value ? (value.length > 20 ? `${value.slice(0, 8)}…${value.slice(-8)}` : value) : "-"

  if (loading) return <div className="flex justify-center py-16 text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" />{t("ui.common.loading")}</div>

  return <div className="space-y-5">
    <div className="flex items-start justify-between gap-3">
      <div className="space-y-1"><h2 className="flex items-center gap-2 text-lg font-bold"><FolderSync className="h-5 w-5" />{t("ui.nativeDirectory.title")}</h2><p className="text-sm text-muted-foreground">{t("ui.nativeDirectory.description")}</p></div>
      <Button variant="ghost" size="icon" onClick={() => loadOverview()} disabled={loading} aria-label={t("ui.common.refresh")}><RefreshCw className="h-4 w-4" /></Button>
    </div>
    {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span className="whitespace-pre-wrap">{error}</span><Button variant="link" className="ml-auto h-auto p-0" onClick={() => loadOverview(true)}>{t("ui.common.retry")}</Button></div>}
    <div className="rounded-xl border bg-background/60 p-4 space-y-3">
      <div className="flex items-center gap-2"><Checkbox id="native-global-enabled" checked={overview.enabled} onCheckedChange={(checked) => setOverview((current) => ({ ...current, enabled: Boolean(checked) }))} /><Label htmlFor="native-global-enabled" className="font-medium">{t("ui.nativeDirectory.globalEnabled")}</Label></div>
      <p className="text-xs text-muted-foreground">{t("ui.nativeDirectory.globalHelp")}</p>
      <Button size="sm" onClick={saveGlobalSettings} disabled={savingSettings}>{savingSettings && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t("ui.settings.saveSettings")}</Button>
    </div>
    <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground"><span className="font-medium text-foreground">{t("ui.nativeDirectory.allowedRoots")}: </span>{overview.allowedRoots.length ? overview.allowedRoots.join(" · ") : t("ui.nativeDirectory.noAllowedRoots")}<p className="mt-1">{t("ui.nativeDirectory.allowedRootsHelp")}</p></div>
    <div className="rounded-xl border bg-background/60">
      <button type="button" aria-expanded={migrationOpen} onClick={() => setMigrationOpen((prev) => !prev)} className="flex w-full items-center justify-between gap-2 p-3 text-left text-sm font-medium hover:bg-muted/40">
        <span className="flex items-center gap-2"><Info className="h-4 w-4 text-primary" />{t("ui.nativeDirectory.migration.title")}</span>
        {migrationOpen ? <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
      </button>
      {migrationOpen && <div className="space-y-2 border-t px-4 py-3 text-xs text-muted-foreground">
        <p>{t("ui.nativeDirectory.migration.subtitle")}</p>
        <ol className="space-y-1.5 text-foreground/90">
          <li>{t("ui.nativeDirectory.migration.step1")}</li>
          <li>{t("ui.nativeDirectory.migration.step2")}</li>
          <li>{t("ui.nativeDirectory.migration.step3")}</li>
          <li>{t("ui.nativeDirectory.migration.step4")}</li>
        </ol>
        <div className="rounded-lg bg-muted/40 p-2.5">
          <div className="font-medium text-foreground">{t("ui.nativeDirectory.migration.disposalTitle")}</div>
          <p className="mt-1">{t("ui.nativeDirectory.migration.disposalDesc")}</p>
        </div>
      </div>}
    </div>
    <div className="flex items-center justify-between"><h3 className="font-semibold">{t("ui.nativeDirectory.mappings")}</h3><Button size="sm" disabled={overview.allowedRoots.length === 0} onClick={() => setFormMapping(null)}><Plus className="mr-2 h-4 w-4" />{t("ui.common.add")}</Button></div>
    {formMapping !== undefined && <MappingForm key={formMapping?.id ?? "new"} mapping={formMapping ?? undefined} allowedRoots={overview.allowedRoots} onSaved={() => { setFormMapping(undefined); void loadOverview() }} onCancel={() => setFormMapping(undefined)} />}
    {overview.mappings.length === 0 ? <div className="rounded-xl border border-dashed py-10 text-center text-sm text-muted-foreground">{t("ui.nativeDirectory.empty")}</div> : <div className="space-y-3">{overview.mappings.map((mapping) => <div key={mapping.id} className="space-y-3 rounded-xl border bg-background/60 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h4 className="font-semibold">{mapping.name}</h4><Badge variant={mapping.status === "error" ? "destructive" : mapping.status === "disabled" || mapping.status === "paused" ? "secondary" : "outline"}>{t(`ui.nativeDirectory.status.${mapping.status}`)}</Badge>{!mapping.initialized && <Badge variant="secondary">{t("ui.nativeDirectory.unadoptedBadge")}</Badge>}</div><p className="mt-1 break-all font-mono text-xs text-muted-foreground">{mapping.path}</p></div><div className="flex gap-1"><Button variant="ghost" size="icon" onClick={() => setFormMapping(mapping)} aria-label={t("ui.common.edit")}><Pencil className="h-4 w-4" /></Button><Button variant="ghost" size="icon" className="text-destructive" onClick={() => setDeleteId(mapping.id)} aria-label={t("ui.nativeDirectory.removeMapping")}><Trash2 className="h-4 w-4" /></Button></div></div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span>{userName(mapping.uid)}</span><span>{vaultName(mapping)}</span><span>{t(`ui.nativeDirectory.mode.${mapping.mode}`)}</span></div>
      <div className="grid grid-cols-3 gap-2 text-center text-sm"><div className="rounded-lg bg-muted/40 p-2"><div>{mapping.pendingCount}</div><div className="text-xs text-muted-foreground">{t("ui.nativeDirectory.pending")}</div></div><div className="rounded-lg bg-muted/40 p-2"><div>{mapping.failedCount}</div><div className="text-xs text-muted-foreground">{t("ui.nativeDirectory.failed")}</div></div><button className="rounded-lg bg-muted/40 p-2 hover:bg-muted" onClick={() => setConflictMapping(mapping)}><div>{mapping.conflictCount}</div><div className="text-xs text-muted-foreground">{t("ui.nativeDirectory.conflicts.title")}</div></button></div>
      <div className="grid gap-1 text-xs text-muted-foreground sm:grid-cols-2"><span>{t("ui.nativeDirectory.lastScan")}: {formatTime(mapping.lastScanAt)}</span><span>{t("ui.nativeDirectory.lastSync")}: {formatTime(mapping.lastSyncAt)}</span></div>
      {mapping.lastError && <p className="whitespace-pre-wrap rounded-lg bg-destructive/5 p-2 text-xs text-destructive">{mapping.lastError}</p>}
      <div className="flex flex-wrap gap-2">
        {mapping.enabled ? actionButton(mapping, "disable", t("ui.nativeDirectory.action.disable"), <X className="mr-1 h-3.5 w-3.5" />) : actionButton(mapping, "enable", t("ui.nativeDirectory.action.enable"), <Check className="mr-1 h-3.5 w-3.5" />, !mapping.initialized)}
        {mapping.status === "paused" ? actionButton(mapping, "resume", t("ui.nativeDirectory.action.resume"), <Play className="mr-1 h-3.5 w-3.5" />) : actionButton(mapping, "pause", t("ui.nativeDirectory.action.pause"), <Pause className="mr-1 h-3.5 w-3.5" />)}
        {actionButton(mapping, "scan", t("ui.nativeDirectory.action.scan"), <ScanSearch className="mr-1 h-3.5 w-3.5" />)}
        <Button variant="outline" size="sm" disabled={busy[`${mapping.id}-adopt`]} onClick={() => setAdoptId(mapping.id)}><FolderSync className="mr-1 h-3.5 w-3.5" />{t("ui.nativeDirectory.action.adopt")}</Button>
        {actionButton(mapping, "rescan", t("ui.nativeDirectory.action.rescan"), <RefreshCw className="mr-1 h-3.5 w-3.5" />, !mapping.initialized || mapping.status === "paused")}
        <Button variant="ghost" size="sm" onClick={() => setConflictMapping(mapping)}>{t("ui.nativeDirectory.conflicts.title")}<ChevronRight className="ml-1 h-3.5 w-3.5" /></Button>
      </div>
    </div>)}</div>}

    <ScanPreviewDialog preview={preview} onClose={() => setPreview(null)} />
    <AlertDialog open={adoptId !== null} onOpenChange={(open) => { if (!open) setAdoptId(null) }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t("ui.nativeDirectory.adopt.title")}</AlertDialogTitle><AlertDialogDescription>{t("ui.nativeDirectory.adopt.description")}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{t("ui.common.cancel")}</AlertDialogCancel><AlertDialogAction disabled={adoptId === null || busy[`${adoptId}-adopt`]} onClick={() => { if (adoptId !== null) void runAction(adoptId, "adopt") }}>{t("ui.nativeDirectory.adopt.confirm")}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AlertDialog open={deleteId !== null} onOpenChange={(open) => { if (!open) setDeleteId(null) }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t("ui.nativeDirectory.delete.title")}</AlertDialogTitle><AlertDialogDescription>{t("ui.nativeDirectory.delete.description")}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{t("ui.common.cancel")}</AlertDialogCancel><AlertDialogAction className="bg-destructive hover:bg-destructive/90" disabled={deleteId === null || busy[`${deleteId}-delete`]} onClick={() => void removeMapping()}>{t("ui.nativeDirectory.delete.confirm")}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <Dialog open={conflictMapping !== null} onOpenChange={(open) => { if (!open) setConflictMapping(null) }}><DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto"><DialogHeader><DialogTitle>{t("ui.nativeDirectory.conflicts.title")}</DialogTitle><DialogDescription>{conflictMapping?.name} · {t("ui.nativeDirectory.conflicts.description")}</DialogDescription></DialogHeader>
      {loadingConflicts ? <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin" /></div> : conflicts.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">{t("ui.nativeDirectory.conflicts.empty")}</p> : <div className="space-y-3">{conflicts.map((conflict) => <div key={conflict.id} className="space-y-2 rounded-lg border p-3"><div className="flex flex-wrap items-center gap-2"><span className="break-all text-sm font-medium">{conflict.path}</span><Badge variant="outline">{conflict.kind}</Badge><Badge variant="secondary">{t(`ui.nativeDirectory.conflicts.state.${conflict.state}`)}</Badge></div><p className="text-xs text-muted-foreground">{conflict.reason}</p><div className="grid gap-1 font-mono text-xs text-muted-foreground sm:grid-cols-2"><span title={conflict.localHash}>{t("ui.nativeDirectory.conflicts.localHash")}: {hash(conflict.localHash)}</span><span title={conflict.serverHash}>{t("ui.nativeDirectory.conflicts.serverHash")}: {hash(conflict.serverHash)}</span></div><p className="text-xs text-muted-foreground">{formatTime(conflict.createdAt)}</p>{conflict.state === "pending" && <div className="flex flex-wrap gap-2">{(["keep_server", "keep_local", "keep_both", "skip"] as const).map((action) => <Button key={action} size="sm" variant={action === "skip" ? "ghost" : "outline"} disabled={Boolean(busy[`conflict-${conflict.id}`]) || (conflictMapping?.mode === "readonly" && action === "keep_local")} onClick={() => setConflictAction({ conflict, action })}>{busy[`conflict-${conflict.id}`] ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : action === "skip" ? null : <ShieldAlert className="mr-1 h-3.5 w-3.5" />}{t(`ui.nativeDirectory.conflicts.action.${action}`)}</Button>)}</div>}</div>)}</div>}
    </DialogContent></Dialog>
    <AlertDialog open={conflictAction !== null} onOpenChange={(open) => { if (!open) setConflictAction(null) }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{conflictAction && t(`ui.nativeDirectory.conflicts.action.${conflictAction.action}`)}</AlertDialogTitle><AlertDialogDescription>{conflictAction && t(`ui.nativeDirectory.conflicts.confirm.${conflictAction.action}`, { path: conflictAction.conflict.path })}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{t("ui.common.cancel")}</AlertDialogCancel><AlertDialogAction className={cn(conflictAction?.action !== "skip" && "bg-destructive hover:bg-destructive/90")} onClick={() => void resolveConflict()}>{t("ui.common.confirm")}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>
}
