import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { Button } from './Button'
import { Chip } from './Chip'
import { Input } from './Input'
import { ProgressBar } from './ProgressBar'
import { Segmented } from './Segmented'
import { Switch } from './Switch'

describe('Button', () => {
  it('é type="button" por padrão, para não enviar formulários sem querer', () => {
    render(<Button>Salvar</Button>)
    expect(screen.getByRole('button', { name: 'Salvar' })).toHaveAttribute('type', 'button')
  })

  it('botão só com ícone expõe o nome acessível', () => {
    render(
      <Button variant="icon" aria-label="Buscar">
        <svg aria-hidden="true" />
      </Button>,
    )
    expect(screen.getByRole('button', { name: 'Buscar' })).toBeInTheDocument()
  })

  it('desabilitado não dispara o clique', async () => {
    const onClick = vi.fn()
    render(
      <Button disabled onClick={onClick}>
        Excluir
      </Button>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Excluir' }))
    expect(onClick).not.toHaveBeenCalled()
  })
})

describe('Input', () => {
  it('liga o rótulo ao campo', () => {
    render(<Input label="Título" />)
    expect(screen.getByLabelText('Título')).toBeInTheDocument()
  })

  it('com erro marca aria-invalid e descreve o campo com a mensagem', () => {
    render(<Input label="Título" error="Dê um título para a tarefa" />)
    const input = screen.getByLabelText('Título')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription(/Dê um título para a tarefa/)
    expect(screen.getByText('Dê um título para a tarefa').parentElement).toHaveTextContent('! Dê um título')
  })
})

function SegmentedHarness() {
  const [value, setValue] = useState<'dia' | 'semana' | 'mes'>('semana')
  return (
    <Segmented
      aria-label="Período"
      value={value}
      onChange={setValue}
      options={[
        { value: 'dia', label: 'Dia' },
        { value: 'semana', label: 'Semana' },
        { value: 'mes', label: 'Mês' },
      ]}
    />
  )
}

describe('Segmented', () => {
  it('só o item escolhido entra no Tab', () => {
    render(<SegmentedHarness />)
    expect(screen.getByRole('radio', { name: 'Semana' })).toHaveAttribute('tabindex', '0')
    expect(screen.getByRole('radio', { name: 'Dia' })).toHaveAttribute('tabindex', '-1')
  })

  it('setas trocam a escolha e o foco, dando a volta nas pontas', async () => {
    const user = userEvent.setup()
    render(<SegmentedHarness />)
    await user.tab()
    expect(screen.getByRole('radio', { name: 'Semana' })).toHaveFocus()

    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: 'Mês' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Mês' })).toHaveFocus()

    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: 'Dia' })).toBeChecked()

    await user.keyboard('{End}')
    expect(screen.getByRole('radio', { name: 'Mês' })).toBeChecked()
  })
})

function SwitchHarness() {
  const [on, setOn] = useState(false)
  return <Switch checked={on} onCheckedChange={setOn} label="Notificações" />
}

describe('Switch', () => {
  it('alterna com clique e com espaço', async () => {
    const user = userEvent.setup()
    render(<SwitchHarness />)
    const sw = screen.getByRole('switch', { name: 'Notificações' })
    expect(sw).not.toBeChecked()

    await user.click(sw)
    expect(sw).toBeChecked()

    await user.keyboard(' ')
    expect(sw).not.toBeChecked()
  })
})

describe('Chip', () => {
  it('chip de filtro informa se está ligado', () => {
    render(<Chip pressed>Pessoal</Chip>)
    expect(screen.getByRole('button', { name: 'Pessoal' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('chip removível chama onRemove pelo botão ×', async () => {
    const onRemove = vi.fn()
    render(
      <Chip onRemove={onRemove} removeLabel="Remover data">
        Amanhã · 10:00
      </Chip>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Remover data' }))
    expect(onRemove).toHaveBeenCalledOnce()
  })
})

describe('ProgressBar', () => {
  it('limita o valor entre 0 e 100', () => {
    const { rerender } = render(<ProgressBar value={140} label="Progresso" />)
    expect(screen.getByRole('progressbar', { name: 'Progresso' })).toHaveAttribute('aria-valuenow', '100')
    rerender(<ProgressBar value={-5} label="Progresso" />)
    expect(screen.getByRole('progressbar', { name: 'Progresso' })).toHaveAttribute('aria-valuenow', '0')
    rerender(<ProgressBar value={Number.NaN} label="Progresso" />)
    expect(screen.getByRole('progressbar', { name: 'Progresso' })).toHaveAttribute('aria-valuenow', '0')
  })
})
