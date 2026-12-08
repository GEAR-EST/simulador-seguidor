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
