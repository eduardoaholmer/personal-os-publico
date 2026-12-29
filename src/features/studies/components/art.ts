import banco from '../img/banco.svg'
import blocos from '../img/blocos.svg'
import fone from '../img/fone.svg'
import livros from '../img/livros.svg'
import { type CourseArt } from '../types'

/** As figuras que um curso pode ter. O nome vale para quem ouve a tela ao escolher. */
export const ARTS: Record<CourseArt, { src: string; label: string }> = {
  livros: { src: livros, label: 'Livros' },
  blocos: { src: blocos, label: 'Blocos de código' },
  fone: { src: fone, label: 'Fone' },
  banco: { src: banco, label: 'Banco de dados' },
}
