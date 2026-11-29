# Histórico de versões

Formato baseado em "Keep a Changelog"; versões seguem o versionamento semântico.

## [2.0.0] - 2026-11-29

### Alterado (incompatível)
- Sair da pista ou andar na contramão termina a volta: em "Repetir" o robô recomeça da largada, em "Parar" a corrida acaba. O robô não é mais recolocado sobre a linha.
- Aptidão do AG: volta incompleta vale 2 + (1 - fração percorrida); a penalidade por saída foi removida.
- Os experimentos do artigo saíram do site e foram para a branch `artigo`.

### Adicionado
- Seis pistas novas, duas por nível, com grades de cruzamentos, laços, S e pentes de curvas em U.
- Modo Básico (padrão) e Avançado.
- Janela de configurações com simulação, robô, aparência, histórico, manual com glossário e equações, e créditos.
- Robô 3D detalhado com cinco modelos prontos, cores e peças trocáveis.
- Avisos de confirmação com desfazer, diálogo próprio de confirmação e legendas de gráfico clicáveis.
- Painel lateral redimensionável e recolhível; ícones e equações em notação matemática.
- AG: faixa automática no modo básico, gerações mostradas em sequência, cores por resultado e progresso de cada indivíduo.
- Ziegler-Nichols: câmera que segue o ensaio e pista travada indicada no cabeçalho.

### Alterado
- Padrões: velocidade base 1,5 m/s (até 4 m/s), L = 150 mm, saturação em 3,5 m/s, Kp = 1,0 e Kd = 0,03.
- Gráficos antes dos parâmetros; limites e tipos de controle revisados (semente e população como campo numérico).

## [1.0.0] - 2026-11-29

### Adicionado
- Modo experimento E1 a E4, no painel Experimentos (Web Worker) e em `npm run experimentos`, com CSV e JSON de metadados.
- Sintonia manual de referência documentada para os experimentos.
- Aba Desafios: volta sem sair, menor tempo com recorde local e sequência só P, P + D e PID completo.
- Testes de reprodutibilidade dos experimentos e de concordância com o critério de Routh.
- README completo: modelo, estrutura do código, reprodução dos experimentos e limitações.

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
