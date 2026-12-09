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
