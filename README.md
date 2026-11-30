# Simulador - Seguidor de Linha

Simulador 3D de um robô seguidor de linha controlado por PID (Proporcional, Integral e Derivativo), feito para o ensino de controle clássico. O ganho pode ser sintonizado de três formas: à mão, pelo segundo método de Ziegler-Nichols (ZN) e por um algoritmo genético (AG). O site é estático e roda no navegador, sem instalação, sem contas e sem rastreamento.

## Como rodar

Requisitos: Node.js 20 ou mais recente.

```bash
npm install
npm run dev
```

Abra o endereço mostrado no terminal (por padrão `http://localhost:5173/simulador-seguidor/`). A interface foi pensada para computador, a partir de 1280 px de largura.

```bash
npm test         # testes (Vitest)
npm run build    # verificação de tipos e site estático em dist/
npm run preview  # serve a pasta dist/
npx tsx scripts/projetar-pistas.ts   # regenera e valida as pistas
```

Atalhos: barra de espaço inicia ou pausa, R reinicia, Ctrl+Z desfaz a última alteração.

## Como publicar

O workflow `.github/workflows/pages.yml` roda os testes, gera o site e publica no GitHub Pages a cada envio para `main`.

1. No GitHub, em Settings, Pages, escolha "GitHub Actions" como origem.
2. A opção `base` em `vite.config.ts` precisa ter o nome do repositório (`/simulador-seguidor/`).
3. Envie `main`, ou rode o workflow manualmente em Actions.

Fluxo do repositório: Conventional Commits sem coautoria; gitflow com `feature/*` a partir de `develop`, `release/x.y.z` mesclado em `main` com etiqueta `vx.y.z` e de volta em `develop`; versionamento semântico (veja `CHANGELOG.md`). A proteção de `main` (exigir pull request e o workflow aprovado) é configurada em Settings, Branches, no GitHub.

## Como usar

**Cabeçalho:** pista (duas variantes por nível e a reta de ajuste), cor da linha, câmera (de cima, livre ou seguindo o robô), iniciar ou pausar, reiniciar, velocidade da simulação (0,25x a 4x), o que fazer no fim da volta (parar ou repetir), trilha do caminho, robô Ideal ou Real, modo Básico ou Avançado e a engrenagem.

**Vista de cima:** a roda do mouse aproxima; com zoom, a câmera acompanha o robô, e o botão Recentralizar volta à pista inteira.

**Robô Ideal ou Real** (independente de Básico e Avançado): o Ideal tem motor rápido (tau_m = 0,05 s), ruído de 1%, atraso d = 1 e rodas até 8 m/s. O Real tem motor mais lento (0,07 s), ruído de 3%, atraso d = 2, zona morta de 0,2 m/s e rodas limitadas a 4 m/s. No Real, ganhos altos demais também falham (o ruído atrapalha o termo D), então existe um ajuste ótimo de verdade.

**Modo Básico (padrão):** mostra só o essencial do PID e do AG. **Modo Avançado:** libera período T, atraso d, saturação, zona morta, ruído, geometria do robô e os parâmetros finos do AG.

**Painel lateral** (redimensionável arrastando a borda e recolhível pelo botão no topo):

| Aba | Conteúdo |
| --- | --- |
| Pilotar | Gráficos de e(t) e das parcelas P, I e D (clique na legenda para esconder uma curva), sensores, métricas da volta (incluindo o tempo com motor saturado), ganhos Kp, Ki, Kd e velocidade base (até 8 m/s, com aviso de limite do motor), tempos de todas as tentativas (válidas e inválidas) e CSV da série. |
| Ziegler-Nichols | Busca automática do ganho crítico (cada ensaio animado, câmera seguindo o robô; Ku vem do ensaio mais perto da oscilação sustentada), modo passo a passo, tabela explicada com botão Aplicar (que vira Aplicado) e aviso quando L < tau_m v. |
| Campeonato | Temporada com nível pronto (Iniciante: ideal a 1 m/s; Competidor: ideal a 2,5 m/s; Profissional: real a 2,5 m/s; Elite: ideal a 5 m/s; Lenda: real a 3,5 m/s; Elite e Lenda com tempo limite de 2 vezes o tempo de referência) ou de velocidade livre (ideal ou real: a velocidade faz parte da sintonia e o ranking é pelo menor tempo total, com recorde a bater por etapa), condições travadas e sintonia só nas pistas fáceis e médias. Quatro equipes (Base, Manual, Ziegler-Nichols e AG) correm as oito etapas em sequência com os mesmos ganhos; placar por etapa, retentativas e troféu (bronze, prata ou ouro) só para a corrida limpa; recordes salvos no navegador. |
| Algoritmo genético | Cartão de treino com pista, velocidade, robô e estado da busca (nenhuma, ao vivo, concluída ou interrompida); melhor PID em destaque; navegação geração a geração na pista (nada roda sem pedir); gráfico de Pareto com todos os robôs avaliados (tempo x erro RMS, fronteira de Pareto e o melhor por F; clique num ponto para aplicar os ganhos); convergência; velocidade como quarto gene opcional; CSV. A faixa de busca dos ganhos é fixa; no Avançado ela pode ser editada. |

**Engrenagem:** Aparência (cinco modelos prontos, com a Placa azul como padrão; cores e peças: 2 ou 4 rodas, barra reta ou curva, ventoinha, haste dupla ou vazada, asas), Simulação, Robô (com a condição de Routh), Histórico de voltas (CSV e apagar), Manual (passo a passo, glossário de siglas e equações) e Sobre (créditos, link do repositório e opção de apagar todos os dados salvos no navegador).

Toda alteração gera um aviso de confirmação; alterações de parâmetro trazem o botão Desfazer.

## Modelo

- Tração diferencial: `v = (vD + vE) / 2`, `omega = (vD - vE) / b`, com b = 160 mm e rodas de 32 mm.
- Motores de primeira ordem por roda: `dv/dt = (v_cmd - v) / tau_m`, tau_m = 0,05 s, integrados de forma exata. Física com passo fixo de no máximo 1 ms, independente da taxa de quadros.
- Barra de 8 sensores a L = 150 mm do eixo (40 a 250 mm), espaçamento de 9,525 mm. Cada sensor mede a fração de um quadrado de 4 mm coberta pela linha de 19 mm, com a borda suavizada por uma gaussiana de 3 mm. Ruído gaussiano ajustável.
- Erro normalizado `e` em [-1, 1] pela média ponderada dos sensores, positivo com a linha à esquerda. Com a linha perdida, vale +1 ou -1 conforme o último lado visto.
- PID discreto: `u[k] = Kp e[k] + Ki T soma(e) + Kd (e[k] - e[k-1]) / T`, `vE = v_base - u`, `vD = v_base + u`, com atraso de d amostras, saturação e zona morta opcionais, sem anti-acúmulo do integrador.
- Padrões: v_base = 1 m/s (0,2 a 8 m/s), robô Ideal (rodas até 8 m/s), Kp = 0,5, Ki = 0, Kd = 0. É uma linha de base fraca de propósito: completa as fáceis e falha a partir da média, e o estudante deve sintonizar algo melhor.
- Fim de volta: completa; saída de pista (a carcaça projetada não cobre mais nenhuma parte da linha); contramão (recuo de mais de 30 cm); tempo esgotado. Sem completar, a volta é inválida: em "Repetir" o robô recomeça da largada, em "Parar" a corrida acaba.
- Linearização: com controle P, `tau_m s^3 + s^2 + K L s + K v = 0`, estável para todo K > 0 se e somente se L > tau_m v (Routh). O ganho crítico do ZN vem da amostragem e do atraso (`src/nucleo/linear.ts`, teste de Jury). `K = 2 Kp / (b W)`, com W a meia largura da barra.

## Algoritmo genético

Indivíduo (Kp, Ki, Kd); seleção por torneio de 3, cruzamento aritmético com alfa por gene, mutação gaussiana proporcional à faixa e elitismo. Aptidão (menor é melhor):

- volta completa: `F = w_t min(t_volta / t_ref; 1,99) + w_e erro_RMS`, com `w_t = 1 - s`, `w_e = s` e s o controle "rápido ou suave" (o limite garante F < 2);
- volta incompleta: `F = 2 + (1 - fração percorrida no sentido certo)`.

Toda volta completa vence qualquer volta incompleta; entre as incompletas vence quem foi mais longe. Andar na contramão encerra a avaliação. A faixa de busca é fixa e vale para o robô ideal e o real: Kp de 0 a 10, Ki de 0 a 30 e Kd de 0 a 0,5. Nos testes, os melhores ganhos ficaram em Kp de 2 a 5,5 e Kd de 0,07 a 0,17; faixas bem maiores enchem a primeira geração de robôs que não completam a volta e deixam a busca menos confiável.

Com a opção "A velocidade também evolui", a velocidade base vira um quarto gene. O tempo de referência continua sendo o da velocidade escolhida pelo usuário, então um robô mais rápido tem t/t_ref menor que 1, e o AG passa a equilibrar velocidade e precisão. O gráfico de Pareto mostra esse compromisso: a fronteira liga os robôs que nenhum outro supera em tempo e em erro ao mesmo tempo, e o controle "rápido ou suave" escolhe qual ponto dela é o melhor.

## Pistas

Arquivos em `src/pistas/*.json`, gerados por `scripts/projetar-pistas.ts` e checados pelo validador (`src/nucleo/validador.ts`), com regras baseadas em regras usuais de competições de seguidor de linha: linha de 19 mm, no máximo 60 m, raio mínimo de 100 mm, 200 mm entre trechos e até a borda, cruzamentos a 90 graus (mais ou menos 5) com 250 mm de reta antes e depois, largada em reta e circuito fechado.

| Pista | Comprimento | Cruzamentos | Características |
| --- | --- | --- | --- |
| Fácil A | 12,0 m | 1 | curvas largas em U e um laço |
| Fácil B | 12,2 m | 1 | oito com curvas largas |
| Média A | 24,6 m | 2 | zigue-zague fechado, S, pente de curvas em U e dois laços |
| Média B | 21,7 m | 3 | grade pequena, S fechados e um laço |
| Difícil A | 50,8 m | 10 | grade de nove cruzamentos, longas sequências de S, curvas perto do raio mínimo |
| Difícil B | 46,4 m | 9 | grade de oito cruzamentos, laço, pentes de curvas em U e S |
| Extrema A | 78,9 m | 10 | grade de nove cruzamentos, longas excursões de S e zigue-zague, grampos e chicanes no raio mínimo |
| Extrema B | 60,8 m | 9 | grade de oito cruzamentos, excursões pelo meio, laço e grampos seguidos |
| Sintonia | 30 m, aberta | 0 | reta; o robô parte 15 mm ao lado (usada pelo ZN) |

As pistas extremas passam dos 60 m das regras usuais de propósito; o validador aceita um comprimento máximo próprio para elas.

## Estrutura do código

```
src/
  nucleo/          simulação sem interface: aleatorio, parametros, pista, sensores, pid,
                   simulacao, linear, validador, zieglerNichols, genetico, csv, versao
  pistas/          pistas em JSON
  trabalhadores/   Web Worker do AG
  ui/              aplicacao, cena 3D, modeloRobo e aparencia, graficos, componentes,
                   icones, modo, estado, configuracoes e abas/
scripts/           projeto das pistas
testes/            testes Vitest
```

## Experimentos do artigo

Os experimentos E1 a E4 do resumo expandido não fazem parte do site. Eles ficam na branch `artigo`, que tem o núcleo dos experimentos e o script `npm run experimentos` (CSV e JSON com metadados e sementes fixas).

## Testes

`npm test` cobre: as oito pistas e a de sintonia no validador e violações detectadas; gene de velocidade, fronteira de Pareto, faixa de busca fixa, avaliação com vários sorteios de ruído e teste de robustez, escolha do melhor ensaio do ZN, modos Ideal e Real e medida de saturação; reprodutibilidade (simulação e AG); linearização e Routh; ganho crítico finito com T = 5 ms e d = 1; erro normalizado com memória do último lado; aptidão que penaliza volta incompleta e premia o progresso; saída de pista (parar ou recomeçar) e contramão; ganhos padrão completando todas as pistas.

## Limitações conhecidas

- Modelo cinemático: sem deslizamento das rodas, inércia do chassi nem força da ventoinha.
- Sensores idealizados: calibração perfeita e espalhamento óptico fixo.
- Velocidade base fixa, sem controle de velocidade nas curvas; por isso o tempo de volta varia pouco entre ganhos e o erro RMS pesa mais na aptidão.
- O critério de oscilação sustentada do ZN usa tolerância de 5% por ciclo. Os ensaios duram pelo menos 3 s e crescem até 12 s quando a oscilação é lenta; quando o primeiro ensaio já não amortece, a busca desce Kp. Perto do limite de Routh (por exemplo, ideal a 2,5 m/s) o resultado pode diferir do modelo linear.
- A aparência do robô é só visual; a física é sempre a de duas rodas.
- Sem editor de pistas, marcadores laterais ou sensores laterais; sem layout para celular.

## Licença

MIT. Veja `LICENSE`. Ícones Lucide (ISC), equações KaTeX (MIT), 3D three.js (MIT).
