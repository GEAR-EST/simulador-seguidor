# Relatório das atividades

Simulador 2.3.4, Node v24.14.1, win32 10.0.26300 x64, 13th Gen Intel(R) Core(TM) i5-13420H. Gerado por experimentos/artigo/rodar.ts; os detalhes estão em comum/metadados.json.

Convenções: as voltas de teste usam 20 sementes fixas por pista, nunca usadas em sintonia e iguais para todas as configurações da mesma pista (comparação pareada). O tempo limite de cada volta é 3 vezes o comprimento dividido pela velocidade base. Erro RMS é adimensional (erro normalizado de -1 a 1).

| Atividade | Commit | Duração (s) |
|---|---|---|
| A1 | 9d026c6 | 8,1 |
| A2 | 9d026c6 | 25,7 |
| A3 | 1720748 | 7,1 |
| A4 | 9d026c6 | 1,5 |
| A5 | 9d026c6 | 89,2 |
| A6 | 9d026c6 | 4,9 |
| A7 | 9d026c6 | 129,4 |
| A8 | bf84ac8 | 136,7 |

**Reprodutibilidade:** A4 (ideal a 1,5 m/s) repetida com a mesma semente: idêntica. Busca da A7 (semente 1, s = 0,5) repetida: idêntica.

## A1. Só o proporcional

**Parâmetros:** pista Média A, 1,5 m/s, Ki = Kd = 0, 20 valores de Kp em escala logarítmica de 0,1 a 10, 20 voltas por valor. A varredura foi feita nos modos ideal e real (o real serve à A2).

**Valores escolhidos automaticamente (modo ideal):**

| Escolha | Kp | Completas (%) | Erro RMS | Desfecho | Variação de u (m/s) |
|---|---|---|---|---|---|
| (a) menor Kp com menos de 50% | 0,100 | 0 | 0,562 | saida | 0,0009 |
| (b) menor erro entre os de 100% | 1,129 | 100 | 0,553 | completa | 0,0668 |
| (c) maior Kp que completa alguma volta | 2,976 | 20 | 0,817 | contramao | 0,2897 |

Kp (b) no modo real: **não existe**, porque nenhum Kp completou 100% (maior taxa: 0%). Regra de reserva, fixada antes de simular: entre os de maior taxa, o de menor erro RMS. Ela dá Kp = 0,100, que percorre em média 5% da volta; o erro RMS (0,551) vem de voltas incompletas.

**Números principais:** valores de Kp que completaram 100% das voltas: 1 de 20 no ideal (1,129) e 0 de 20 no real.

**Rastros salvos:** (a) semente 4199532382, desfecho saida, 5% da volta; (b) semente 4199532382, desfecho completa, 100% da volta; (c) semente 193019529, desfecho completa, 100% da volta.

**Expectativa:** ganho baixo sai nas curvas: concordou ((a): 20 saídas em 20). Ganho alto oscila: a variação de u em (c) é maior que em (b).

**Falhas:** o Kp (b) do modo real não existe pela definição.

## A2. A ação derivativa

**Parâmetros:** pista Média A, 1,5 m/s, Ki = 0, 21 valores de Kd de 0 a 0,5, 20 voltas por valor. Kp fixo no valor (b) da A1 de cada modo. A variação de u é a média de |u[k] - u[k-1]| entre amostras.

| Modo | Kp | Kd de menor erro | Erro RMS no mínimo | Completas (%) | Variação de u (m/s) | RMS em Kd = 0 | RMS em Kd = 0,5 | Valores com 100% |
|---|---|---|---|---|---|---|---|---|
| ideal | 1,129 | 0,150 | 0,231 | 100 | 0,7808 | 0,553 (100%) | 0,358 (0%) | 8 |
| real | 0,100 | 0,275 | 0,526 | 0 | 3,2491 | 0,551 (0%) | 0,576 (0%) | 0 |
| real com o Kp do ideal (complementar) | 1,129 | 0,125 | 0,257 | 100 | 0,8058 | 0,734 (0%) | 0,380 (0%) | 8 |

**Expectativa** (no real, Kd ótimo menor ou mínimo mais raso):

- Pelo protocolo (Kp (b) do modo real): Kd ótimo 0,275, maior que o do ideal (0,150), com 0% de voltas completas. Como nenhuma volta se completa, a comparação **não é conclusiva**.
- Complementar (mesmo Kp nos dois modos): Kd ótimo 0,125, menor que o do ideal (0,150), com 100% de voltas completas.

**Falhas:** nenhuma de execução. A série complementar não estava no pedido; foi acrescentada porque o Kp (b) do modo real não existe.

## A3. A ação integral

**Parâmetros:** pista Fácil A (a de curva de raio constante mais extensa entre todas as pistas: raio 0,40 m, 270 graus, de s = 1,30 a 3,18 m), modo ideal a 1,5 m/s, Kp = 1,129 e Kd = 0,150 (melhores da A2, ideal), 20 voltas por caso. Saturação ligada usa o limite padrão do modo ideal, 8 m/s por roda.

**Ki moderado:** 0,898, definido antes de simular pela regra Ti = Kp / Ki igual à duração da curva longa a 1,5 m/s (1,257 s), para que o integrador atue na escala de tempo da curva.

| Ki | Saturação | Erro médio na curva | Erro RMS | Completas (%) | Maior módulo da parcela I (m/s) | Amostras saturadas (%) |
|---|---|---|---|---|---|---|
| 0,000 | desligada | -0,2520 | 0,187 | 100 | 0,000 | 0,00 |
| 0,000 | ligada | -0,2520 | 0,187 | 100 | 0,000 | 0,02 |
| 0,898 | desligada | -0,1760 | 0,178 | 100 | 0,193 | 0,00 |
| 0,898 | ligada | -0,1760 | 0,177 | 100 | 0,193 | 0,15 |
| 30,000 | desligada | -0,0010 | 0,056 | 100 | 0,571 | 0,00 |
| 30,000 | ligada | -0,0010 | 0,056 | 100 | 0,571 | 0,00 |

**Expectativa:** o integrador reduz o módulo do erro médio na curva (Ki moderado contra Ki = 0): concordou. Acúmulo durante a saturação: a saturação atingiu no máximo 0,15% das amostras; entre saturação ligada e desligada o erro RMS mudou no máximo 0,0008. Com Ki = 30 não houve perda de voltas. **Com o limite padrão, estes dados não mostram acúmulo do integrador por saturação.**

**Falhas:** nenhuma de execução. O simulador não tem anti-acúmulo (anti-windup).

### A3 complementar. Com o motor saturando

**Não estava no pedido original.** Foi acrescentado porque, com o limite padrão, quase nenhuma amostra satura.

**Fixado antes de simular:** mesmos Kp, Kd, Ki, pista, velocidade e sementes da A3; limite por roda em 1,6; 1,8; 2,0; 2,5; 3,0; 4,0; 8,0 m/s, mais o caso sem limite. A roda externa pede 1,80 m/s na curva longa em regime. Critério de acúmulo: com Ki > 0, em pelo menos 15 das 20 voltas pareadas, tanto a maior parcela I quanto o pico de erro para o lado oposto depois da curva (até s = 3,88 m) são maiores que na mesma volta sem limite.

| Ki | Limite (m/s) | Saturadas (%) | Saturadas na curva (%) | Erro médio na curva | Maior parcela I (m/s) | Pico oposto após a curva | Voltas piores (I / pico) | Erro RMS | Completas (%) | Tempo (s) |
|---|---|---|---|---|---|---|---|---|---|---|
| 0,000 | sem limite | 0,0 | 0,0 | -0,2520 | 0,000 | 0,107 | - | 0,187 | 100 | 7,77 |
| 0,000 | 1,6 | 81,3 | 97,6 | -0,3662 | 0,000 | 0,019 | 0 / 0 | 0,274 | 100 | 8,49 |
| 0,000 | 1,8 | 45,4 | 58,3 | -0,2820 | 0,000 | 0,025 | 0 / 0 | 0,209 | 100 | 7,99 |
| 0,000 | 2,0 | 19,4 | 16,5 | -0,2595 | 0,000 | 0,037 | 0 / 1 | 0,192 | 100 | 7,86 |
| 0,000 | 2,5 | 5,3 | 3,2 | -0,2549 | 0,000 | 0,033 | 0 / 3 | 0,187 | 100 | 7,80 |
| 0,000 | 3,0 | 2,4 | 3,7 | -0,2555 | 0,000 | 0,033 | 0 / 4 | 0,186 | 100 | 7,79 |
| 0,000 | 4,0 | 1,4 | 4,5 | -0,2556 | 0,000 | 0,039 | 0 / 2 | 0,188 | 100 | 7,78 |
| 0,000 | 8,0 | 0,0 | 0,0 | -0,2520 | 0,000 | 0,098 | 0 / 0 | 0,187 | 100 | 7,77 |
| 0,898 | sem limite | 0,0 | 0,0 | -0,1760 | 0,193 | 0,420 | - | 0,178 | 100 | 7,76 |
| 0,898 | 1,6 | 80,2 | 94,8 | -0,2430 | 0,303 | 0,399 | 20 / 10 | 0,257 | 100 | 8,47 |
| 0,898 | 1,8 | 43,5 | 58,9 | -0,1978 | 0,225 | 0,315 | 20 / 0 | 0,197 | 100 | 7,97 |
| 0,898 | 2,0 | 18,6 | 22,3 | -0,1864 | 0,208 | 0,282 | 20 / 0 | 0,184 | 100 | 7,87 |
| 0,898 | 2,5 | 6,3 | 6,6 | -0,1793 | 0,198 | 0,316 | 20 / 0 | 0,178 | 100 | 7,81 |
| 0,898 | 3,0 | 3,4 | 2,1 | -0,1765 | 0,194 | 0,317 | 20 / 1 | 0,176 | 100 | 7,79 |
| 0,898 | 4,0 | 1,3 | 0,0 | -0,1760 | 0,193 | 0,446 | 0 / 20 | 0,176 | 100 | 7,78 |
| 0,898 | 8,0 | 0,1 | 0,0 | -0,1760 | 0,193 | 0,418 | 0 / 0 | 0,177 | 100 | 7,76 |
| 30,000 | sem limite | 0,0 | 0,0 | -0,0010 | 0,562 | 0,106 | - | 0,056 | 100 | 7,70 |
| 30,000 | 1,6 | 80,3 | 96,3 | -0,0007 | 0,801 | 0,127 | 20 / 19 | 0,070 | 100 | 8,41 |
| 30,000 | 1,8 | 46,5 | 61,5 | -0,0009 | 0,609 | 0,106 | 20 / 9 | 0,057 | 100 | 7,93 |
| 30,000 | 2,0 | 19,3 | 16,2 | -0,0007 | 0,573 | 0,098 | 18 / 6 | 0,054 | 100 | 7,80 |
| 30,000 | 2,5 | 4,0 | 0,8 | -0,0008 | 0,562 | 0,103 | 10 / 7 | 0,054 | 100 | 7,73 |
| 30,000 | 3,0 | 1,3 | 0,1 | -0,0009 | 0,561 | 0,100 | 8 / 2 | 0,055 | 100 | 7,71 |
| 30,000 | 4,0 | 0,2 | 0,0 | -0,0010 | 0,563 | 0,102 | 11 / 1 | 0,056 | 100 | 7,70 |
| 30,000 | 8,0 | 0,0 | 0,0 | -0,0010 | 0,562 | 0,106 | 0 / 0 | 0,056 | 100 | 7,70 |

**Resultado pelo critério:** houve acúmulo em 1 de 14 casos com Ki > 0: Ki = 30,000 com 1,6 m/s (100% de voltas completas).

Em Ki = 30,000 com 1,6 m/s (100% de voltas completas), a maior parcela I média passa de 0,562 para 0,801 m/s e o pico oposto médio de 0,106 para 0,127, em relação ao caso sem limite.

**Ressalvas:** o corte é feito em cada roda separadamente. Com a roda externa no limite, a interna continua reduzindo, então o robô ainda consegue virar e anda mais devagar. O limite reduzido muda, portanto, a velocidade e o tempo de volta, além do que o integrador acumula. Uma parcela I maior pode vir também do maior tempo gasto na curva; o ensaio não separa os dois efeitos. O simulador não tem anti-acúmulo (anti-windup).

**Figura:** figA3_saturacao, limite de 1,6 m/s (o menor da grade em que o controle sem integrador completa todas as voltas), primeira semente.

## A4. Ziegler-Nichols passo a passo

**Parâmetros:** busca automática do simulador na reta de sintonia (semente 7, configuração padrão), nas três condições; regras P, PI e PID avaliadas com 20 voltas nas pistas Fácil A, Média A e Difícil A.

| Condição | Ku (m/s) | Ku do modelo linear (Jury) | Razão por ciclo em Ku | Pu (s) | Ensaios | Execuções | Tempo simulado (s) | Tempo de cálculo (s) |
|---|---|---|---|---|---|---|---|---|
| Ideal, 1,5 m/s | 1,116 | 1,100 | 0,962 | 0,1872 | 16 | 17 | 101,5 | 0,12 |
| Ideal, 2,5 m/s | - | 0,112 | - | - | 6 | 8 | 44,8 | 0,04 |
| Real, 1,5 m/s | 0,265 | 0,284 | 0,953 | 0,4677 | 10 | 11 | 64,8 | 0,08 |

"Execuções" inclui as repetições do mesmo Kp com mais tempo, que a busca faz quando a oscilação é lenta. O tempo de cálculo depende da máquina.

| Condição | Regra | Pista | Completas (%) | Erro RMS (todas) | Erro RMS (completas) |
|---|---|---|---|---|---|
| Ideal, 1,5 m/s | P | Fácil A | 100 | 0,488 | 0,488 |
| Ideal, 1,5 m/s | P | Média A | 0 | 0,616 | - |
| Ideal, 1,5 m/s | P | Difícil A | 0 | 0,515 | - |
| Ideal, 1,5 m/s | PI | Fácil A | 0 | 0,655 | - |
| Ideal, 1,5 m/s | PI | Média A | 0 | 0,690 | - |
| Ideal, 1,5 m/s | PI | Difícil A | 0 | 0,707 | - |
| Ideal, 1,5 m/s | PID | Fácil A | 100 | 0,195 | 0,195 |
| Ideal, 1,5 m/s | PID | Média A | 0 | 0,353 | - |
| Ideal, 1,5 m/s | PID | Difícil A | 0 | 0,296 | - |
| Real, 1,5 m/s | P | Fácil A | 0 | 0,548 | - |
| Real, 1,5 m/s | P | Média A | 0 | 0,560 | - |
| Real, 1,5 m/s | P | Difícil A | 0 | 0,487 | - |
| Real, 1,5 m/s | PI | Fácil A | 0 | 0,551 | - |
| Real, 1,5 m/s | PI | Média A | 0 | 0,566 | - |
| Real, 1,5 m/s | PI | Difícil A | 0 | 0,487 | - |
| Real, 1,5 m/s | PID | Fácil A | 0 | 0,729 | - |
| Real, 1,5 m/s | PID | Média A | 0 | 0,615 | - |
| Real, 1,5 m/s | PID | Difícil A | 0 | 0,516 | - |

A busca toma como Ku o ensaio de razão mais próxima de 1 até o menor Kp que deixou de amortecer (tolerância de 5%).

**Expectativa:** a busca encontra Ku e Pu nas três condições: não concordou.

**Falhas:** Ideal, 2,5 m/s: Mesmo com Kp muito pequeno a oscilação não diminui: não há ganho crítico (o robô é instável com só o termo P). O modelo linearizado amostrado prevê Ku = 0,112, que a busca não encontrou; não há ganhos de ZN nesta condição.

## A5. Estabilidade e critério de Routh

**Parâmetros:** reta de sintonia, **ruído dos sensores desativado nesta atividade**, saturação e zona morta desligadas. Grade de 12 valores de L (40 a 250 mm) por 20 valores de v (0,2 a 4,0 m/s), para tau_m = 0,05 e 0,07 s. Demais parâmetros do robô no padrão. No caso amostrado, T = 5 ms e d = 1 para tau_m = 0,05 s (padrão do modo ideal) e d = 2 para tau_m = 0,07 s (padrão do modo real).

**Critério:** o ponto é estabilizável se algum Kp ensaiado em [0,03; 10] (passos de 25% da busca do ZN, 27 valores) produz resposta amortecida: o robô não sai, a oscilação não é classificada como crescente e a razão de amplitudes é menor que 1 (ensaios sem oscilação têm razão 0). A distância à fronteira é L - tau_m v.

| Caso | tau_m (s) | Concordância (%) | Pontos | Estabilizáveis não previstos | Previstos não estabilizáveis | Maior distância discordante (mm) | Estabilizáveis |
|---|---|---|---|---|---|---|---|
| Contínuo aproximado (T = 1 ms, d = 0) | 0,05 | 99,6 | 239/240 | 1 | 0 | 0,0 | 160 |
| Contínuo aproximado (T = 1 ms, d = 0) | 0,07 | 100,0 | 240/240 | 0 | 0 | - | 118 |
| Amostrado (T = 5 ms, d = 1) | 0,05 | 93,8 | 225/240 | 0 | 15 | 30,9 | 144 |
| Amostrado (T = 5 ms, d = 2) | 0,07 | 91,3 | 219/240 | 0 | 21 | 40,0 | 97 |

**Pontos discordantes no caso contínuo aproximado** (a lista completa, com o caso amostrado, está em A5/discordantes.csv):

| tau_m (s) | L (mm) | v (m/s) | Resultado | L - tau_m v (mm) |
|---|---|---|---|---|
| 0,05 | 40,0 | 0,8 | estabilizável | 0,0 |

**Expectativa:** no contínuo aproximado, estabilizável se e somente se L > tau_m v: concordou, exceto em 1 ponto(s) (tabela acima), sobre a própria fronteira (L = tau_m v).

**Falhas:** nenhuma de execução.

## A6. Amostragem e atraso

**Parâmetros:** modo ideal **sem ruído**, 1,5 m/s, L = 150 mm, tau_m = 0,05 s, saturação do modo ideal (8 m/s). T em {1, 2, 5, 10, 20} ms e d em {0, 1, 2, 3}. Previsto: teste de Jury do modelo linearizado amostrado (ganhoCriticoLinear). Medido: busca automática do ZN na reta de sintonia.

| T (ms) | d | Ku previsto | Ku medido | Erro relativo (%) | Pu medido (s) | Ensaios |
|---|---|---|---|---|---|---|
| 1 | 0 | 17,720 | - | - | - | 35 |
| 2 | 0 | 8,829 | 14,735 | 66,9 | 0,0497 | 28 |
| 5 | 0 | 3,492 | 4,028 | 15,4 | 0,0958 | 22 |
| 10 | 0 | 1,709 | 1,794 | 5,0 | 0,1463 | 18 |
| 20 | 0 | 0,809 | 0,810 | 0,1 | 0,2245 | 15 |
| 1 | 1 | 5,852 | 7,758 | 32,6 | 0,0685 | 25 |
| 2 | 1 | 2,886 | 3,178 | 10,1 | 0,1081 | 21 |
| 5 | 1 | 1,100 | 1,116 | 1,5 | 0,1873 | 16 |
| 10 | 1 | 0,493 | 0,484 | -1,9 | 0,2996 | 13 |
| 20 | 1 | 0,166 | 0,161 | -3,0 | 0,5812 | 8 |
| 1 | 2 | 3,478 | 3,972 | 14,2 | 0,0963 | 22 |
| 2 | 2 | 1,696 | 1,769 | 4,3 | 0,1469 | 18 |
| 5 | 2 | 0,616 | 0,604 | -1,8 | 0,2635 | 14 |
| 10 | 2 | 0,235 | 0,228 | -3,2 | 0,4712 | 9 |
| 20 | 2 | - | - | - | - | 6 |
| 1 | 3 | 2,460 | 2,651 | 7,7 | 0,1187 | 20 |
| 2 | 3 | 1,184 | 1,214 | 2,5 | 0,1787 | 17 |
| 5 | 3 | 0,403 | 0,392 | -2,6 | 0,3389 | 12 |
| 10 | 3 | 0,112 | 0,104 | -6,9 | 0,7479 | 6 |
| 20 | 3 | - | - | - | - | 6 |

Módulo do erro relativo por d (apenas pontos com os dois valores):

| d | Pontos | Médio (%) | Máximo (%) |
|---|---|---|---|
| 0 | 4 | 21,8 | 66,9 |
| 1 | 5 | 9,8 | 32,6 |
| 2 | 4 | 5,9 | 14,2 |
| 3 | 4 | 4,9 | 7,7 |

**Expectativa:** Ku diminui quando T ou d aumentam. Previsto: concordou em todos os pares com valor. Medido: concordou em todos os pares com valor. Concordância numérica entre medido e previsto: erro absoluto médio de 10,6% e máximo de 66,9%.

**Diagnóstico** (ensaio com Kp 20% acima do Ku previsto; arquivos A6/ensaios_acima_do_previsto.csv e sensor_perto_do_centro.csv): a análise ainda classificou como amortecido em 3 de 18 pontos: T = 1 ms, d = 0 (amplitude nos últimos 0,5 s: 0,0000); T = 2 ms, d = 0 (amplitude nos últimos 0,5 s: 0,0263); T = 1 ms, d = 1 (amplitude nos últimos 0,5 s: 0,0315). A análise ignora picos menores que 0,06. Com desvio de 0,1 mm, o erro do sensor é 79% do valor do modelo linear; com 15 mm, 101%.

**Pontos sem comparação:** T = 1 ms, d = 0: previsto 17,720, medido sem Ku (A oscilação continuou amortecendo até o ganho máximo da busca); T = 20 ms, d = 2: previsto sem ganho estabilizante, medido sem Ku (Mesmo com Kp muito pequeno a oscilação não diminui: não há ganho crítico (o robô é instável com só o termo P)); T = 20 ms, d = 3: previsto sem ganho estabilizante, medido sem Ku (Mesmo com Kp muito pequeno a oscilação não diminui: não há ganho crítico (o robô é instável com só o termo P)).

**Falhas:** nenhuma de execução.

## A7. Sintonia por algoritmo genético

**Parâmetros:** pista Média A, ideal a 2,5 m/s, faixa fixa padrão (Kp 0 a 10, Ki 0 a 30, Kd 0 a 0,5), 20 indivíduos, até 12 gerações após a inicial, pior de 3 sorteios; mutação, elites e paciência no padrão (0,2; 2; 8). Convergência: sementes 1, 2, 3, 4, 5 com s = 0,5. Compromisso: semente 1 com s em {0; 0,25; 0,5; 0,75; 1} (a de s = 0,5 é a mesma da convergência). Teste: 20 voltas novas.

| Semente | s | Kp | Ki | Kd | Aptidão (treino) | Gerações | Voltas na busca | Completas no teste (%) | Tempo (s) | Erro RMS | Robustez | Ganhos a menos de 5% do limite |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 0,50 | 4,252 | 25,771 | 0,107 | 0,5470 | 12 | 708 | 100 | 9,268 | 0,151 | 20/20 (robusto) | - |
| 2 | 0,50 | 4,531 | 19,217 | 0,106 | 0,5470 | 12 | 708 | 100 | 9,270 | 0,151 | 20/20 (robusto) | - |
| 3 | 0,50 | 4,502 | 13,386 | 0,101 | 0,5481 | 12 | 708 | 100 | 9,275 | 0,152 | 20/20 (robusto) | - |
| 4 | 0,50 | 4,540 | 25,494 | 0,099 | 0,5464 | 12 | 708 | 100 | 9,265 | 0,150 | 20/20 (robusto) | - |
| 5 | 0,50 | 4,520 | 28,733 | 0,101 | 0,5454 | 12 | 708 | 100 | 9,261 | 0,148 | 20/20 (robusto) | ki |
| 1 | 0,00 | 4,616 | 23,080 | 0,063 | 0,9428 | 12 | 708 | 100 | 9,265 | 0,170 | 20/20 (robusto) | - |
| 1 | 0,25 | 3,954 | 27,837 | 0,109 | 0,7460 | 12 | 708 | 100 | 9,267 | 0,154 | 20/20 (robusto) | - |
| 1 | 0,75 | 4,530 | 25,262 | 0,108 | 0,3484 | 12 | 708 | 100 | 9,270 | 0,151 | 20/20 (robusto) | - |
| 1 | 1,00 | 4,486 | 24,798 | 0,106 | 0,1494 | 12 | 708 | 100 | 9,268 | 0,149 | 20/20 (robusto) | - |

**Distribuição dos ganhos finais (9 buscas):**

| Ganho | Faixa | Mínimo | Média | Máximo | Buscas a menos de 5% de um limite |
|---|---|---|---|---|---|
| kp | 0 a 10 | 3,954 | 4,437 | 4,616 | 0 |
| ki | 0 a 30 | 13,386 | 23,731 | 28,733 | 1 |
| kd | 0 a 0,5 | 0,063 | 0,100 | 0,109 | 0 |

**Custo:** 6372 voltas simuladas nas 9 buscas (média de 708 por busca), sem contar os testes de robustez e de avaliação.

**Fronteira de Pareto:** 2 pontos na união das cinco buscas de compromisso (valores do treino, pior de 3 sorteios), em A7/pareto_conjunto.csv. Os pontos de teste são médias de 20 voltas e não são a mesma medida.

**Expectativa:** ao aumentar s, o tempo cresce e o erro diminui. Pares consecutivos em que o tempo não diminuiu: 3 de 4; em que o erro não aumentou: 3 de 4. Não concordou em todos os pares. Entre os cinco valores de s, o tempo de volta vai de 9,265 a 9,270 s e o erro RMS de 0,149 a 0,170.

**Falhas:** nenhuma de execução. Buscas que terminaram com algum ganho a menos de 5% de um limite da faixa: 1 de 9.

## A8. Comparação entre métodos e generalização

**Parâmetros:** C1 (ideal, 2,5 m/s) e C2 (real, 1,5 m/s), sintonia separada por condição. Equipes: Base (Kp = 0,5); Manual (ganhos_manuais.json); ZN (regra PID na reta de sintonia); AG (Média A, sementes 1, 2, 3, 4, 5, s = 0,5, mesma configuração da A7). Teste: 20 voltas novas em Fácil A, Média A e Difícil A.

A equipe AG reúne os cinco conjuntos de ganhos (100 voltas por pista); o esforço é a média por busca. Nos rastros e no campeonato vale o conjunto de melhor aptidão no treino. O erro RMS inclui as voltas incompletas, até o ponto em que terminaram; o tempo é só das completas. O esforço do ZN é o número de ensaios na reta, e não de voltas.

**Sintonia manual:** experiência prévia com PID: já sintonizou um robô real e é familiar com a plataforma; C1: 14 tentativas em 5 min; C2: 17 tentativas em 5.5 min.

**Ganhos:**

| Cond. | Equipe | Semente | Principal | Kp | Ki | Kd | A menos de 5% do limite do AG |
|---|---|---|---|---|---|---|---|
| C1 | Base | - | sim | 0,500 | 0,000 | 0,000 | - |
| C1 | Manual | - | sim | 1,500 | 0,000 | 0,100 | - |
| C1 | AG | 1 | não | 4,252 | 25,771 | 0,107 | - |
| C1 | AG | 2 | não | 4,531 | 19,217 | 0,106 | - |
| C1 | AG | 3 | não | 4,502 | 13,386 | 0,101 | - |
| C1 | AG | 4 | não | 4,540 | 25,494 | 0,099 | - |
| C1 | AG | 5 | sim | 4,520 | 28,733 | 0,101 | ki |
| C2 | Base | - | sim | 0,500 | 0,000 | 0,000 | - |
| C2 | Manual | - | sim | 1,300 | 20,000 | 0,100 | - |
| C2 | ZN | - | sim | 0,159 | 0,681 | 0,009 | - |
| C2 | AG | 1 | não | 2,962 | 27,470 | 0,089 | - |
| C2 | AG | 2 | não | 2,922 | 21,359 | 0,088 | - |
| C2 | AG | 3 | não | 2,907 | 13,672 | 0,088 | - |
| C2 | AG | 4 | não | 2,898 | 24,682 | 0,093 | - |
| C2 | AG | 5 | sim | 2,781 | 29,732 | 0,093 | ki |

**Resultados** (desfechos: completa/saída/contramão/tempo):

| Equipe | Cond. | Pista | Completas (%) | Tempo (s) | Erro RMS | Desfechos | Sintonia |
|---|---|---|---|---|---|---|---|
| Base | C1 | Fácil A | 0 | - | 0,644 ± 0,002 | 0/20/0/0 | 0 |
| Manual | C1 | Fácil A | 100 | 4,68 ± 0,00 | 0,243 ± 0,000 | 20/0/0/0 | 14 |
| AG | C1 | Fácil A | 100 | 4,63 ± 0,00 | 0,074 ± 0,004 | 100/0/0/0 | 708 |
| Base | C1 | Média A | 0 | - | 0,623 ± 0,000 | 0/20/0/0 | 0 |
| Manual | C1 | Média A | 100 | 9,39 ± 0,00 | 0,324 ± 0,000 | 20/0/0/0 | 14 |
| AG | C1 | Média A | 100 | 9,27 ± 0,00 | 0,150 ± 0,001 | 100/0/0/0 | 708 |
| Base | C1 | Difícil A | 0 | - | 0,521 ± 0,000 | 0/20/0/0 | 0 |
| Manual | C1 | Difícil A | 100 | 19,33 ± 0,00 | 0,369 ± 0,000 | 20/0/0/0 | 14 |
| AG | C1 | Difícil A | 100 | 19,33 ± 0,02 | 0,266 ± 0,004 | 100/0/0/0 | 708 |
| Base | C2 | Fácil A | 0 | - | 0,770 ± 0,005 | 0/20/0/0 | 0 |
| Manual | C2 | Fácil A | 100 | 7,71 ± 0,00 | 0,073 ± 0,000 | 20/0/0/0 | 17 |
| ZN | C2 | Fácil A | 0 | - | 0,729 ± 0,001 | 0/20/0/0 | 11 ensaios |
| AG | C2 | Fácil A | 100 | 7,71 ± 0,00 | 0,057 ± 0,004 | 100/0/0/0 | 708 |
| Base | C2 | Média A | 0 | - | 0,724 ± 0,036 | 0/20/0/0 | 0 |
| Manual | C2 | Média A | 100 | 15,45 ± 0,00 | 0,201 ± 0,000 | 20/0/0/0 | 17 |
| ZN | C2 | Média A | 0 | - | 0,615 ± 0,002 | 0/20/0/0 | 11 ensaios |
| AG | C2 | Média A | 100 | 15,43 ± 0,01 | 0,128 ± 0,002 | 100/0/0/0 | 708 |
| Base | C2 | Difícil A | 0 | - | 0,713 ± 0,002 | 0/20/0/0 | 0 |
| Manual | C2 | Difícil A | 75 | 32,17 ± 0,04 | 0,346 ± 0,011 | 15/5/0/0 | 17 |
| ZN | C2 | Difícil A | 0 | - | 0,516 ± 0,002 | 0/20/0/0 | 11 ensaios |
| AG | C2 | Difícil A | 97 | 32,32 ± 0,07 | 0,242 ± 0,009 | 97/3/0/0 | 708 |

**Wilcoxon pareado no erro RMS** (bilateral, exato; pareado por semente de teste, no AG com a média dos cinco conjuntos; diferença = AG menos a outra equipe; sem correção para comparações múltiplas):

| Cond. | Pista | Comparação | n | W+ | W- | p | Mediana da diferença | Leitura a 5% |
|---|---|---|---|---|---|---|---|---|
| C1 | Média A | AG x Manual | 20 | 0,0 | 210,0 | 1,91e-6 | -0,1736 | AG com erro menor |
| C1 | Difícil A | AG x Manual | 20 | 0,0 | 210,0 | 1,91e-6 | -0,1024 | AG com erro menor |
| C2 | Média A | AG x ZN | 20 | 0,0 | 210,0 | 1,91e-6 | -0,4876 | AG com erro menor |
| C2 | Média A | AG x Manual | 20 | 0,0 | 210,0 | 1,91e-6 | -0,0731 | AG com erro menor |
| C2 | Difícil A | AG x ZN | 20 | 0,0 | 210,0 | 1,91e-6 | -0,2741 | AG com erro menor |
| C2 | Difícil A | AG x Manual | 20 | 0,0 | 210,0 | 1,91e-6 | -0,1078 | AG com erro menor |

**Campeonato** (Competidor com os ganhos de C1; Profissional, que é real a 2,5 m/s, com os de C2, sintonizados a 1,5 m/s):

| Nível | Posição | Equipe | Etapas vencidas na corrida limpa | Etapas completas correndo todas | Tempo total (s) | Medalha | Etapas (1 = completa) |
|---|---|---|---|---|---|---|---|
| Competidor | 1 | Manual | 8 de 8 | 8 de 8 | 116,93 | ouro | 11111111 |
| Competidor | 2 | Algoritmo genético | 8 de 8 | 8 de 8 | 116,99 | ouro | 11111111 |
| Competidor | 3 | Base | 0 de 8 | 0 de 8 | - | - | 00000000 |
| Profissional | 1 | Algoritmo genético | 4 de 8 | 4 de 8 | 28,28 | bronze | 11110000 |
| Profissional | 2 | Manual | 2 de 8 | 2 de 8 | 9,48 | - | 11000000 |
| Profissional | 3 | Base | 0 de 8 | 0 de 8 | - | - | 00000000 |
| Profissional | 4 | Ziegler-Nichols | 0 de 8 | 0 de 8 | - | - | 00000000 |

**Expectativa:** não havia uma previsão numérica; os resultados estão acima.

**Falhas e avisos:** C1: equipe ZN ausente (Mesmo com Kp muito pequeno a oscilação não diminui: não há ganho crítico (o robô é instável com só o termo P)).

## Capturas da interface

Geradas sem janela (chrome, WebGL por software), 1600 x 900 com fator de escala 2, em comum/telas/: pilotar_media_a.png, ziegler_nichols_ensaio.png, algoritmo_genetico.png e modo_avancado_parametros.png.
A captura do algoritmo genético usa os padrões da interface (até 30 gerações), e não a configuração da A7.
Erros de página: nenhum.
