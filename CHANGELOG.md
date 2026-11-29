# Histórico de versões

Formato baseado em "Keep a Changelog"; versões seguem o versionamento semântico.

## [0.3.0] - 2026-11-29

### Adicionado
- Aba Algoritmo genético: faixa de busca sugerida por Ziegler-Nichols, população aleatória ou semeada, aptidão com controle rápido ou suave.
- Avaliação em Web Worker; os melhores indivíduos correm semitransparentes na pista e o melhor em cor sólida.
- Gráficos de convergência e de dispersão Kp x Kd, modo rápido e exportação CSV por geração e por indivíduo.

## [0.2.0] - 2026-11-29

### Adicionado
- Pistas difícil (com dois cruzamentos) e de sintonia (reta com robô deslocado).
- Validador das regras de pista e ferramenta de projeto que fecha o circuito.
- Aba Ziegler-Nichols: busca automática animada, modo guiado e tabela do segundo método.
- Histórico de voltas salvo no navegador, exportável em CSV.

### Alterado
- Leitura dos sensores com suavização gaussiana da borda da linha, o que deixa o erro quase linear com o desvio.

## [0.1.0] - 2026-11-29

### Adicionado
- Cena 3D com câmera de cima (ortográfica), livre e que segue o robô, com transições suaves.
- Pistas fácil e média descritas por retas e arcos.
- Robô diferencial com motores de primeira ordem, barra de 8 sensores e erro normalizado.
- PID discreto com atraso, saturação e zona morta; gráficos de e(t) e das parcelas P, I e D.
- Métricas da volta, temas de pista, loop ou parada ao fim da volta e trilha do caminho.
- Publicação no GitHub Pages por GitHub Actions.
