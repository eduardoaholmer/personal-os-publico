/**
 * O registro do app na conta da pessoa: o GitHub mostra isto pronto, e ela só confirma. Todas as
 * permissões são de leitura.
 */
export function manifestOf(id: string, { appUrl, functionsUrl }: { appUrl: string; functionsUrl: string }) {
  const own = `${functionsUrl}/github`
  return {
    // O nome é único no GitHub inteiro.
    name: `Personal OS ${id.slice(0, 6)}`,
    url: appUrl,
    description: 'Mostra no Personal OS o que está no ar e o que falta publicar. Só lê.',
    // Só pode ser instalado na conta de quem registrou.
    public: false,
    redirect_url: `${own}/registered`,
    setup_url: `${own}/installed/${id}`,
    setup_on_update: true,
    // No computador de quem desenvolve o GitHub não chega: lá a tela lê sozinha.
    hook_attributes: { url: `${own}/webhook/${id}`, active: functionsUrl.startsWith('https://') },
    default_permissions: {
      metadata: 'read',
      contents: 'read',
      pull_requests: 'read',
      checks: 'read',
      statuses: 'read',
      deployments: 'read',
    },
    default_events: ['push', 'pull_request', 'check_run', 'status', 'deployment', 'deployment_status'],
  }
}

export const REGISTER_URL = 'https://github.com/settings/apps/new'
/** Onde a pessoa escolhe os repositórios; com o app já instalado, o GitHub abre a escolha atual. */
export const installUrl = (slug: string, state: string) =>
  `https://github.com/apps/${encodeURIComponent(slug)}/installations/new?state=${encodeURIComponent(state)}`
