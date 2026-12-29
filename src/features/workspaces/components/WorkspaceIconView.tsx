import { IconStar, type IconProps } from '@/components/ui'

import { workspaceIcons } from '../appearance'
import { type WorkspaceIcon } from '../types'

export function WorkspaceIconView({ icon, ...props }: { icon: string | null } & IconProps) {
  const Icon = workspaceIcons[(icon ?? 'star') as WorkspaceIcon] ?? IconStar
  return <Icon {...props} />
}
