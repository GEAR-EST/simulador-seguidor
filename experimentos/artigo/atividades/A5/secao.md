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
