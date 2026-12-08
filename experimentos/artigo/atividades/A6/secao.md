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
