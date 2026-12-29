import { createBrowserRouter, type RouteObject } from 'react-router'

import { AuthorizePage } from '@/features/assistant'
import { AuthCallbackPage, LoginPage, RequireAuth } from '@/features/auth'
import { CalendarPage } from '@/features/calendar'
import { loadFoodPage } from '@/features/food'
import { HabitsPage } from '@/features/habits'
import { loadIdeasPage } from '@/features/ideas'
import { loadLibraryPage } from '@/features/library'
import { NotesPage } from '@/features/notes'
import { ProjectPage, ProjectsPage } from '@/features/projects'
import { ReviewPage } from '@/features/review'
import { loadStudiesPage, loadStudySession } from '@/features/studies'
import { loadTrashPage } from '@/features/trash'
import { loadRestorePage } from '@/features/backup'
import { SessionPage, WorkoutsPage } from '@/features/workouts'

import { NotFoundPage } from './NotFoundPage'
import { DashboardPage } from './pages/DashboardPage'
import { MorePage } from './pages/MorePage'
import { PreferencesRoute } from './pages/PreferencesRoute'
import { SharePage } from './pages/SharePage'
import { TasksRoute } from './pages/TasksRoute'
import { WorkspacesRoute } from './pages/WorkspacesRoute'
import { RouteErrorPage } from './RouteErrorPage'
import { AppShell } from './shell/AppShell'
import { FocusShell } from './shell/FocusShell'

export const routes: RouteObject[] = [
  {
    path: '/',
    errorElement: <RouteErrorPage />,
    children: [
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppShell />,
            children: [
              { index: true, element: <DashboardPage /> },
              { path: 'tarefas', element: <TasksRoute /> },
              { path: 'compartilhar', element: <SharePage /> },
              { path: 'agenda', element: <CalendarPage /> },
              { path: 'projetos', element: <ProjectsPage /> },
              { path: 'projetos/:projectId', element: <ProjectPage /> },
              { path: 'anotacoes/:noteId?', element: <NotesPage /> },
              { path: 'habitos', element: <HabitsPage /> },
              // Carregada só quando aberta: o gráfico e as ilustrações pesam.
              {
                path: 'financas',
                lazy: async () => ({ Component: (await import('@/features/finance')).FinancePage }),
              },
              {
                path: 'alimentacao',
                lazy: async () => ({ Component: (await loadFoodPage()).FoodPage }),
              },
              {
                path: 'estudos',
                lazy: async () => ({ Component: (await loadStudiesPage()).StudiesPage }),
              },
              {
                path: 'estudos/andamento',
                lazy: async () => ({ Component: (await loadStudySession()).StudyPage }),
              },
              {
                path: 'biblioteca',
                lazy: async () => ({ Component: (await loadLibraryPage()).LibraryPage }),
              },
              {
                path: 'ideias',
                lazy: async () => ({ Component: (await loadIdeasPage()).IdeasPage }),
              },
              { path: 'treinos', element: <WorkoutsPage /> },
              { path: 'revisao', element: <ReviewPage /> },
              { path: 'espacos', element: <WorkspacesRoute /> },
              {
                path: 'lixeira',
                lazy: async () => ({ Component: (await loadTrashPage()).TrashPage }),
              },
              { path: 'preferencias', element: <PreferencesRoute /> },
              {
                path: 'preferencias/restaurar',
                lazy: async () => ({ Component: (await loadRestorePage()).RestorePage }),
              },
              { path: 'mais', element: <MorePage /> },
            ],
          },
          {
            element: <FocusShell />,
            children: [{ path: 'treinos/andamento', element: <SessionPage /> }],
          },
          // Para onde o Supabase manda quem está conectando o Claude.
          { path: 'autorizar', element: <AuthorizePage /> },
        ],
      },
      { path: 'entrar', element: <LoginPage /> },
      { path: 'auth/callback', element: <AuthCallbackPage /> },
      // Aberta: a tela de acesso do Google aponta para ela.
      {
        path: 'privacidade',
        lazy: async () => ({ Component: (await import('./pages/PrivacyPage')).PrivacyPage }),
      },
      // Referência visual da Etapa 0: aberta, sem dados, carregada só quando aberta.
      {
        path: 'design',
        lazy: async () => ({ Component: (await import('./design/DesignPage')).DesignPage }),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]

export const router = createBrowserRouter(routes)
