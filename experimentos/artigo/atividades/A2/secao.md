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
