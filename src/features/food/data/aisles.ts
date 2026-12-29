/** O que tempera e quase não soma: entra na lista sem deixar a conta incompleta. */
export const NO_COUNT =
  'agua|sal|sal grosso|pimenta|pimenta reino|oregano|louro|cominho|colorau|paprica|curcuma|acafrao|canela|noz moscada|vinagre|alecrim|tomilho|fermento|gelo|coentro|adocante'

/** Corredores do mercado, na ordem em que a lista aparece. */
export const AISLES = [
  'Hortifruti',
  'Padaria',
  'Frios e carnes',
  'Congelados',
  'Mercearia',
  'Bebidas',
  'Casa e limpeza',
  'Outros',
] as const
export type Aisle = (typeof AISLES)[number]

/** Corredor de cada categoria da TACO, na ordem do arquivo. */
export const CATEGORY_AISLE: Aisle[] = [
  'Mercearia', // cereais
  'Hortifruti', // verduras
  'Hortifruti', // frutas
  'Mercearia', // óleos
  'Frios e carnes', // peixes
  'Frios e carnes', // carnes
  'Frios e carnes', // leite e derivados
  'Bebidas',
  'Mercearia', // ovos
  'Mercearia', // açúcares
  'Mercearia', // miscelâneas
  'Mercearia', // industrializados
  'Outros', // pratos prontos
  'Mercearia', // feijões
  'Mercearia', // nozes
]

/**
 * Exceções da categoria e coisas que não estão na tabela: palavras no começo do nome e, depois,
 * em qualquer lugar dele. Sem acento e no singular.
 */
export const AISLE_WORDS: Array<[aisle: Aisle, start: string, anywhere?: string]> = [
  ['Congelados', 'sorvete|picole|nuggets|gelo|acai|lasanha pronta', 'polpa|congelado|congelada'],
  [
    'Casa e limpeza',
    'papel|guardanapo|detergente|sabao|sabonete|amaciante|desinfetante|esponja|alvejante|agua sanitaria|saco|shampoo|xampu|condicionador|pasta dente|escova|fralda|absorvente|racao|pilha|lampada|filtro|vela|fosforo',
  ],
  ['Padaria', 'pao|bolo|torrada|croissant|broa|panetone|bisnaga'],
  ['Hortifruti', 'fruta|verdura|legume|cogumelo|gengibre|hortela|coentro|cheiro verde|alecrim|tomilho'],
  [
    'Frios e carnes',
    'manteiga|margarina|queijo|iogurte|carne|frango|peixe|file|bacon|salsicha|kefir|coalhada',
  ],
  [
    'Mercearia',
    'farinha|farofa|polvilho|fecula|tapioca|goma|molho|extrato|pure|palmito|leite|creme|caldo|doce|goiabada|biscoito|bolacha|granola|cafe|cha|sal|pimenta|oregano|louro|cominho|vinagre|tempero|fermento|macarrao|massa|arroz|feijao|grao|azeite|oleo|acucar|adocante|mostarda|ketchup|geleia|pasta|whey|proteina|milho',
    'lata|conserva|enlatado|enlatada|calda|chip',
  ],
  ['Bebidas', 'suco|agua|vinho|cerveja|refrigerante|energetico'],
]

/** O grupo de cada categoria da TACO, na mesma ordem. Nulo: tem de tudo ali, e quem decide é o nome. */
export const CATEGORY_GROUP = [
  'grain', // cereais
  'veg', // verduras
  'veg', // frutas
  'other', // óleos
  'meat', // peixes
  'meat', // carnes
  'meat', // leite e derivados
  'other', // bebidas
  'meat', // ovos
  'other', // açúcares
  null, // miscelâneas
  null, // industrializados
  null, // pratos prontos
  'grain', // feijões
  'other', // nozes
] as const

/** Para o que não está na tabela: palavras em qualquer lugar do nome, sem acento e no singular. */
export const GROUP_WORDS = [
  ['other', 'manteiga|margarina|sorvete|creme leite|doce leite|leite coco'],
  [
    'meat',
    'ovo|omelete|leite|queijo|mussarela|iogurte|kefir|coalhada|requeijao|whey|carne|bife|frango|peixe|file|atum|sardinha|salmao|tilapia|camarao|peru|presunto|linguica|salsicha|bacon|hamburguer',
  ],
  [
    'grain',
    'arroz|feijao|lentilha|ervilha|grao bico|soja|pao|torrada|macarrao|massa|nhoque|lasanha|aveia|granola|cereal|farinha|farofa|fuba|cuscuz|tapioca|polvilho|quinoa|milho|pipoca|biscoito|bolacha|bolo|pizza|wrap|tortilha',
  ],
  ['veg', 'salada|legume|verdura|fruta|vinagrete|folha'],
] as const
