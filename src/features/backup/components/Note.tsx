import { type ReactNode } from 'react'

export const Note = ({ children }: { children: ReactNode }) => (
  <p className="m-0 text-[13px] text-fg-2">
    <span aria-hidden="true" className="font-semibold text-warning">
      !{' '}
    </span>
    {children}
  </p>
)
