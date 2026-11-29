# Simulador - Seguidor de Linha

Simulador 3D de um robô seguidor de linha controlado por PID, feito para o ensino de controle clássico (até o PID, no nível de um primeiro curso). O ganho pode ser sintonizado de três formas: manualmente, pelo segundo método de Ziegler-Nichols e por um algoritmo genético. O site é estático e roda no navegador, sem instalação, sem contas e sem rastreamento.

O simulador também gera os dados de um artigo: as simulações usam sementes fixas, nenhum resultado é embutido no código e todo experimento pode ser refeito por script.

## Como rodar

Requisitos: Node.js 20 ou mais recente.

```bash
npm install
npm run dev
```

Abra o endereço mostrado no terminal (por padrão `http://localhost:5173/simulador-seguidor/`). A interface foi pensada para computador; em telas com menos de cerca de 1300 px de largura o painel lateral fica apertado.

Outros comandos:

```bash
npm test               # testes (Vitest), com saída aprovado ou reprovado por item
npm run build          # verificação de tipos e site estático em dist/
npm run preview        # serve a pasta dist/
npm run experimentos   # experimentos E1 a E4 sem interface (ver abaixo)
npx tsx scripts/projetar-pistas.ts   # regenera e valida os arquivos de pista
```

Atalhos na página: barra de espaço inicia ou pausa, R reinicia, Ctrl+Z desfaz a última alteração de parâmetro.

## Como publicar

O workflow `.github/workflows/pages.yml` roda os testes, gera o site e publica no GitHub Pages a cada envio para `main`.

1. No GitHub, em Settings, Pages, escolha "GitHub Actions" como origem.
2. A opção `base` em `vite.config.ts` precisa ter o nome do repositório (`/simulador-seguidor/`). Se o repositório mudar de nome, mude também essa linha.
3. Envie `main` (ou rode o workflow manualmente em Actions).

### Fluxo de trabalho no repositório

- Commits no padrão Conventional Commits, sem coautoria.
- Gitflow: o trabalho acontece em `feature/*` a partir de `develop`; versões saem por `release/x.y.z`, que é mesclado em `main` com etiqueta `vx.y.z` e de volta em `develop`.
- Versionamento semântico; o histórico está em `CHANGELOG.md`.
- `main` deve ser protegida no GitHub (Settings, Branches, regra para `main` exigindo pull request e o workflow aprovado). Essa configuração é feita no site do GitHub, não no código.

## O que o simulador faz

| Aba | Conteúdo |
| --- | --- |
| Pilotar | Kp, Ki, Kd, velocidade base, T, d, ruído, saturação e zona morta; leituras dos 8 sensores; gráficos de e(t) e das parcelas P, I e D; métricas e tempos de volta; CSV da série temporal. |
| Ziegler-Nichols | Busca automática do ganho crítico (cada ensaio animado), modo guiado passo a passo, tabela do segundo método com botão aplicar e aviso quando L < tau_m v. |
| Algoritmo genético | Faixa de busca sugerida pelo Ziegler-Nichols, população aleatória ou semeada, aptidão com controle rápido ou suave, robôs semitransparentes na pista, convergência, dispersão Kp x Kd, modo rápido e CSV. |
| Desafios | Volta sem sair, menor tempo (recorde local) e sequência só P, P + D, PID completo. |
| Robô | Geometria, motores e sensores; condição de Routh e ganho equivalente do modelo linearizado. |
| Histórico | Todas as voltas da aba Pilotar com origem dos ganhos; CSV e apagar. |
| Experimentos | E1 a E4 em segundo plano, com download de CSV e JSON. |

Câmeras: de cima (ortográfica, padrão), livre (arrastar para girar, rolar para aproximar) e seguindo o robô. Temas de pista: linha preta em fundo claro ou linha branca em fundo preto. Ao fim da volta o robô para ou repete em loop.

## Modelo

- Tração diferencial: `v = (vD + vE) / 2`, `omega = (vD - vE) / b`, com b = 160 mm e rodas de 32 mm.
- Motores de primeira ordem por roda: `dv/dt = (v_cmd - v) / tau_m`, tau_m = 0,05 s, integrados de forma exata.
- Física com passo fixo de no máximo 1 ms (divisor de T), independente da taxa de quadros.
- Barra de 8 sensores a L = 100 mm do eixo (40 a 250 mm), espaçamento de 9,525 mm. Cada sensor mede a fração de um quadrado de 4 mm coberta pela linha de 19 mm; a borda da linha é suavizada por uma gaussiana de 3 mm (espalhamento óptico), o que deixa o erro quase linear com o desvio. Ruído gaussiano ajustável.
- Erro normalizado `e` em [-1, 1] pela média ponderada dos sensores (como na biblioteca QTR), positivo quando a linha está à esquerda. Com a linha perdida, `e` vale +1 ou -1 conforme o último lado visto.
- PID discreto: `u[k] = Kp e[k] + Ki T soma(e) + Kd (e[k] - e[k-1]) / T`, `vE = v_base - u`, `vD = v_base + u`, com atraso de d amostras, saturação e zona morta opcionais. Não há anti-acúmulo do integrador, de propósito.
- Volta válida: completa e sem saída. Sai da pista quando a carcaça projetada (chassi, haste e barra) deixa de cobrir qualquer parte da linha; o robô é recolocado sobre a linha e a volta fica inválida.
- Linearização (aba Robô e E4): com `e` proporcional a `y + L theta` e controle P, `tau_m s^3 + s^2 + K L s + K v = 0`, estável para todo K > 0 se e somente se L > tau_m v. O ganho crítico do Ziegler-Nichols vem da amostragem e do atraso; `src/nucleo/linear.ts` calcula o modelo amostrado com retentor de ordem zero e o teste de Jury. A conversão entre os ganhos é `K = 2 Kp / (b W)`, com W a meia largura da barra.

## Pistas

As pistas ficam em `src/pistas/*.json` como sequências de retas e arcos. Elas são geradas por `scripts/projetar-pistas.ts`, que resolve duas retas para fechar o circuito e roda o validador. O validador (`src/nucleo/validador.ts`) aplica regras baseadas em regras usuais de competições de seguidor de linha: linha de 19 mm, no máximo 60 m, raio mínimo de 100 mm, 200 mm entre trechos e até a borda, cruzamentos a 90 graus (mais ou menos 5) com 250 mm de reta antes e depois, largada em reta e circuito fechado.

| Pista | Comprimento | Características |
| --- | --- | --- |
| Fácil | cerca de 7,6 m | retas e curvas em U largas, sem cruzamento |
| Média | cerca de 22,6 m | zigue-zague, curvas em S, curvas em U e 1 cruzamento |
| Difícil | cerca de 53,4 m | curvas perto do raio mínimo, sequências de S, pentes e 2 cruzamentos |
| Sintonia | 6 m, aberta | reta; o robô parte 15 mm para o lado (usada pelo Ziegler-Nichols) |

## Estrutura do código

```
src/
  nucleo/            simulação sem interface (usada pela página, pelos Workers, testes e scripts)
    aleatorio.ts     gerador mulberry32 com semente
    parametros.ts    parâmetros e padrões do robô e do controlador
    pista.ts         geometria das pistas e consultas espaciais
    sensores.ts      barra de sensores, erro normalizado e carcaça
    pid.ts           PID discreto com atraso
    simulacao.ts     dinâmica, passo fixo, voltas, saídas e métricas
    linear.ts        modelo linearizado amostrado, Routh e Jury
    validador.ts     regras de pista
    zieglerNichols.ts  ensaios, análise da oscilação, busca de Ku e tabela
    genetico.ts      algoritmo genético e aptidão
    experimentos.ts  E1 a E4
    referencia.ts    sintonia manual de referência dos experimentos
    csv.ts, versao.ts
  pistas/            pistas em JSON
  trabalhadores/     Web Workers do AG e dos experimentos
  ui/                cena 3D, modelo do robô, gráficos, componentes e abas
scripts/             experimentos sem interface e projeto das pistas
testes/              testes Vitest
```

## Como reproduzir os experimentos

```bash
npm run experimentos                       # E1 a E4, configuração do artigo
npm run experimentos -- --so E1,E4         # apenas alguns
npm run experimentos -- --saida minha_pasta
npm run experimentos -- --rapido           # configuração reduzida, só para conferir o mecanismo
```

Os arquivos vão para `resultados/<data e hora>/`: um CSV por tabela, `metadados.json` (versão, datas, parâmetros do robô e do controlador, sementes, resultado de Ziegler-Nichols e configuração do AG) e `resultados.json`. O painel Experimentos da página roda o mesmo código em um Worker e oferece os mesmos arquivos para download.

- E1: P, PD e PID na pista média a 1,0 m/s. Ganhos de Ziegler-Nichols (P, linha PID com Ki = 0 e linha PID) e a sintonia manual de referência de `src/nucleo/referencia.ts`. Média e desvio sobre 5 sementes de ruído.
- E2: manual, Ziegler-Nichols e AG na pista média. AG com 10 sementes, faixa de 0 a 3 vezes os ganhos PID de Ziegler-Nichols, população 20, até 30 gerações, paciência 8; média e desvio entre execuções e curva de convergência.
- E3: os ganhos obtidos na pista média aplicados sem alteração nas pistas fácil e difícil.
- E4: Ku e Pu em função de T (1, 2, 5, 10 e 20 ms) e d (0 a 3), no modelo linear e no simulador, e a condição de Routh varrendo L e tau_m.

Com a configuração padrão, a execução completa leva alguns minutos em um notebook comum (a maior parte em E2).

## Testes

`npm test` cobre: pistas aprovadas no validador e violações detectadas; reprodutibilidade (simulação, AG e experimentos); linearização e Routh (T = 0,1 ms e d = 0 estável com ganhos muito altos quando L > tau_m v, divergência quando L < tau_m v); ganho crítico finito com T = 5 ms e d = 1, encontrado pelo modo automático; erro normalizado em [-1, 1] com memória do último lado; aptidão que penaliza volta incompleta e saída de pista.

## Limitações conhecidas

- Modelo cinemático: não há deslizamento das rodas, inércia do chassi, força da ventoinha nem limite de aceleração além da constante de tempo do motor.
- Os sensores são idealizados: a calibração é perfeita e o espalhamento óptico é uma gaussiana fixa.
- A velocidade base é fixa; não há controle de velocidade nas curvas.
- O critério de oscilação sustentada usa uma tolerância (5% por ciclo na razão de amplitude) e ensaios de 3 s; perto do ganho crítico, Ku depende dessa tolerância.
- Com velocidade fixa, o tempo de volta varia pouco entre ganhos (depende do caminho percorrido); por isso o erro RMS tende a dominar a aptidão quando os pesos são iguais.
- Ao sair da pista, o robô é recolocado sobre a linha no ponto em que estava, como numa nova largada parcial.
- Não há editor de pistas, marcadores laterais nem sensores laterais.
- A interface não foi feita para celular.

## Licença

MIT. Veja `LICENSE`.
