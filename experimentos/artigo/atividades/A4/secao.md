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
