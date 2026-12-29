/** Sai do app para outro site (ex.: o consentimento do Google). Isolado para os testes. */
export function goTo(url: string): void {
  window.location.assign(url)
}

/** O clique que o navegador manda depois de arrastar não abre o que foi arrastado. */
export function swallowClick() {
  const stop = (event: MouseEvent) => {
    event.stopPropagation()
    event.preventDefault()
  }
  window.addEventListener('click', stop, { capture: true, once: true })
  window.setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 60)
}

/** O mesmo, mandando um formulário: alguns sites só recebem um pedido grande assim. */
export function postTo(url: string, fields: Record<string, string>): void {
  const form = document.createElement('form')
  form.method = 'post'
  form.action = url
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = name
    input.value = value
    form.append(input)
  }
  document.body.append(form)
  form.submit()
}
