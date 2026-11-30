# Histórico de versões

Formato baseado em "Keep a Changelog"; versões seguem o versionamento semântico.

## [2.3.4] - 2026-11-30

### Corrigido
- Com a velocidade evoluindo no AG, aplicar o melhor robô leva também a velocidade para a aba Pilotar. O botão "Aplicado" agora confere a velocidade, e não só os ganhos; antes, com os mesmos ganhos e outra velocidade, ele não deixava aplicar de novo.
- A velocidade aplicada vai sem arredondar, para a volta na aba Pilotar ser a mesma avaliada pelo AG.
- "Voltar ao robô do treino" mantém a velocidade encontrada pelo AG quando ela evoluiu.
- Na temporada de velocidade fixa, o aviso de aplicação diz que a velocidade ficou fixa.

### Adicionado
- Testes que garantem que a velocidade fixa do campeonato não pode ser trocada pela velocidade do AG, pela inscrição nem por desfazer ou restaurar.

## [2.3.3] - 2026-11-30

### Corrigido
- Os deslizantes de Kp, Ki e Kd na aba Pilotar vão até 10, 30 e 0,5, a mesma faixa de busca do AG (antes o Kp parava em 4 e não cabia os ganhos que o AG costuma achar). O campo numérico continua aceitando valores maiores.
- Ki aparece com três casas decimais na aba Pilotar, como no AG e no Ziegler-Nichols.

## [2.3.2] - 2026-11-30

### Alterado
- A faixa de busca dos ganhos do AG passa a ser fixa, igual para o robô ideal e o real: Kp de 0 a 10, Ki de 0 a 30 e Kd de 0 a 0,5. A sugestão a partir do Ziegler-Nichols foi removida, porque dependia da condição em que o ZN foi feito.
- A tabela da faixa só aparece no modo avançado, com o botão "Restaurar padrão"; o modo básico usa sempre a faixa padrão.

## [2.3.1] - 2026-11-30

### Corrigido
- Ganhos do AG que completavam a volta no treino e falhavam na aba Pilotar: cada robô agora corre com 3 sorteios de ruído (1 a 5 no modo avançado) e a aptidão é a do pior, para que vença quem funciona com qualquer ruído, não por sorte.

### Adicionado
- Teste de robustez: ao fim de cada geração, o melhor robô corre 20 voltas com sorteios de ruído novos; o cartão mostra quantas completou e avisa quando ele é frágil. O mesmo teste aparece ao clicar num ponto do gráfico de Pareto.

## [2.3.0] - 2026-11-30

### Adicionado
- Níveis Elite (ideal a 5 m/s) e Lenda (real a 3,5 m/s), com tempo limite de 2 vezes o tempo de referência por etapa.
- Categoria de velocidade livre (ideal e real): a velocidade base faz parte da sintonia, o AG pode evoluí-la, e o ranking é pelo menor tempo total, com coluna de recorde e diferença por etapa no placar.

### Alterado
- Competidor passa a ser ideal a 2,5 m/s e Profissional real a 2,5 m/s.
- Os recordes do campeonato foram zerados, porque as velocidades dos níveis mudaram.

## [2.2.0] - 2026-11-30

### Adicionado
- Aba Campeonato: níveis prontos, condições travadas na temporada, equipes Base, Manual, Ziegler-Nichols e AG, oito etapas em sequência, placar, retentativas, troféus para a corrida limpa e recordes.
- Aviso no AG quando o robô mudou desde o treino, com opção de voltar ao robô do treino.
- Explicação, na aba ZN, de por que os ganhos de Ziegler-Nichols falham no robô real.

### Alterado
- Ganhos padrão viram a linha de base: Kp 0,5, Ki 0, Kd 0 a 1 m/s.
- Pistas extremas maiores, com excursões pelo meio da placa (Extrema A com 78,9 m, Extrema B com 60,8 m).
- Câmera com zoom e câmera que segue acompanham o robô mais rápido.
- Glossário do manual com linhas separando as células.

### Corrigido
- Busca automática do ZN ficava ensaiando Kp = 0 quando o primeiro ensaio já não amortecia (por exemplo, a 2,5 m/s); agora desce Kp, ajusta a duração do ensaio e tem limite de ensaios. A reta de sintonia passou a ter 30 m.
- Uma volta completa podia ter aptidão maior que 2 com a velocidade evoluindo; o termo de tempo agora é limitado.

## [2.1.0] - 2026-11-29

### Adicionado
- Robô Ideal ou Real no cabeçalho: o Real tem motor mais lento, mais ruído, atraso de 2 amostras, zona morta e rodas limitadas a 4 m/s.
- Pistas Extrema A e B, com S, grampos e chicanes no raio mínimo e grade de cruzamentos.
- AG: velocidade base como quarto gene opcional, gráfico de Pareto com todos os robôs avaliados, melhor PID em destaque, navegação geração a geração e cartão de treino com o estado da busca.
- Vista de cima com zoom pela roda do mouse, acompanhamento do robô e botão Recentralizar.
- Aviso de limite do motor e porcentagem do tempo com rodas saturadas na aba Pilotar.
- Opção de apagar todos os dados salvos no navegador.

### Alterado
- Velocidade base até 8 m/s.
- Ziegler-Nichols: Ku vem do ensaio mais perto da oscilação sustentada; Kp ensaiado até 200.
- Faixa automática do AG: Kp até 5 Ku, Ki até 3 vezes e Kd até 15 vezes os ganhos PID de ZN.
- A aba AG não roda sozinha ao ser aberta.
- Tabela do Ziegler-Nichols explicada, com as equações em linhas e o botão Aplicado.
- Tempos de volta registram todas as tentativas, inclusive no modo Parar e as inválidas, com botão Limpar.
- Avisos no canto inferior esquerdo, no máximo 3; painel lateral mais largo (540 px).
- A engrenagem abre em Aparência; Placa azul é o modelo padrão.

### Removido
- Aba Desafios.

### Corrigido
- Painel lateral recolhido ficava com 1 px e os ícones vazavam sobre a pista.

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
