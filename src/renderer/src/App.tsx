import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AppShell } from '@/components/layout/app-shell'
import { TodayPage } from '@/features/planner/pages/today-page'
import { AgendaPage } from '@/features/planner/pages/agenda-page'
import { HabitsPage } from '@/features/planner/pages/habits-page'
import { SpacePage } from '@/features/spaces/space-page'
import { NotesPage } from '@/features/brain/notes-page'
import { TrashPage } from '@/features/trash/trash-page'
import { FinancePage } from '@/features/finance/finance-page'
import { ChannelsPage } from '@/features/channels/channels-page'
import { SettingsPage } from '@/features/settings/settings-page'
import { QuickCapturePage } from '@/features/quick-capture/quick-capture-page'
import { CommandPalette } from '@/features/search/command-palette'
import { CardDialogHost } from '@/features/boards/card-dialog-host'
import { useAppStore } from '@/stores/app-store'
import { useSyncStore } from '@/stores/sync-store'
import { useChannelsStore } from '@/stores/channels-store'
import { useToastStore } from '@/stores/toast-store'
import { useThemeEffect } from '@/hooks/use-theme'

export default function App(): JSX.Element {
  const location = useLocation()
  const isQuickCapture = location.pathname.startsWith('/quick-capture')

  if (isQuickCapture) {
    return <QuickCapturePage />
  }
  return <MainApp />
}

function MainApp(): JSX.Element {
  const init = useAppStore((s) => s.init)
  const loaded = useAppStore((s) => s.loaded)
  useThemeEffect()

  useEffect(() => {
    void init()
  }, [init])

  useEffect(() => useSyncStore.getState().init(), [])
  useEffect(() => useChannelsStore.getState().init(), [])

  useEffect(() => {
    // Announce a ready update once; the title bar keeps the button after it.
    return window.focusHub.onUpdateStatus((status) => {
      if (status.state !== 'downloaded') return
      useToastStore.getState().push({
        title: `Atualização ${status.version} pronta`,
        lines: ['Seus dados ficam — o app só fecha e abre de novo.'],
        hint: 'Clique para reiniciar e atualizar',
        onClick: () => window.focusHub.installUpdate(),
        variant: 'success',
        duration: 12000
      })
    })
  }, [])

  if (!loaded) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  return (
    <TooltipProvider delayDuration={200}>
      <AppShell>
        <Routes>
          <Route path="/" element={<TodayPage />} />
          <Route path="/agenda" element={<AgendaPage />} />
          <Route path="/habitos" element={<HabitsPage />} />
          <Route path="/espaco" element={<SpacePage />} />
          <Route path="/notas" element={<NotesPage />} />
          <Route path="/lixeira" element={<TrashPage />} />
          <Route path="/finance" element={<FinancePage />} />
          <Route path="/canais" element={<ChannelsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
      {/* Reach any card from any page: Ctrl+K, and the dialog it opens. */}
      <CommandPalette />
      <CardDialogHost />
    </TooltipProvider>
  )
}
