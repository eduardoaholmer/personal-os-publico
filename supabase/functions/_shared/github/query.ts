/**
 * Tudo o que a aba Código mostra, numa ida só. Títulos, datas, contagens e resultados: nenhum campo aqui
 * traz o conteúdo de um arquivo nem o texto de um PR.
 */
export const REPO_QUERY = `query Repo($id: ID!, $places: [String!]!) {
  node(id: $id) {
    ... on Repository {
      nameWithOwner
      isPrivate
      homepageUrl
      defaultBranchRef {
        name
        target {
          ... on Commit {
            oid
            history(first: 100) {
              nodes {
                oid
                messageHeadline
                committedDate
                additions
                deletions
                parents(first: 3) { nodes { oid } }
              }
            }
          }
        }
      }
      recent: deployments(first: 60, orderBy: { field: CREATED_AT, direction: DESC }) {
        nodes { environment }
      }
      deployments(first: 30, environments: $places, orderBy: { field: CREATED_AT, direction: DESC }) {
        nodes {
          databaseId
          environment
          createdAt
          commitOid
          statuses(first: 10) { nodes { state createdAt logUrl environmentUrl } }
        }
      }
      open: pullRequests(states: OPEN, first: 30, orderBy: { field: UPDATED_AT, direction: DESC }) {
        nodes {
          number
          title
          isDraft
          mergeable
          createdAt
          changedFiles
          commits(last: 1) {
            totalCount
            nodes {
              commit {
                committedDate
                statusCheckRollup {
                  contexts(first: 60) {
                    nodes {
                      __typename
                      ... on CheckRun { name status conclusion startedAt completedAt }
                      ... on StatusContext { context state createdAt }
                    }
                  }
                }
              }
            }
          }
        }
      }
      merged: pullRequests(states: MERGED, first: 30, orderBy: { field: UPDATED_AT, direction: DESC }) {
        nodes { number title mergedAt mergeCommit { oid } }
      }
    }
  }
}`

/** Só as datas, para a Revisão contar os commits de cada semana. */
export const TIMES_QUERY = `query Times($id: ID!, $since: GitTimestamp!, $cursor: String) {
  node(id: $id) {
    ... on Repository {
      defaultBranchRef {
        target {
          ... on Commit {
            history(first: 100, since: $since, after: $cursor) {
              nodes { committedDate parents { totalCount } }
              pageInfo { hasNextPage endCursor }
            }
          }
        }
      }
    }
  }
}`

export type List<T> = { nodes: (T | null)[] | null } | null

export type CommitNode = {
  oid: string
  messageHeadline: string
  committedDate: string
  additions: number
  deletions: number
  parents: List<{ oid: string }>
}

/** Juntar um PR cria um commit que repete as linhas dele: não conta como trabalho novo. */
export const isMerge = (commit: CommitNode) => listOf(commit.parents).length > 1

export type StatusNode = {
  state: string
  createdAt: string
  logUrl: string | null
  environmentUrl: string | null
}

export type DeploymentNode = {
  databaseId: number | null
  environment: string | null
  createdAt: string
  commitOid: string
  statuses: List<StatusNode>
}

export type CheckNode =
  | {
      __typename: 'CheckRun'
      name: string
      status: string
      conclusion: string | null
      startedAt: string | null
      completedAt: string | null
    }
  | { __typename: 'StatusContext'; context: string; state: string; createdAt: string }

export type PullNode = {
  number: number
  title: string
  isDraft: boolean
  /** O GitHub calcula aos poucos: enquanto não sabe, responde UNKNOWN. */
  mergeable: string
  createdAt: string
  changedFiles: number
  commits: {
    totalCount: number
    nodes:
      | ({
          commit: { committedDate: string; statusCheckRollup: { contexts: List<CheckNode> } | null }
        } | null)[]
      | null
  }
}

export type MergedNode = {
  number: number
  title: string
  mergedAt: string | null
  mergeCommit: { oid: string } | null
}

export type RepoNode = {
  nameWithOwner: string
  isPrivate: boolean
  homepageUrl: string | null
  /** Nulo num repositório vazio. */
  defaultBranchRef: { name: string; target: { oid: string; history: List<CommitNode> } | null } | null
  recent: List<{ environment: string | null }>
  deployments: List<DeploymentNode>
  open: List<PullNode>
  merged: List<MergedNode>
}

export const listOf = <T>(list: List<T> | undefined): T[] =>
  (list?.nodes ?? []).filter((one): one is Awaited<T> & {} => one !== null)
