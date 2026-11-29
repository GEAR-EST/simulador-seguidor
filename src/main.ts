import './estilo.css';
import { Aplicacao } from './ui/aplicacao';
import { criarAbaPilotar } from './ui/abas/pilotar';
import { criarAbaRobo } from './ui/abas/robo';

const app = new Aplicacao();
app.registrarAba(criarAbaPilotar(app));
app.registrarAba(criarAbaRobo(app));
