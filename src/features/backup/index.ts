export { BackupPane } from './components/BackupPane'
export { BackupReminder } from './components/BackupReminder'
export { forgetCopy } from './store'
/** Quem não vai restaurar não baixa esta tela. */
export const loadRestorePage = () => import('./components/RestorePage')
