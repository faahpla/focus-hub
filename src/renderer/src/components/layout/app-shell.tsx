import { TitleBar } from './title-bar'
import { Sidebar } from './sidebar'
import { QuickCaptureDialog } from '@/features/quick-capture/quick-capture-dialog'
import { Toaster } from '@/components/toaster'

export function AppShell({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <div className="relative flex h-screen flex-col overflow-hidden bg-background">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="relative min-w-0 flex-1 overflow-y-auto scrollbar-thin">{children}</main>
      </div>
      <QuickCaptureDialog />
      <Toaster />
    </div>
  )
}
