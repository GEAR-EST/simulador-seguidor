# Sintonia manual: protocolo

A equipe Manual da atividade 8 usa os ganhos que uma pessoa ajusta na interface, seguindo este protocolo.

## Antes de começar

1. Inicie o simulador (`npm run dev`) e abra o endereço mostrado no terminal.
2. Anote, antes de tocar nos controles, a experiência prévia com PID (por exemplo: nenhuma; vista em aula; já sintonizou um robô real).
3. Não consulte os resultados das atividades (RELATORIO.md, figuras ou tabelas) antes de terminar: eles revelam ganhos bons.

## Para cada condição

| Condição | Modo | Velocidade base |
|---|---|---|
| C1 | Ideal | 2,5 m/s |
| C2 | Real | 1,5 m/s |

1. Escolha a pista **Média A**, o modo e a velocidade da condição.
2. Defina os ganhos iniciais: **Kp = 0,5**, **Ki = 0** e **Kd = 0**.
3. Deixe o fim de volta em **Parar** (uma volta por tentativa).
4. Em Configurações, Histórico, apague o histórico (exporte antes se quiser guardar o que já havia).
5. Marque o horário. Ajuste os ganhos e rode uma volta por tentativa, por no máximo **10 minutos**. Use apenas a aba Pilotar: sem Ziegler-Nichols e sem algoritmo genético.
6. Ao terminar, em Configurações, Histórico, use **Exportar CSV** e salve o arquivo como `experimentos/artigo/historico_manual_C1.csv` (ou `_C2.csv`).
7. Registre em `experimentos/artigo/ganhos_manuais.json`:
   - `kp`, `ki`, `kd`: os ganhos finais escolhidos;
   - `tentativas`: número de voltas rodadas (linhas do CSV);
   - `tempo_min`: tempo gasto, em minutos;
   - `arquivo_historico`: nome do CSV.

Preencha também `participante_experiencia_previa_pid`. Use ponto como separador decimal no JSON.

## Depois

Rode a atividade 8 e as figuras de novo:

```powershell
npm run atividade -- A8
```

```powershell
npm run atividades:figuras
```

Enquanto `kp`, `ki` e `kd` de uma condição estiverem como `null` (ou o arquivo não existir), a atividade 8 roda sem a equipe Manual nessa condição e registra o aviso no relatório.
