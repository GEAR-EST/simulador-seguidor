# Experimentos do artigo (simulador 2.3.4)

Oito atividades executadas sobre o núcleo do simulador, sem alterar o comportamento nem os valores padrão.

## Preparação

```powershell
npm install
```

```powershell
python -m pip install -r experimentos/artigo/requirements.txt
```

As capturas da interface usam o Chrome ou o Edge já instalados.

## Comandos

```powershell
npm run atividades
```

```powershell
npm run atividade -- A5
```

```powershell
npm run atividades:figuras
```

O primeiro roda tudo (dados, tabelas, reprodutibilidade, capturas, figuras e relatório); o segundo, uma atividade; o terceiro, só as figuras.

## Saídas

- `atividades/A1` a `A8`: CSV, JSON, tabelas `.tex` e figuras (`.pdf` e `.png`).
- `atividades/comum/`: `metadados.json`, `reprodutibilidade.json` e `telas/`.
- `atividades/RELATORIO.md`: parâmetros, números e falhas de cada atividade.

A sintonia manual está descrita em `MANUAL_INSTRUCOES.md`.
