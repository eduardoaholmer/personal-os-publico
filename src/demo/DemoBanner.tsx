const CODE = 'https://github.com/eduardoaholmer/personal-os-publico'

/** Diz que nada ali é de verdade, em todas as telas da demonstração. */
export function DemoBanner() {
  return (
    <aside
      aria-label="Demonstração"
      className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-0.5 rounded-widget border border-line bg-fill px-4 py-2 text-ui"
    >
      <p className="m-0 flex-1 text-fg-2">
        <strong className="font-semibold text-fg-1">Demonstração.</strong> Os dados são inventados. Mexa à
        vontade: ao recarregar, tudo volta ao começo.
      </p>
      <a
        href={CODE}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-11 items-center font-semibold text-fg-1 underline underline-offset-4 focus-visible:shadow-focus"
      >
        Ver o código
      </a>
    </aside>
  )
}
