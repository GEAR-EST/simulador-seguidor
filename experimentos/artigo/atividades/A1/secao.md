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
