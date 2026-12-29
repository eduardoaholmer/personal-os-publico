import { type ReactNode, useEffect, useRef, useState } from 'react'

import { NavItem } from '@/components/layout/NavItem'
import { SyncIndicator } from '@/components/layout/SyncIndicator'
import {
  Button,
  Checkbox,
  Chip,
  EmptyState,
  ErrorState,
  IconDashboard,
  IconSearch,
  IconTasks,
  Input,
  Kbd,
  Orb,
  Pane,
  ProgressBar,
  Segmented,
  Skeleton,
  StatusPill,
  Switch,
  Tag,
} from '@/components/ui'
import { cn } from '@/lib/cn'

import { a11y, colorGroups, glassCss, motion, radii, spacing, typeScale, type ColorItem } from './design-data'

/** Liga um atributo `data-*` no <html> enquanto a página estiver aberta. */
function useRootFlag(name: 'transparency' | 'motion', on: boolean) {
  useEffect(() => {
    const root = document.documentElement
    const attr = `data-${name}`
    if (on) root.setAttribute(attr, 'reduced')
    else root.removeAttribute(attr)
    return () => root.removeAttribute(attr)
  }, [name, on])
}

function readToken(token: string): string {
  if (typeof window === 'undefined') return ''
  return getComputedStyle(document.documentElement).getPropertyValue(token).trim()
}

function Section({
  title,
  aside,
  className,
  children,
}: {
  title: string
  aside?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <Pane className={className}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-display text-[22px] font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </Pane>
  )
}

function Row({
  label,
  align = 'center',
  children,
}: {
  label: string
  align?: 'center' | 'start'
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'flex flex-wrap gap-x-5 gap-y-3 border-t border-divider pt-[18px]',
        align === 'center' ? 'items-center' : 'items-start',
      )}
    >
      <span
        className={cn(
          'w-[120px] shrink-0 text-[12.5px] font-semibold text-fg-2',
          align === 'start' && 'pt-[13px]',
        )}
      >
        {label}
      </span>
      {children}
    </div>
  )
}

function Swatch({ item }: { item: ColorItem }) {
  const glow = item.glow ? `, 0 0 22px color-mix(in srgb, var(${item.glow}) 60%, transparent)` : ''
  return (
    <div className="flex flex-col gap-2">
      <div
        className="h-[60px] rounded-control"
        style={{
          background: item.swatch ?? `var(${item.token})`,
          boxShadow: `inset 0 0 0 1px var(--line-field)${glow}`,
        }}
      />
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-semibold">{item.name}</span>
        {item.ratio ? (
          <span className="rounded-[6px] bg-hover px-1.5 py-px text-[11px] font-semibold text-code tabular">
            {item.ratio}
          </span>
        ) : null}
      </div>
      <span className="font-mono text-[11.5px] break-all text-fg-2">
        {item.token} · {readToken(item.token) || '—'}
      </span>
      <span className="text-caption leading-[1.45] text-fg-3">{item.use}</span>
    </div>
  )
}

const ranges = [
  { value: 'dia', label: 'Dia' },
  { value: 'semana', label: 'Semana' },
  { value: 'mes', label: 'Mês' },
] as const

type DemoState = 'error' | 'loading'

export function DesignPage() {
  const [reducedTransparency, setReducedTransparency] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [range, setRange] = useState<(typeof ranges)[number]['value']>('semana')
  const [switchOn, setSwitchOn] = useState(true)
  const [chipOn, setChipOn] = useState(false)
  const [errorDemo, setErrorDemo] = useState<DemoState>('error')
  const retryTimer = useRef<number | undefined>(undefined)

  useRootFlag('transparency', reducedTransparency)
  useRootFlag('motion', reducedMotion)
  useEffect(() => () => window.clearTimeout(retryTimer.current), [])

  function retryDemo() {
    setErrorDemo('loading')
    window.clearTimeout(retryTimer.current)
    retryTimer.current = window.setTimeout(() => setErrorDemo('error'), 1500)
  }

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <Orb tone="blue" style={{ top: -260, left: 100, width: 780, height: 780, opacity: 0.6 }} />
      <Orb tone="violet" style={{ top: -200, right: -120, opacity: 0.5 }} />
      <Orb tone="cyan" style={{ top: 1100, left: -260, width: 700, height: 700, opacity: 0.35 }} />
      <Orb tone="magenta" style={{ top: 1900, right: -220, opacity: 0.31 }} />

      <main className="relative mx-auto flex max-w-[1312px] flex-col gap-7 px-4 pt-10 pb-16 sm:px-8 sm:pt-14">
        <header className="flex flex-wrap items-end justify-between gap-6">
          <div className="flex max-w-[760px] flex-col gap-3">
            <span className="eyebrow">Personal OS · fase 1 · referência para o código</span>
            <h1 className="font-display text-[40px] leading-[1.05] font-semibold tracking-[-0.03em] sm:text-[48px]">
              Fundação visual
            </h1>
            <p className="text-[16px] leading-[1.6] text-fg-2">
              Tokens e componentes da identidade Liquid Glass. Cada valor aqui é o que as telas do canvas
              usam, pronto para virar variáveis CSS ou o tema do Tailwind.
            </p>
          </div>
          <Pane as="div" className="gap-0! px-4! py-1.5!">
            <Switch
              checked={reducedTransparency}
              onCheckedChange={setReducedTransparency}
              label="Simular transparência reduzida"
            />
            <Switch
              checked={reducedMotion}
              onCheckedChange={setReducedMotion}
              label="Simular movimento reduzido"
            />
          </Pane>
        </header>

        <Section title="Cores" className="gap-6!">
          {colorGroups.map((group) => (
            <div key={group.title} className="flex flex-wrap gap-x-6 gap-y-4 border-t border-divider pt-5">
              <div className="flex flex-[0_1_200px] flex-col gap-1.5">
                <h3 className="text-[14px] font-semibold">{group.title}</h3>
                <p className="text-[12.5px] leading-normal text-fg-3">{group.note}</p>
              </div>
              <div className="grid flex-[999_1_600px] grid-cols-[repeat(auto-fill,minmax(176px,1fr))] gap-3">
                {group.items.map((item) => (
                  <Swatch key={item.token} item={item} />
                ))}
              </div>
            </div>
          ))}
        </Section>

        <Section
          title="Tipografia"
          className="gap-1.5"
          aside={
            <span className="text-[13px] text-fg-2">
              Manrope para títulos e números · Inter para a interface · números sempre tabulares
            </span>
          }
        >
          <div className="pt-3">
            {typeScale.map((row) => (
              <div
                key={row.role}
                className="flex flex-wrap items-center gap-x-6 gap-y-4 border-t border-divider py-3.5"
              >
                <span className="flex-[0_0_150px] text-[12.5px] font-semibold text-fg-2">{row.role}</span>
                <span className={cn('min-w-0 flex-[999_1_420px] tabular', row.className)}>{row.sample}</span>
                <span className="flex-[0_1_300px] font-mono text-[11.5px] text-fg-3">{row.spec}</span>
              </div>
            ))}
          </div>
        </Section>

        <div className="flex flex-wrap items-stretch gap-5">
          <Section title="Raios" className="flex-[1_1_360px] gap-[18px]!">
            <div className="grid grid-cols-4 gap-3.5">
              {radii.map((r) => (
                <div key={r.value} className="flex flex-col items-start gap-2">
                  <div
                    className={cn(
                      'size-14 bg-accent/16 inset-ring-[1.5px] inset-ring-accent/60',
                      r.className,
                    )}
                  />
                  <span className="font-mono text-[12px] text-fg-1">{r.value}</span>
                  <span className="text-[11.5px] leading-[1.4] text-fg-3">{r.use}</span>
                </div>
              ))}
            </div>
          </Section>

          <Section title="Espaçamento" className="flex-[1_1_360px] gap-3.5!">
            {spacing.map((s) => (
              <div key={s.value} className="flex items-center gap-3.5">
                <span className="w-10 font-mono text-[12px] text-fg-1">{s.value}px</span>
                <span
                  aria-hidden="true"
                  className="h-2.5 rounded-[4px] bg-linear-to-r from-accent to-violet"
                  style={{ width: s.value * 4 }}
                />
                <span className="text-[12px] text-fg-3">{s.use}</span>
              </div>
            ))}
          </Section>

          <Section title="Vidro e luz" className="flex-[1.4_1_440px] gap-3.5!">
            <pre className="m-0 rounded-card border border-line bg-bg/60 px-[18px] py-4 font-mono text-[12px] leading-[1.65] whitespace-pre-wrap text-code">
              {glassCss}
            </pre>
            <p className="text-[12.5px] leading-[1.55] text-fg-2">
              Luz ambiente: até cinco orbes por tela, em azul, roxo, ciano e magenta, com{' '}
              <span className="font-mono text-fg-1">radial-gradient</span>, desfoque de 80px e 50% de
              opacidade, sempre atrás do conteúdo. Brilho só no que está ativo: a linha do gráfico, o item de
              menu atual, o próximo evento.
            </p>
          </Section>
        </div>

        <Section title="Componentes" className="gap-[22px]!">
          <Row label="Botões">
            <Button>Primário</Button>
            <Button variant="glass">Vidro</Button>
            <Button variant="outline">Contorno</Button>
            <Button variant="text">Texto</Button>
            <Button variant="icon" aria-label="Buscar">
              <IconSearch />
            </Button>
            <Button variant="danger">Excluir</Button>
          </Row>

          <Row label="Campos" align="start">
            <Input label="Padrão" placeholder="Título da tarefa" className="w-60" />
            <Input label="Em foco" defaultValue="Revisar proposta" data-state="focus" className="w-60" />
            <Input label="Com erro" error="Dê um título para a tarefa" className="w-60" />
          </Row>

          <Row label="Seleção">
            <Segmented aria-label="Período" options={ranges} value={range} onChange={setRange} />
            <Checkbox label="Marcada" defaultChecked />
            <Checkbox label="Desmarcada" />
            <Switch
              checked={switchOn}
              onCheckedChange={setSwitchOn}
              label={switchOn ? 'Interruptor ligado' : 'Interruptor desligado'}
            />
            <Chip dot="var(--ws-pessoal)" pressed={chipOn} onClick={() => setChipOn((v) => !v)}>
              Filtro de espaço
            </Chip>
          </Row>

          <Row label="Indicadores">
            <StatusPill tone="success" symbol="●">
              Em execução
            </StatusPill>
            <StatusPill tone="review">Em revisão</StatusPill>
            <StatusPill tone="danger" symbol="!">
              Atrasada
            </StatusPill>
            <StatusPill tone="warning" symbol="↑">
              Alta
            </StatusPill>
            <StatusPill tone="neutral" symbol="→">
              Média
            </StatusPill>
            <StatusPill tone="done" symbol="✓">
              Feita
            </StatusPill>
            <Tag tone="magenta">Design</Tag>
            <Tag tone="blue">Frontend</Tag>
            <Tag tone="violet">Backend</Tag>
            <Tag tone="cyan">PWA</Tag>
            <Kbd>⌘ K</Kbd>
            <ProgressBar value={62} label="Progresso de exemplo" className="w-[140px]" />
          </Row>

          <Row label="Navegação">
            <NavItem to="/" end icon={<IconTasks />} className="w-[244px]">
              Item padrão
            </NavItem>
            <NavItem to="/design" end icon={<IconDashboard />} className="w-[244px]">
              Item ativo
            </NavItem>
            <SyncIndicator status="synced" />
          </Row>
        </Section>

        <Section title="Estados de dados" className="gap-[22px]!">
          <p className="-mt-2 text-[13px] text-fg-2">
            Do artboard Estados (01 a 03): todo bloco que carrega dados tem esqueleto, vazio e erro.
          </p>
          <div className="grid gap-6 md:grid-cols-3">
            <Pane className="min-h-[250px]">
              <div className="flex items-baseline gap-2.5">
                <h3 className="font-display text-widget">Foco de hoje</h3>
                <span className="text-caption text-fg-3">0 tarefas</span>
              </div>
              <EmptyState
                title="Nada pendente pra hoje"
                description="Puxe algo da semana ou aproveite o tempo livre."
                actions={
                  <>
                    <Button size="sm">Adicionar tarefa</Button>
                    <Button size="sm" variant="glass">
                      Ver a semana
                    </Button>
                  </>
                }
              />
            </Pane>

            <LoadingCard title="Finanças pessoais" />

            {errorDemo === 'loading' ? (
              <LoadingCard title="Finanças pessoais" />
            ) : (
              <Pane className="min-h-[250px]">
                <h3 className="font-display text-widget">Finanças pessoais</h3>
                <ErrorState
                  title="Não deu pra carregar suas finanças"
                  description="A conexão caiu no meio do caminho. Seus dados estão seguros."
                  onRetry={retryDemo}
                  secondaryAction={
                    <Button size="sm" variant="text">
                      Ver detalhes
                    </Button>
                  }
                />
              </Pane>
            )}
          </div>
        </Section>

        <div className="flex flex-wrap items-stretch gap-5">
          <Section title="Movimento" className="flex-[1_1_480px] gap-2.5!">
            <div className="pt-1.5">
              {motion.map((m) => (
                <div
                  key={m.key}
                  className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1 border-t border-divider py-2.5"
                >
                  <span className="flex-[0_0_170px] text-[13px] font-semibold">{m.key}</span>
                  <span className="flex-[0_0_96px] font-mono text-[12px] text-fg-1">{m.value}</span>
                  <span className="min-w-[200px] flex-1 text-[12.5px] text-fg-3">{m.use}</span>
                </div>
              ))}
            </div>
          </Section>

          <Section title="Acessibilidade" className="flex-[1_1_480px] gap-2.5!">
            <div className="pt-1.5">
              {a11y.map((a) => (
                <div key={a.key} className="flex gap-3 border-t border-divider py-2.5 text-ui leading-normal">
                  <span aria-hidden="true" className="shrink-0 font-bold text-success">
                    ✓
                  </span>
                  <span>
                    <span className="font-semibold">{a.key}</span>
                    <span className="text-fg-2"> {a.value}</span>
                  </span>
                </div>
              ))}
            </div>
          </Section>
        </div>
      </main>
    </div>
  )
}

function LoadingCard({ title }: { title: string }) {
  return (
    <Pane aria-busy="true" aria-label={`Carregando ${title.toLowerCase()}`} className="min-h-[250px]">
      <div className="flex items-baseline gap-2.5">
        <h3 className="font-display text-widget">{title}</h3>
        <span className="text-caption text-fg-3">Carregando…</span>
      </div>
      <Skeleton className="h-[26px] w-[120px]" />
      <div aria-hidden="true" className="flex min-h-[90px] flex-1 items-end gap-2.5">
        {[40, 65, 50, 85, 60, 72, 45].map((h, i) => (
          <Skeleton key={i} className="flex-1 rounded-[6px]" style={{ height: `${h}%` }} />
        ))}
      </div>
      <div aria-hidden="true" className="flex gap-3">
        <Skeleton className="h-2.5 w-[90px] rounded-[5px]" />
        <Skeleton className="h-2.5 w-[70px] rounded-[5px]" />
      </div>
    </Pane>
  )
}
