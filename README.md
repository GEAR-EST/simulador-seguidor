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

**Cabeçalho:** pista (duas variantes por nível e a reta de ajuste), cor da linha, câmera (de cima, livre ou seguindo o robô), iniciar ou pausar, reiniciar, velocidade da simulação (0,25x a 4x), o que fazer no fim da volta (parar ou repetir), trilha do caminho, modo Básico ou Avançado e a engrenagem.

**Modo Básico (padrão):** mostra só o essencial do PID e do AG. **Modo Avançado:** libera período T, atraso d, saturação, zona morta, ruído, geometria do robô e os parâmetros finos do AG.

**Painel lateral** (redimensionável arrastando a borda e recolhível pelo botão no topo):

| Aba | Conteúdo |
| --- | --- |
| Pilotar | Gráficos de e(t) e das parcelas P, I e D (clique na legenda para esconder uma curva), sensores, métricas da volta, ganhos Kp, Ki, Kd e velocidade base, tempos de volta e CSV da série. |
| Ziegler-Nichols | Busca automática do ganho crítico (cada ensaio animado, câmera seguindo o robô), modo passo a passo, tabela do segundo método com botão aplicar e aviso quando L < tau_m v. |
| Algoritmo genético | Execução em segundo plano, robôs na pista (o melhor sólido com anel laranja; azuis completaram a volta, vermelhos não), gerações mostradas em sequência, convergência, dispersão Kp x Kd e CSV. No Básico, a faixa de busca é automática. |
| Desafios | Volta sem sair, menor tempo (recorde local) e a sequência só P, P + D e PID completo. |

**Engrenagem:** Simulação, Robô (com a condição de Routh), Aparência (cinco modelos prontos, cores e peças: 2 ou 4 rodas, barra reta ou curva, ventoinha, haste dupla ou vazada, asas), Histórico de voltas (CSV e apagar), Manual (passo a passo, glossário de siglas e equações) e Sobre (créditos e link do repositório).

Toda alteração gera um aviso de confirmação; alterações de parâmetro trazem o botão Desfazer.

## Modelo

- Tração diferencial: `v = (vD + vE) / 2`, `omega = (vD - vE) / b`, com b = 160 mm e rodas de 32 mm.
- Motores de primeira ordem por roda: `dv/dt = (v_cmd - v) / tau_m`, tau_m = 0,05 s, integrados de forma exata. Física com passo fixo de no máximo 1 ms, independente da taxa de quadros.
- Barra de 8 sensores a L = 150 mm do eixo (40 a 250 mm), espaçamento de 9,525 mm. Cada sensor mede a fração de um quadrado de 4 mm coberta pela linha de 19 mm, com a borda suavizada por uma gaussiana de 3 mm. Ruído gaussiano ajustável.
- Erro normalizado `e` em [-1, 1] pela média ponderada dos sensores, positivo com a linha à esquerda. Com a linha perdida, vale +1 ou -1 conforme o último lado visto.
- PID discreto: `u[k] = Kp e[k] + Ki T soma(e) + Kd (e[k] - e[k-1]) / T`, `vE = v_base - u`, `vD = v_base + u`, com atraso de d amostras, saturação e zona morta opcionais, sem anti-acúmulo do integrador.
- Padrões: v_base = 1,5 m/s (0,2 a 4 m/s), saturação em 3,5 m/s, Kp = 1,0, Ki = 0, Kd = 0,03 (ponto de partida que completa todas as pistas).
- Fim de volta: completa; saída de pista (a carcaça projetada não cobre mais nenhuma parte da linha); contramão (recuo de mais de 30 cm); tempo esgotado. Sem completar, a volta é inválida: em "Repetir" o robô recomeça da largada, em "Parar" a corrida acaba.
- Linearização: com controle P, `tau_m s^3 + s^2 + K L s + K v = 0`, estável para todo K > 0 se e somente se L > tau_m v (Routh). O ganho crítico do ZN vem da amostragem e do atraso (`src/nucleo/linear.ts`, teste de Jury). `K = 2 Kp / (b W)`, com W a meia largura da barra.

## Algoritmo genético

Indivíduo (Kp, Ki, Kd); seleção por torneio de 3, cruzamento aritmético com alfa por gene, mutação gaussiana proporcional à faixa e elitismo. Aptidão (menor é melhor):

- volta completa: `F = w_t (t_volta / t_ref) + w_e erro_RMS`, com `w_t = 1 - s`, `w_e = s` e s o controle "rápido ou suave";
- volta incompleta: `F = 2 + (1 - fração percorrida no sentido certo)`.

Toda volta completa vence qualquer volta incompleta; entre as incompletas vence quem foi mais longe. Andar na contramão encerra a avaliação. A faixa de busca padrão vai de 0 a 3 vezes os ganhos PID de Ziegler-Nichols (ou uma faixa fixa, sem ZN).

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
| Sintonia | 6 m, aberta | 0 | reta; o robô parte 15 mm ao lado (usada pelo ZN) |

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

`npm test` cobre: as seis pistas e a de sintonia no validador e violações detectadas; reprodutibilidade (simulação e AG); linearização e Routh; ganho crítico finito com T = 5 ms e d = 1; erro normalizado com memória do último lado; aptidão que penaliza volta incompleta e premia o progresso; saída de pista (parar ou recomeçar) e contramão; ganhos padrão completando todas as pistas.

## Limitações conhecidas

- Modelo cinemático: sem deslizamento das rodas, inércia do chassi nem força da ventoinha.
- Sensores idealizados: calibração perfeita e espalhamento óptico fixo.
- Velocidade base fixa, sem controle de velocidade nas curvas; por isso o tempo de volta varia pouco entre ganhos e o erro RMS pesa mais na aptidão.
- O critério de oscilação sustentada do ZN usa tolerância de 5% por ciclo e ensaios de 3 s.
- A aparência do robô é só visual; a física é sempre a de duas rodas.
- Sem editor de pistas, marcadores laterais ou sensores laterais; sem layout para celular.

## Licença

MIT. Veja `LICENSE`. Ícones Lucide (ISC), equações KaTeX (MIT), 3D three.js (MIT).
