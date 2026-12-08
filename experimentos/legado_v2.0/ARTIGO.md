# Branch artigo

Esta branch guarda os experimentos E1 a E4 do resumo expandido. Eles não fazem parte do site publicado.

```bash
npm install
npm run experimentos                  # E1 a E4, configuração do artigo
npm run experimentos -- --so E1,E4    # apenas alguns
npm run experimentos -- --rapido      # configuração reduzida, para conferir
```

Os resultados vão para `resultados/<data e hora>/`: um CSV por tabela, `metadados.json` (versão, datas, parâmetros, sementes e resultado de Ziegler-Nichols) e `resultados.json`.

Os experimentos usam v_base = 1,0 m/s e os parâmetros padrão do robô desta branch. Antes de gerar os dados finais do artigo, atualize esta branch a partir de `develop` (`git merge develop`) para usar o simulador mais recente.
