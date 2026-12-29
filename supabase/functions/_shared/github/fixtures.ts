import { type CheckNode, type RepoNode } from './query.ts'

/** Um repositório de mentira para os testes, com o que o GitHub devolveria. Datas em 27/12/2026, UTC. */
export const at = (time: string, day = 27) => `2026-12-${String(day).padStart(2, '0')}T${time}:00Z`

export const commit = (oid: string, time: string, parents: string[], day?: number) => ({
  oid,
  messageHeadline: `Muda ${oid}`,
  committedDate: at(time, day),
  additions: 10,
  deletions: 2,
  parents: { nodes: parents.map((parent) => ({ oid: parent })) },
})

export const deployment = (
  id: number,
  commitOid: string,
  created: string,
  statuses: [state: string, time: string][],
  environment = 'Production',
) => ({
  databaseId: id,
  environment,
  createdAt: at(created),
  commitOid,
  statuses: {
    nodes: statuses.map(([state, time]) => ({
      state,
      createdAt: at(time),
      logUrl: `https://log.test/${id}`,
      environmentUrl: `https://site-${id}.test`,
    })),
  },
})

export const run = (name: string, conclusion: string | null, time = '12:00'): CheckNode => ({
  __typename: 'CheckRun',
  name,
  status: conclusion ? 'COMPLETED' : 'IN_PROGRESS',
  conclusion,
  startedAt: at(time),
  completedAt: conclusion ? at(time) : null,
})

export const pull = (
  number: number,
  checks: CheckNode[],
  more: { isDraft?: boolean; mergeable?: string } = {},
) => ({
  number,
  title: `PR ${number}`,
  isDraft: false,
  mergeable: 'MERGEABLE',
  createdAt: at('08:00'),
  changedFiles: 6,
  commits: {
    totalCount: 4,
    nodes: [
      {
        commit: {
          committedDate: at('10:00'),
          statusCheckRollup: checks.length ? { contexts: { nodes: checks } } : null,
        },
      },
    ],
  },
  ...more,
})

type Commits = ReturnType<typeof commit>[]
type Deployments = ReturnType<typeof deployment>[]

/** `commits` do mais novo ao mais velho, como o GitHub manda. */
export const repo = (commits: Commits, deployments: Deployments, more: Partial<RepoNode> = {}): RepoNode => ({
  nameWithOwner: 'ana/loja',
  isPrivate: true,
  homepageUrl: null,
  defaultBranchRef: commits[0]
    ? { name: 'main', target: { oid: commits[0].oid, history: { nodes: commits } } }
    : null,
  recent: { nodes: deployments.map(({ environment }) => ({ environment })) },
  deployments: { nodes: deployments },
  open: { nodes: [] },
  merged: { nodes: [] },
  ...more,
})
