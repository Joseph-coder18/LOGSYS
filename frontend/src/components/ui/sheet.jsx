import { Dialog } from '@base-ui/react/dialog'
import { IconX } from '@tabler/icons-react'
import { cn } from '@/lib/utils'

export function Sheet({ open, onOpenChange, children }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {children}
    </Dialog.Root>
  )
}

export function SheetContent({ title, subtitle, headerActions, children, className }) {
  return (
    <Dialog.Portal>
      <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] transition-opacity" />
      <Dialog.Popup
        className={cn(
          'fixed inset-y-0 right-0 z-50 flex h-dvh w-full flex-col border-l border-border bg-[var(--bg-sidebar)] text-foreground shadow-2xl outline-none sm:max-w-[480px]',
          className,
        )}
      >
        <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
          <div className="min-w-0">
            <Dialog.Title className="truncate text-[13px] font-semibold tracking-tight">{title}</Dialog.Title>
            {subtitle && <p className="truncate font-mono text-[11px] text-muted-foreground">{subtitle}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {headerActions}
            <Dialog.Close
              aria-label="Close inspector"
              className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <IconX className="size-4" stroke={1.75} />
            </Dialog.Close>
          </div>
        </div>
        <div className="subtle-scroll flex-1 overflow-x-hidden overflow-y-auto p-4">{children}</div>
      </Dialog.Popup>
    </Dialog.Portal>
  )
}
