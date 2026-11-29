/**
 * Aba Desafios: volta sem sair, menor tempo (recorde local) e a sequência
 * guiada só P, P + D e PID completo.
 */
import type { Aba, Aplicacao } from '../aplicacao';
import { avisar, botao, confirmar, criarObservar, criarSecao, el, num } from '../componentes';

interface Recorde {
  tempo: number;
  kp: number;
  ki: number;
  kd: number;
  v_base: number;
  data: string;
}

interface EstadoDesafios {
  semSair: Record<string, boolean>;
  recordes: Record<string, Recorde>;
  sequencia: boolean[];
}

const CHAVE = 'seguidor.desafios.v1';

const ETAPAS = [
  {
    titulo: 'Só P',
    ganhos: { kp: 0.6, ki: 0, kd: 0 },
    texto: 'Com Ki = Kd = 0, aumente Kp até o robô fazer todas as curvas. Observe a oscilação do erro em torno de zero nas retas: quanto maior Kp, maior a oscilação.',
    cumpre: (g: { kp: number; ki: number; kd: number }) => g.kp > 0 && g.ki === 0 && g.kd === 0,
  },
  {
    titulo: 'P + D',
    ganhos: { kp: 1.0, ki: 0, kd: 0.03 },
    texto: 'Acrescente Kd e compare o gráfico de e(t) com a etapa anterior: o termo D reage à variação do erro e amortece a oscilação.',
    cumpre: (g: { kp: number; ki: number; kd: number }) => g.kp > 0 && g.ki === 0 && g.kd > 0,
  },
  {
    titulo: 'PID completo',
    ganhos: { kp: 1.0, ki: 2, kd: 0.03 },
    texto: 'Acrescente Ki: o desvio nas curvas longas diminui. Com a saturação ligada e Ki alto, a soma do erro cresce demais nas curvas (acúmulo do integrador) e o robô passa da linha na saída delas.',
    cumpre: (g: { kp: number; ki: number; kd: number }) => g.kp > 0 && g.ki > 0 && g.kd > 0,
  },
];

export function criarAbaDesafios(app: Aplicacao): Aba {
  const raiz = el('div', {});
  let estado: EstadoDesafios = { semSair: {}, recordes: {}, sequencia: [false, false, false] };
  try {
    estado = { ...estado, ...(JSON.parse(localStorage.getItem(CHAVE) ?? '{}') as Partial<EstadoDesafios>) };
  } catch {
    // Sem armazenamento: começa do zero.
  }
  const salvar = () => {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(estado));
    } catch {
      // Sem armazenamento: mantém só na memória.
    }
    desenhar();
  };

  criarObservar(raiz, [
    'Os desafios valem para voltas na aba Pilotar. Uma volta válida é completa e sem saídas de pista.',
    'O recorde fica salvo apenas neste navegador, por pista.',
  ]);

  const secSemSair = criarSecao(raiz, 'Complete uma volta sem sair');
  const listaSemSair = el('div', { class: 'linha-botoes' });
  secSemSair.append(el('p', { class: 'texto-apoio' }, 'Complete uma volta válida em cada pista.'), listaSemSair);

  const secRecorde = criarSecao(raiz, 'Menor tempo', [
    botao('Zerar', async () => {
      if (await confirmar('Zerar recordes', 'Os recordes de todas as pistas serão apagados deste navegador. Não é possível desfazer.', 'Zerar recordes', true)) {
        estado.recordes = {};
        salvar();
        avisar('Recordes apagados.', 'sucesso');
      }
    }, 'botao pequeno perigo', '', 'lixeira'),
  ]);
  const tabelaRecordes = el('table', { class: 'tabela' });
  secRecorde.appendChild(tabelaRecordes);

  const secSeq = criarSecao(raiz, 'Sequência guiada', [
    botao('Recomeçar', () => {
      estado.sequencia = [false, false, false];
      salvar();
      avisar('Sequência guiada recomeçada.', 'info');
    }, 'botao pequeno', '', 'reiniciar'),
  ]);
  secSeq.appendChild(el('p', { class: 'texto-apoio' }, 'Em cada etapa, prepare os ganhos de partida, ajuste na aba Pilotar e complete uma volta na pista escolhida.'));
  const cartoesSeq = ETAPAS.map((e, i) => {
    const etiqueta = el('span', { class: 'etiqueta' });
    const preparar = botao('Preparar ganhos', () => {
      app.loja.aplicarGanhos(e.ganhos, 'manual', true);
      app.mostrarAba('pilotar');
      avisar(`Etapa ${i + 1} (${e.titulo}): ganhos de partida aplicados. Ajuste e inicie.`, 'sucesso');
    }, 'botao pequeno');
    const cartao = el('div', { class: 'cartao', style: 'margin-bottom: 8px' },
      el('div', { style: 'display: flex; justify-content: space-between; align-items: center; gap: 8px' }, el('strong', {}, `${i + 1}. ${e.titulo}`), etiqueta),
      el('p', { class: 'texto-apoio', style: 'margin: 6px 0' }, e.texto),
      preparar);
    secSeq.appendChild(cartao);
    return { etiqueta, preparar };
  });

  function desenhar() {
    listaSemSair.innerHTML = '';
    for (const p of app.pistas.values()) {
      if (!p.def.fechada) continue;
      const ok = !!estado.semSair[p.def.id];
      listaSemSair.appendChild(el('span', { class: `etiqueta ${ok ? 'ok' : ''}` }, `${p.def.nome}: ${ok ? 'cumprido' : 'pendente'}`));
    }
    tabelaRecordes.innerHTML = '';
    tabelaRecordes.appendChild(el('tr', {}, ...['Pista', 'Tempo (s)', 'Kp', 'Ki', 'Kd', 'v (m/s)'].map((c) => el('th', {}, c))));
    for (const p of app.pistas.values()) {
      if (!p.def.fechada) continue;
      const r = estado.recordes[p.def.id];
      tabelaRecordes.appendChild(
        el('tr', {}, el('td', {}, p.def.nome),
          el('td', {}, r ? num(r.tempo, 3) : '-'), el('td', {}, r ? num(r.kp, 3) : '-'), el('td', {}, r ? num(r.ki, 3) : '-'),
          el('td', {}, r ? num(r.kd, 4) : '-'), el('td', {}, r ? num(r.v_base, 2) : '-')),
      );
    }
    ETAPAS.forEach((_, i) => {
      const feito = estado.sequencia[i];
      const liberada = i === 0 || estado.sequencia[i - 1];
      cartoesSeq[i].etiqueta.textContent = feito ? 'concluída' : liberada ? 'em andamento' : 'bloqueada';
      cartoesSeq[i].etiqueta.className = `etiqueta ${feito ? 'ok' : liberada ? 'destaque' : ''}`;
      cartoesSeq[i].preparar.disabled = !liberada;
    });
  }

  app.aoFimVolta.add((r, sim) => {
    if (!app.emPilotar || !r.completa) return;
    const id = sim.pista.def.id;
    let mudou = false;
    if (r.valida && !estado.semSair[id]) {
      estado.semSair[id] = true;
      mudou = true;
      avisar(`Desafio cumprido: volta sem sair na pista ${sim.pista.def.nome}`, 'ok');
    }
    const atual = estado.recordes[id];
    if (r.valida && (!atual || r.tempo < atual.tempo)) {
      estado.recordes[id] = {
        tempo: r.tempo, kp: sim.pid.kp, ki: sim.pid.ki, kd: sim.pid.kd, v_base: sim.controle.velocidadeBase, data: new Date().toISOString(),
      };
      mudou = true;
      if (atual) avisar(`Novo recorde na pista ${sim.pista.def.nome}: ${num(r.tempo, 3)} s`, 'ok');
    }
    const g = { kp: sim.pid.kp, ki: sim.pid.ki, kd: sim.pid.kd };
    const proxima = estado.sequencia.findIndex((f) => !f);
    if (proxima >= 0 && ETAPAS[proxima].cumpre(g)) {
      estado.sequencia[proxima] = true;
      mudou = true;
      avisar(`Etapa "${ETAPAS[proxima].titulo}" concluída`, 'ok');
    }
    if (mudou) salvar();
  });

  desenhar();
  return { id: 'desafios', titulo: 'Desafios', icone: 'trofeu', raiz };
}
