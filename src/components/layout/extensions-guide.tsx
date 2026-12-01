import { useTranslation } from "react-i18next"
import { Compass, FolderSync, Plug, Terminal } from "lucide-react"

export function ExtensionsGuide() {
  const { t } = useTranslation()

  const items = [
    {
      key: "nativeDir",
      icon: FolderSync,
      title: t("ui.extensions.boundary.nativeDirTitle"),
      desc: t("ui.extensions.boundary.nativeDirDesc"),
    },
    {
      key: "mcp",
      icon: Plug,
      title: t("ui.extensions.boundary.mcpTitle"),
      desc: t("ui.extensions.boundary.mcpDesc"),
    },
    {
      key: "cli",
      icon: Terminal,
      title: t("ui.extensions.boundary.cliTitle"),
      desc: t("ui.extensions.boundary.cliDesc"),
    },
  ]

  return (
    <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-3">
      <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Compass className="h-4 w-4 text-primary shrink-0" />
        <span>{t("ui.extensions.boundary.title")}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <div key={item.key} className="rounded-lg border border-border/50 bg-background/70 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Icon className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>{item.title}</span>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">{item.desc}</p>
            </div>
          )
        })}
      </div>
    </div>
  )
}
