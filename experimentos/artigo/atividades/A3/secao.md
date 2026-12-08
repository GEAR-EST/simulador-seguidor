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

**Expectativa:** o integrador reduz o módulo do erro médio na curva (Ki moderado contra Ki = 0): concordou. Acúmulo durante a saturação: a saturação atingiu no máximo 0,15% das amostras; entre saturação ligada e desligada o erro RMS mudou no máximo 0,0008. Com Ki = 30 não houve perda de voltas. **Estes dados não mostram acúmulo do integrador por saturação.**

**Falhas:** nenhuma de execução. O simulador não tem anti-acúmulo (anti-windup).
