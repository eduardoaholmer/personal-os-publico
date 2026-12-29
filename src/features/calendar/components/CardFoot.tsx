import { type ReactNode } from 'react'

export const footAction =
  'ml-auto flex min-h-11 shrink-0 cursor-pointer items-center rounded-item border-0 bg-transparent px-1.5 text-[13.5px] font-medium text-link hover:bg-hover focus-visible:shadow-focus'

/** O pé do cartão: de onde é o item e para onde ir. */
export const CardFoot = ({ text, children }: { text?: string; children?: ReactNode }) => (
  <div className="-mb-1.5 flex min-h-11 items-center gap-3 border-t border-divider pt-2 text-[13px] text-fg-3">
    {text ? <span>{text}</span> : null}
    {children}
  </div>
)

export const CardTitle = ({ children }: { children: ReactNode }) => (
  <p className="m-0 font-display text-[21px] leading-tight font-semibold tracking-[-0.02em] wrap-anywhere">
    {children}
  </p>
)
