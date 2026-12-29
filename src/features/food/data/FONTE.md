# De onde vêm os números

- **Valores por 100 g:** TACO, Tabela Brasileira de Composição de Alimentos, 4ª ed. revisada e ampliada (NEPA/UNICAMP, 2011). A publicação permite a reprodução total ou parcial, desde que a fonte seja citada. A tela cita.
- **Medidas caseiras:** IBGE, Pesquisa de Orçamentos Familiares 2008-2009, Tabela de Medidas Referidas para os Alimentos Consumidos no Brasil. O casamento entre os alimentos da TACO e as medidas do IBGE é do projeto [taco-br-mcp](https://www.npmjs.com/package/taco-br-mcp) (MIT). Os gramas são os do IBGE.

`taco.json` guarda cada alimento como `[número na TACO, nome, categoria, kcal, proteína, carboidrato, gordura, medidas]`, com as medidas em pares `unidade, gramas`.

O que mudou em relação à tabela publicada:

- os nomes perderam notas de rodapé e porcentagens ("Café, infusão 10%" virou "Café, infusão") e ganharam a grafia atual ("Linguiça");
- óleos e aguardente, sem proteína e carboidrato na tabela, ficam com zero;
- alimento sem calorias na tabela, como o leite integral, continua sem valor: é "sem conta", nunca zero;
- a medida "porção", que cita o Guia Alimentar, ficou de fora.
