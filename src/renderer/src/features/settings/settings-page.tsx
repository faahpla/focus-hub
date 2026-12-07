import { useEffect, useState } from 'react'
import {
  Download,
  Upload,
  Check,
  FolderOpen,
  History,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  SlidersHorizontal,
  Palette,
  Zap,
  Music,
  UserRound,
  Database
} from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Slider } from '@/components/ui/slider'
import { ProgressBar } from '@/components/ui/progress-bar'
import { MusicSourcesEditor } from '@/features/music/music-sources-editor'
import { AppListEditor, SiteListEditor } from '@/features/projects/list-editors'
import { useAppStore } from '@/stores/app-store'
import { useToastStore } from '@/stores/toast-store'
import { useSyncStore } from '@/stores/sync-store'
import { AccountForm } from '@/features/sharing/account-form'
import type { SyncState } from '@shared/sync'
import type { BackupInfo, ThemeName, UpdateStatus } from '@shared/types'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'

const THEMES: { id: ThemeName; label: string; bg: string; dot: string }[] = [
  { id: 'dark', label: 'Dark', bg: '#0a0a0f', dot: '#7c6cf6' },
  { id: 'oled', label: 'OLED', bg: '#000000', dot: '#7c6cf6' },
  { id: 'graphite', label: 'Graphite', bg: '#1a1d21', dot: '#5b8def' },
  { id: 'midnight', label: 'Midnight', bg: '#0b1020', dot: '#8b7cff' }
]

const ACCENTS = [
  '250 82% 68%',
  '270 80% 66%',
  '190 90% 60%',
  '152 62% 47%',
  '25 95% 60%',
  '340 82% 66%',
  '210 90% 62%',
  '48 96% 58%'
]

const FONTS = ['Inter', 'system-ui', 'Segoe UI', 'JetBrains Mono']

const TABS = [
  { id: 'geral', label: 'Geral', hint: 'Avisos, volume, tela inicial', icon: SlidersHorizontal },
  { id: 'aparencia', label: 'Aparência', hint: 'Tema, cor e fonte', icon: Palette },
  { id: 'foco', label: 'Modo Flow', hint: 'Bloqueios e administrador', icon: Zap },
  { id: 'musica', label: 'Música', hint: 'Fontes do YouTube', icon: Music },
  { id: 'conta', label: 'Conta', hint: 'Quadros compartilhados', icon: UserRound },
  { id: 'dados', label: 'Dados e versão', hint: 'Backup e atualizações', icon: Database }
] as const

type TabId = (typeof TABS)[number]['id']
const TAB_KEY = 'focus-hub:settings-tab'

function readTab(): TabId {
  try {
    const saved = localStorage.getItem(TAB_KEY)
    return TABS.some((t) => t.id === saved) ? (saved as TabId) : 'geral'
  } catch {
    return 'geral'
  }
}

export function SettingsPage(): JSX.Element {
  const settings = useAppStore((s) => s.settings)
  const saveSettings = useAppStore((s) => s.saveSettings)
  const planner = useAppStore((s) => s.planner)
  const savePlannerSettings = useAppStore((s) => s.savePlannerSettings)
  const hydrate = useAppStore((s) => s.hydrate)
  const pushToast = useToastStore((s) => s.push)
  const [tab, setTab] = useState<TabId>(readTab)
  const pickTab = (id: TabId): void => {
    setTab(id)
    try {
      localStorage.setItem(TAB_KEY, id)
    } catch {
      /* only a convenience */
    }
  }
  const [appInfo, setAppInfo] = useState<{
    isPackaged: boolean
    elevated: boolean
    version: string
  } | null>(null)

  useEffect(() => {
    window.focusHub.getAppInfo().then(setAppInfo)
  }, [])

  const exportBackup = async (): Promise<void> => {
    const res = await window.focusHub.exportBackup()
    if (res.ok) {
      pushToast({ title: 'Dados exportados', lines: [res.path ?? ''], variant: 'success' })
    }
  }
  const importBackup = async (): Promise<void> => {
    const res = await window.focusHub.importBackup()
    if (res.ok && res.data) {
      // Without this the screen keeps showing the old document until a restart.
      hydrate(res.data)
      pushToast({
        title: 'Dados importados',
        lines: [
          `${res.data.projects.length} projetos, ${res.data.boards.length} quadros, ${res.data.cards.length} cards.`,
          'O estado anterior virou backup, dá para voltar atrás.'
        ],
        variant: 'success'
      })
    } else if (res.error) {
      // Cancelling the dialog also returns ok:false — but with no reason, and
      // that one deserves silence.
      pushToast({ title: 'Não foi possível importar', lines: [res.error], variant: 'warning' })
    }
  }

  return (
    <div>
      <PageHeader title="Ajustes" subtitle="Deixe o Focus HUB do seu jeito." />

      {/* One topic at a time, picked on the left — no more scrolling past everything. */}
      <div className="flex gap-8 px-8 pb-24">
        <nav className="sticky top-4 flex w-52 shrink-0 flex-col gap-1 self-start">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => pickTab(t.id)}
              className={cn(
                'no-drag flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors',
                tab === t.id
                  ? 'bg-surface-elevated text-foreground'
                  : 'text-muted-foreground hover:bg-surface-hover hover:text-foreground'
              )}
            >
              <t.icon className={cn('h-4 w-4 shrink-0', tab === t.id && 'text-primary')} />
              <span className="min-w-0">
                <span className="block">{t.label}</span>
                <span className="block truncate text-[11px] font-normal text-muted-foreground">
                  {t.hint}
                </span>
              </span>
            </button>
          ))}
          <p className="mt-4 px-3 text-[11px] text-muted-foreground">
            Focus HUB{appInfo?.version ? ` · v${appInfo.version}` : ''}
          </p>
        </nav>

        <div className="min-w-0 max-w-3xl flex-1 space-y-5">
          {tab === 'geral' && (
            <>
              <Section title="Comportamento">
                <Row label="Volume principal">
                  <div className="flex w-48 items-center gap-3">
                    <Slider
                      value={[settings.masterVolume]}
                      min={0}
                      max={1}
                      step={0.01}
                      onValueChange={([v]) => saveSettings({ masterVolume: v })}
                    />
                    <span className="w-8 text-right text-xs tabular text-muted-foreground">
                      {Math.round(settings.masterVolume * 100)}
                    </span>
                  </div>
                </Row>
                <ToggleRow
                  label="Notificações"
                  desc="Avisos de 10, 5 e 1 minuto e fim da sessão."
                  checked={settings.notificationsEnabled}
                  onChange={(v) => saveSettings({ notificationsEnabled: v })}
                />
                <ToggleRow
                  label="Minimizar para a bandeja"
                  desc="Fechar a janela mantém o app rodando na bandeja."
                  checked={settings.minimizeToTray}
                  onChange={(v) => saveSettings({ minimizeToTray: v })}
                />
                <Row label="Atalho de captura">
                  <kbd className="rounded-lg border border-border bg-surface-elevated px-2.5 py-1.5 text-xs tabular">
                    Ctrl + Shift + Space
                  </kbd>
                </Row>
              </Section>

              <Section title="Tela inicial">
                <ToggleRow
                  label="Hábitos"
                  desc="Os hábitos do dia para marcar."
                  checked={planner.showHabitsOnToday}
                  onChange={(v) => void savePlannerSettings({ showHabitsOnToday: v })}
                />
                <ToggleRow
                  label="Resumo financeiro"
                  desc="Saldo, gastos do mês e contas vencendo."
                  checked={planner.showFinanceOnToday}
                  onChange={(v) => void savePlannerSettings({ showFinanceOnToday: v })}
                />
                <ToggleRow
                  label="Capacidade do dia"
                  desc="Quanto do dia as tarefas já ocupam. Só aparece quando há tarefas."
                  checked={planner.showCapacityOnToday}
                  onChange={(v) => void savePlannerSettings({ showCapacityOnToday: v })}
                />
                <ToggleRow
                  label="Timer de foco"
                  desc="O timer completo. Um foco rodando já aparece no topo e na barra da janela."
                  checked={planner.showTimerOnToday}
                  onChange={(v) => void savePlannerSettings({ showTimerOnToday: v })}
                />
              </Section>
            </>
          )}
          {tab === 'aparencia' && (
            <>
              <Section title="Aparência">
                <Row label="Tema">
                  <div className="flex gap-2">
                    {THEMES.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => saveSettings({ theme: t.id })}
                        className={cn(
                          'relative flex h-16 w-20 flex-col items-center justify-center gap-1 rounded-xl border transition-all',
                          settings.theme === t.id
                            ? 'border-primary'
                            : 'border-border hover:border-border'
                        )}
                        style={{ background: t.bg }}
                      >
                        <span className="h-3 w-3 rounded-full" style={{ background: t.dot }} />
                        <span className="text-[11px] text-white/70">{t.label}</span>
                        {settings.theme === t.id && (
                          <Check className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-primary" />
                        )}
                      </button>
                    ))}
                  </div>
                </Row>
                <Row label="Cor principal">
                  <div className="flex gap-2">
                    {ACCENTS.map((c) => (
                      <button
                        key={c}
                        onClick={() => saveSettings({ accentColor: c })}
                        className={cn(
                          'h-8 w-8 rounded-full transition-transform hover:scale-110',
                          settings.accentColor === c &&
                            'ring-2 ring-white/80 ring-offset-2 ring-offset-background'
                        )}
                        style={{ background: `hsl(${c})` }}
                      />
                    ))}
                  </div>
                </Row>
                <Row label="Fonte">
                  <select
                    value={settings.fontSans}
                    onChange={(e) => saveSettings({ fontSans: e.target.value })}
                    className="no-drag h-9 rounded-xl border border-input bg-surface/60 px-3 text-sm focus:outline-none focus:border-primary/60"
                  >
                    {FONTS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </Row>
                <Row label="Formato do cronômetro">
                  <div className="flex gap-1.5">
                    {(['mm:ss', 'hh:mm:ss'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        onClick={() => saveSettings({ timerFormat: fmt })}
                        className={cn(
                          'h-9 rounded-lg px-3 text-sm transition-colors',
                          settings.timerFormat === fmt
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-surface-elevated text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>
                </Row>
              </Section>
            </>
          )}
          {tab === 'foco' && (
            <>
              <Section title="Modo Flow">
                <div className="px-5 py-4">
                  <p className="mb-4 text-xs text-muted-foreground">
                    Vale para <strong className="text-foreground">toda</strong> sessão de foco, com
                    ou sem projeto. Um projeto pode acrescentar mais itens aos daqui.
                  </p>
                  <div className="space-y-5">
                    <StackedField
                      label="Bloquear sites"
                      hint={
                        appInfo?.elevated
                          ? 'Escreve no arquivo hosts durante a sessão e desfaz ao terminar.'
                          : 'Precisa de administrador — veja a seção abaixo.'
                      }
                    >
                      <SiteListEditor
                        value={settings.flow.blockSites}
                        onChange={(blockSites) =>
                          saveSettings({ flow: { ...settings.flow, blockSites } })
                        }
                        placeholder="youtube.com"
                      />
                    </StackedField>
                    <StackedField label="Fechar aplicativos" hint="Encerrados ao começar a sessão.">
                      <AppListEditor
                        value={settings.flow.closeApps}
                        onChange={(closeApps) =>
                          saveSettings({ flow: { ...settings.flow, closeApps } })
                        }
                        placeholder="Discord.exe"
                      />
                    </StackedField>
                    <StackedField label="Abrir aplicativos" hint="Iniciados ao começar a sessão.">
                      <AppListEditor
                        value={settings.flow.launchApps}
                        onChange={(launchApps) =>
                          saveSettings({ flow: { ...settings.flow, launchApps } })
                        }
                        placeholder="C:\\...\\App.exe"
                      />
                    </StackedField>
                    <StackedField
                      label="Sites permitidos"
                      hint="Abertos automaticamente ao iniciar."
                    >
                      <SiteListEditor
                        value={settings.flow.allowSites}
                        onChange={(allowSites) =>
                          saveSettings({ flow: { ...settings.flow, allowSites } })
                        }
                        placeholder="docs.google.com"
                      />
                    </StackedField>
                  </div>
                </div>
                <ToggleRow
                  label="Entrar em Ultra Focus"
                  desc="Vai direto para a tela minimalista ao iniciar (sem projeto selecionado)."
                  checked={settings.flow.ultraFocus}
                  onChange={(ultraFocus) =>
                    saveSettings({ flow: { ...settings.flow, ultraFocus } })
                  }
                />
              </Section>

              <Section title="Administrador">
                <Row
                  label="Status"
                  desc="Necessário para o bloqueio de sites (edição do arquivo hosts)."
                >
                  <span
                    className={cn(
                      'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium',
                      appInfo?.elevated
                        ? 'border-success/30 bg-success/10 text-success'
                        : 'border-orange-500/30 bg-orange-500/10 text-orange-400'
                    )}
                  >
                    {appInfo?.elevated ? (
                      <>
                        <ShieldCheck className="h-3.5 w-3.5" /> Administrador
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="h-3.5 w-3.5" /> Sem privilégios
                      </>
                    )}
                  </span>
                </Row>
                {appInfo?.elevated && (
                  <Row
                    label="Sair do modo administrador"
                    desc="Como administrador, o Windows não deixa a Ferramenta de Recorte aparecer sobre o app, e abrir de novo pelo atalho não traz esta janela de volta. Feche aqui e abra pelo atalho."
                  >
                    <Button variant="primary" onClick={() => window.focusHub.relaunchNormal()}>
                      <ShieldAlert className="h-4 w-4" /> Fechar o app
                    </Button>
                  </Row>
                )}
                <Row
                  label="Elevar agora"
                  desc={
                    appInfo && !appInfo.isPackaged
                      ? 'Em desenvolvimento, use o atalho start-app.bat (abre como admin).'
                      : 'Reinicia o app pedindo permissão de administrador.'
                  }
                >
                  <Button
                    variant="secondary"
                    disabled={!appInfo || appInfo.elevated || !appInfo.isPackaged}
                    onClick={() => window.focusHub.relaunchElevated()}
                  >
                    <ShieldCheck className="h-4 w-4" /> Reiniciar como admin
                  </Button>
                </Row>
              </Section>
            </>
          )}
          {tab === 'musica' && (
            <>
              <Section title="Música (YouTube)">
                <MusicSourcesEditor />
              </Section>
            </>
          )}
          {tab === 'conta' && (
            <>
              <Section title="Conta e quadros compartilhados">
                <AccountRow />
              </Section>
            </>
          )}
          {tab === 'dados' && (
            <>
              <Section title="Backup">
                <Row label="Seus dados" desc="Exporte ou restaure tudo em um arquivo JSON.">
                  <div className="flex gap-2">
                    <Button variant="secondary" onClick={exportBackup}>
                      <Download className="h-4 w-4" /> Exportar
                    </Button>
                    <Button variant="secondary" onClick={importBackup}>
                      <Upload className="h-4 w-4" /> Importar
                    </Button>
                  </div>
                </Row>
                <AutoBackupsRow />
              </Section>

              <Section title="Atualizações">
                <UpdatesRow version={appInfo?.version} isPackaged={appInfo?.isPackaged} />
              </Section>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * Rolling snapshots taken automatically — the way back when something is
 * deleted by accident. Restoring is itself snapshotted, so it's reversible.
 */
function AutoBackupsRow(): JSX.Element {
  const hydrate = useAppStore((s) => s.hydrate)
  const pushToast = useToastStore((s) => s.push)
  const [items, setItems] = useState<BackupInfo[]>([])
  const [confirming, setConfirming] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  const refresh = (): void => void window.focusHub.listBackups().then(setItems)
  useEffect(refresh, [])

  const restore = async (file: string): Promise<void> => {
    const res = await window.focusHub.restoreBackup(file)
    setConfirming(null)
    if (res.ok && res.data) {
      hydrate(res.data)
      refresh()
      pushToast({
        title: 'Backup restaurado',
        lines: ['O estado anterior foi salvo, dá para voltar atrás.'],
        variant: 'success'
      })
    } else {
      pushToast({ title: 'Não foi possível restaurar', variant: 'warning' })
    }
  }

  return (
    <div className="px-5 py-4">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium">Backups automáticos</p>
          <p className="text-xs text-muted-foreground">
            {items.length > 0
              ? `${items.length} cópias guardadas · a mais recente ${formatDateTime(items[0].savedAt)}`
              : 'Salvos ao abrir, a cada 10 min e antes de qualquer exclusão.'}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="secondary" onClick={() => window.focusHub.openBackupsFolder()}>
            <FolderOpen className="h-4 w-4" /> Abrir pasta
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              refresh()
              setOpen((o) => !o)
            }}
          >
            <History className="h-4 w-4" /> {open ? 'Ocultar' : 'Ver cópias'}
          </Button>
        </div>
      </div>

      {open && (
        <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto scrollbar-thin">
          {items.length === 0 && (
            <p className="text-xs text-muted-foreground">Nenhuma cópia ainda.</p>
          )}
          {items.map((b) => (
            <div
              key={b.file}
              className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-surface/40 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-medium">{formatDateTime(b.savedAt)}</p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {b.reason} · {b.boards} quadros · {b.cards} cards · {b.tasks} tarefas · {b.ideas}{' '}
                  ideias
                </p>
              </div>
              {confirming === b.file ? (
                <div className="flex shrink-0 gap-1.5">
                  <Button size="sm" variant="destructive" onClick={() => void restore(b.file)}>
                    Confirmar
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>
                    Cancelar
                  </Button>
                </div>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  className="shrink-0"
                  onClick={() => setConfirming(b.file)}
                >
                  Restaurar
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Live view of the updater. Without this the whole thing happens invisibly in
 * the background, which reads as "the app has no updates".
 */
function UpdatesRow({
  version,
  isPackaged
}: {
  version?: string
  isPackaged?: boolean
}): JSX.Element {
  const [status, setStatus] = useState<UpdateStatus>({ state: 'idle' })

  useEffect(() => {
    void window.focusHub.getUpdateStatus().then(setStatus)
    return window.focusHub.onUpdateStatus(setStatus)
  }, [])

  const busy = status.state === 'checking' || status.state === 'downloading'
  const check = (): void => void window.focusHub.checkForUpdate().then(setStatus)

  const describe = (): { text: string; tone?: 'good' | 'bad' } => {
    switch (status.state) {
      case 'checking':
        return { text: 'Procurando atualizações…' }
      case 'available':
        return { text: `Versão ${status.version} encontrada. Baixando…` }
      case 'downloading':
        return { text: `Baixando versão ${status.version ?? ''}…` }
      case 'downloaded':
        return { text: `Versão ${status.version} pronta para instalar.`, tone: 'good' }
      case 'not-available':
        return { text: 'Você já está na versão mais recente.', tone: 'good' }
      case 'error':
        return { text: status.message ?? 'Falha ao verificar atualizações.', tone: 'bad' }
      case 'unsupported':
        return {
          text: 'Só funciona no app instalado — você está rodando em modo desenvolvimento.',
          tone: 'bad'
        }
      default:
        return isPackaged === false
          ? { text: 'Modo desenvolvimento — atualizações só valem no app instalado.' }
          : { text: 'Atualizações chegam automaticamente do GitHub.' }
    }
  }

  const info = describe()

  return (
    <div className="space-y-3 px-5 py-4">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium">Versão instalada{version ? ` · v${version}` : ''}</p>
          <p
            className={cn(
              'text-xs',
              info.tone === 'good'
                ? 'text-success'
                : info.tone === 'bad'
                  ? 'text-destructive'
                  : 'text-muted-foreground'
            )}
          >
            {info.text}
          </p>
        </div>

        <div className="flex shrink-0 gap-2">
          {status.state === 'downloaded' ? (
            <Button variant="primary" onClick={() => window.focusHub.installUpdate()}>
              <RefreshCw className="h-4 w-4" /> Reiniciar e instalar
            </Button>
          ) : (
            <Button variant="secondary" disabled={busy} onClick={check}>
              {busy ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-muted-foreground/40 border-t-foreground" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Procurar atualizações
            </Button>
          )}
        </div>
      </div>

      {status.state === 'downloading' && (
        <div className="flex items-center gap-3">
          <ProgressBar value={(status.percent ?? 0) / 100} className="flex-1" />
          <span className="w-10 text-right text-xs tabular text-muted-foreground">
            {status.percent ?? 0}%
          </span>
        </div>
      )}
    </div>
  )
}

const SYNC_LABEL: Record<SyncState, string> = {
  unconfigured: 'Indisponível nesta cópia',
  'signed-out': 'Fora da conta',
  connecting: 'Conectando…',
  online: 'Conectado',
  offline: 'Sem conexão — as mudanças esperam e sobem depois'
}

/**
 * The account behind shared boards. Only shared boards ever touch it: the
 * rest of the app works the same signed in or out.
 */
function AccountRow(): JSX.Element {
  const status = useSyncStore((s) => s.status)
  const [busy, setBusy] = useState(false)

  if (status.state === 'unconfigured') {
    return (
      <div className="px-5 py-4 text-sm text-muted-foreground">
        Esta cópia do Focus HUB foi gerada sem a conexão com o servidor, então o compartilhamento de
        quadros não está disponível nela.
      </div>
    )
  }

  if (status.state === 'signed-out') {
    return (
      <div className="space-y-3 px-5 py-4">
        <p className="text-xs text-muted-foreground">
          Para compartilhar um quadro, ou entrar num quadro de outra pessoa. Seus outros dados
          continuam só neste PC.
        </p>
        <div className="max-w-sm">
          <AccountForm />
        </div>
      </div>
    )
  }

  return (
    <>
      <Row label={status.email ?? 'Conta'} desc={SYNC_LABEL[status.state]}>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            await window.focusHub.signOut()
            setBusy(false)
          }}
        >
          Sair da conta
        </Button>
      </Row>
      {status.pending > 0 && (
        <Row
          label={`${status.pending} mudança(s) esperando para subir`}
          desc="Vão sozinhas assim que a conexão permitir. Nada se perde fechando o app."
        >
          <span />
        </Row>
      )}
      {status.error && (
        <div className="px-5 py-3 text-xs text-muted-foreground">
          Último aviso: <span className="text-foreground">{status.error}</span>
        </div>
      )}
    </>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-border/60 px-5 py-3">
        <h3 className="text-sm font-semibold">{title}</h3>
      </div>
      <div className="divide-y divide-border/40">{children}</div>
    </Card>
  )
}

function Row({
  label,
  desc,
  children
}: {
  label: string
  desc?: string
  children: React.ReactNode
}): JSX.Element {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-4">
      <div>
        <p className="text-sm font-medium">{label}</p>
        {desc && <p className="text-xs text-muted-foreground">{desc}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

/** A label + full-width editor, for controls too wide to sit beside their label. */
function StackedField({
  label,
  hint,
  children
}: {
  label: string
  hint?: string
  children: React.ReactNode
}): JSX.Element {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <label className="text-sm font-medium">{label}</label>
        {hint && <span className="text-right text-[11px] text-muted-foreground">{hint}</span>}
      </div>
      {children}
    </div>
  )
}

function ToggleRow({
  label,
  desc,
  checked,
  onChange
}: {
  label: string
  desc: string
  checked: boolean
  onChange: (v: boolean) => void
}): JSX.Element {
  return (
    <Row label={label} desc={desc}>
      <Switch checked={checked} onCheckedChange={onChange} />
    </Row>
  )
}
