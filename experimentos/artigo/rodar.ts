/**
 * Executa as atividades do artigo sem interface.
 *   npm run atividades            todas, mais figuras e reprodutibilidade
 *   npm run atividade -- A5       uma só (as dependências ausentes rodam antes)
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { arch, cpus, platform, release } from 'node:os';
import { join } from 'node:path';
import { VERSAO } from '../../src/nucleo/versao';
import { a1, a2, a3 } from './a1_a3';
import { a4, a5, a6, buscarZN, linhasEnsaios } from './a4_a6';
import { a7, a8, buscarAG } from './a7_a8';
import { PASTA_ATIVIDADES, PASTA_COMUM, SEMENTES, condicao, gravarJSON, lerJSON, num, tabelaMd, type SaidaAtividade } from './comum';

const ATIVIDADES: Record<string, () => SaidaAtividade> = { A1: a1, A2: a2, A3: a3, A4: a4, A5: a5, A6: a6, A7: a7, A8: a8 };
const DEPENDENCIAS: Record<string, string[]> = { A2: ['A1'], A3: ['A2'] };

const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim();

interface Registro {
  sementes: unknown;
  parametros: unknown;
  commit: string;
  codigo_modificado: boolean;
  data: string;
  duracao_s: number;
}
interface Metadados {
  versao: string;
  node: string;
  sistema: string;
  atividades: Record<string, Registro>;
}

mkdirSync(PASTA_COMUM, { recursive: true });
const metadados: Metadados = {
  versao: VERSAO,
  node: process.version,
  sistema: `${platform()} ${release()} ${arch()}, ${cpus()[0].model.trim()}`,
  atividades: lerJSON<Metadados>('comum', 'metadados.json')?.atividades ?? {},
};
const commit = git('rev-parse', 'HEAD');
/** Indica se o código (fora as saídas geradas) difere do commit. */
const modificado = git('status', '--porcelain', '--', 'src', 'experimentos/artigo/*.ts').length > 0;

const feitas = new Set<string>();
function executar(id: string): void {
  if (feitas.has(id)) return;
  for (const dep of DEPENDENCIAS[id] ?? []) {
    if (!existsSync(join(PASTA_ATIVIDADES, dep, 'resumo.json'))) executar(dep);
  }
  process.stdout.write(`${id} ... `);
  const inicio = performance.now();
  const saida = ATIVIDADES[id]();
  const duracao = (performance.now() - inicio) / 1000;
  feitas.add(id);
  writeFileSync(join(PASTA_ATIVIDADES, id, 'secao.md'), saida.relatorio, 'utf8');
  metadados.atividades[id] = {
    sementes: saida.sementes, parametros: saida.parametros, commit, codigo_modificado: modificado, data: new Date().toISOString(), duracao_s: duracao,
  };
  gravarJSON('comum', 'metadados.json', metadados);
  console.log(`${duracao.toFixed(1)} s`);
}

/** Repete a A4 (ideal a 1,5 m/s) e uma busca da A7 e compara os resultados byte a byte. */
function reprodutibilidade(): void {
  process.stdout.write('Reprodutibilidade ... ');
  const c4 = condicao('ideal', 1.5);
  const zn = () => {
    const b = buscarZN(c4.robo, c4.controle);
    return JSON.stringify({ ku: b.resultado.ku, pu: b.resultado.pu, ensaios: linhasEnsaios(b), melhor: b.melhor });
  };
  const c7 = condicao('ideal', 2.5);
  const ag = () => JSON.stringify(buscarAG(c7, SEMENTES.ag[0], 0.5, false).historico);
  const resultado = { A4_ideal_1_5: zn() === zn(), A7_semente_1: ag() === ag() };
  gravarJSON('comum', 'reprodutibilidade.json', resultado);
  console.log(JSON.stringify(resultado));
}

function relatorio(): void {
  const rep = lerJSON<Record<string, boolean>>('comum', 'reprodutibilidade.json');
  const linhas = Object.entries(metadados.atividades).sort(([a], [b]) => a.localeCompare(b));
  const secoes = Object.keys(ATIVIDADES)
    .map((id) => join(PASTA_ATIVIDADES, id, 'secao.md'))
    .filter((f) => existsSync(f))
    .map((f) => readFileSync(f, 'utf8'));
  let capturas = '';
  const arquivoCapturas = join(PASTA_COMUM, 'capturas.md');
  if (existsSync(arquivoCapturas)) capturas = readFileSync(arquivoCapturas, 'utf8');
  const texto = [
    '# Relatório das atividades',
    '',
    `Simulador ${metadados.versao}, Node ${metadados.node}, ${metadados.sistema}. Gerado por experimentos/artigo/rodar.ts; os detalhes estão em comum/metadados.json.`,
    '',
    'Convenções: as voltas de teste usam 20 sementes fixas por pista, nunca usadas em sintonia e iguais para todas as configurações da mesma pista (comparação pareada). O tempo limite de cada volta é 3 vezes o comprimento dividido pela velocidade base. Erro RMS é adimensional (erro normalizado de -1 a 1).',
    '',
    tabelaMd(['Atividade', 'Commit', 'Duração (s)'], linhas.map(([id, r]) => [id, `${r.commit.slice(0, 7)}${r.codigo_modificado ? ' (modificado)' : ''}`, num(r.duracao_s, 1)])),
    '',
    rep
      ? `**Reprodutibilidade:** A4 (ideal a 1,5 m/s) repetida com a mesma semente: ${rep.A4_ideal_1_5 ? 'idêntica' : 'DIFERENTE'}. Busca da A7 (semente 1, s = 0,5) repetida: ${rep.A7_semente_1 ? 'idêntica' : 'DIFERENTE'}.`
      : '**Reprodutibilidade:** não verificada nesta execução.',
    '',
    ...secoes,
    capturas,
  ].join('\n');
  writeFileSync(join(PASTA_ATIVIDADES, 'RELATORIO.md'), texto, 'utf8');
}

const pedidas = process.argv.slice(2).map((a) => a.toUpperCase());
if (pedidas.includes('RELATORIO')) {
  relatorio();
} else {
  const invalidas = pedidas.filter((p) => !(p in ATIVIDADES));
  if (invalidas.length) {
    console.error(`Atividade desconhecida: ${invalidas.join(', ')}. Use A1 a A8.`);
    process.exit(1);
  }
  const inicio = performance.now();
  for (const id of pedidas.length ? pedidas : Object.keys(ATIVIDADES)) executar(id);
  if (!pedidas.length) reprodutibilidade();
  relatorio();
  console.log(`Total: ${((performance.now() - inicio) / 1000).toFixed(1)} s`);
}
