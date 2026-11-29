import './estilo.css';
import { Aplicacao } from './ui/aplicacao';
import { criarAbaDesafios } from './ui/abas/desafios';
import { criarAbaExperimentos } from './ui/abas/experimentos';
import { criarAbaGenetico } from './ui/abas/genetico';
import { Historico, criarAbaHistorico } from './ui/abas/historico';
import { criarAbaPilotar } from './ui/abas/pilotar';
import { criarAbaRobo } from './ui/abas/robo';
import { criarAbaZN } from './ui/abas/zieglerNichols';

const app = new Aplicacao();
const historico = new Historico();
app.registrarAba(criarAbaPilotar(app));
app.registrarAba(criarAbaZN(app));
app.registrarAba(criarAbaGenetico(app));
app.registrarAba(criarAbaDesafios(app));
app.registrarAba(criarAbaRobo(app));
app.registrarAba(criarAbaHistorico(app, historico));
app.registrarAba(criarAbaExperimentos(app));
