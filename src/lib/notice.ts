/** Um aviso de "Vale olhar" no dashboard: cada módulo conta o que pede uma decisão nos próximos dias. */
export type Notice = {
  key: string
  text: string
  detail: string
  /** O dia em que a decisão pesa. Os mais próximos aparecem primeiro. */
  day: string
  action: { label: string } & ({ to: string } | { run: () => void })
}
