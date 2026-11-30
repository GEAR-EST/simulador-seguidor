import 'katex/dist/katex.min.css';
import './estilo.css';
import { Historico } from './ui/abas/historico';
import { criarAbaCampeonato } from './ui/abas/campeonato';
import { criarAbaGenetico } from './ui/abas/genetico';
import { criarAbaPilotar } from './ui/abas/pilotar';
import { criarAbaZN } from './ui/abas/zieglerNichols';
import { Aplicacao } from './ui/aplicacao';
import { criarConfiguracoes } from './ui/configuracoes';
import { aplicarModoInicial } from './ui/modo';

aplicarModoInicial();
const app = new Aplicacao();
const historico = new Historico();
app.registrarAba(criarAbaPilotar(app));
app.registrarAba(criarAbaZN(app));
app.registrarAba(criarAbaGenetico(app));
app.registrarAba(criarAbaCampeonato(app));
app.abrirConfiguracoes = criarConfiguracoes(app, historico);
