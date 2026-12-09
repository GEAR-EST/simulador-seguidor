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
