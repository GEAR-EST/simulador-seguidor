/**
 * Capturas da interface em 1600 x 900 (fator de escala 2), sem janela, com WebGL
 * por software. Usa o Chrome ou o Edge já instalados; não altera o simulador.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright-core';
import { createServer } from 'vite';
import { PADRAO_CONTROLE, PADRAO_ROBO } from '../../src/nucleo/parametros';
import { PASTA_ARTIGO, PASTA_COMUM, lerJSON } from './comum';

const TELAS = join(PASTA_COMUM, 'telas');

async function abrirNavegador(): Promise<{ navegador: Browser; canal: string }> {
  const falhas: string[] = [];
  for (const canal of ['chrome', 'msedge', 'chromium']) {
    try {
      const navegador = await chromium.launch({
        channel: canal,
        headless: true,
        args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
      });
      return { navegador, canal };
    } catch (e) {
      falhas.push(`${canal}: ${(e as Error).message.split('\n')[0]}`);
    }
  }
  throw new Error(`nenhum navegador disponível (${falhas.join('; ')})`);
}

async function main(): Promise<string> {
  mkdirSync(TELAS, { recursive: true });
  const servidor = await createServer({ root: join(PASTA_ARTIGO, '..', '..'), logLevel: 'error', server: { port: 5199 } });
  await servidor.listen();
  const url = servidor.resolvedUrls!.local[0];
  const { navegador, canal } = await abrirNavegador();
  const erros: string[] = [];
  // Ganhos mostrados na aba Pilotar: os melhores da A2 no modo ideal, a 1,5 m/s.
  const a2 = lerJSON<{ melhores: { ideal: { kp: number; ki: number; kd: number } } }>('A2', 'resumo.json');
  const ganhos = a2?.melhores.ideal ?? { kp: 1.129, ki: 0, kd: 0.15 };

  async function abrir(velocidadeBase: number): Promise<Page> {
    const contexto = await navegador.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2, locale: 'pt-BR' });
    const parametros = {
      robo: PADRAO_ROBO, controle: { ...PADRAO_CONTROLE, ...ganhos, velocidadeBase }, origem: 'manual', modoFisico: 'ideal',
    };
    await contexto.addInitScript((p) => localStorage.setItem('seguidor.parametros.v2', p), JSON.stringify(parametros));
    const pagina = await contexto.newPage();
    pagina.on('pageerror', (e) => erros.push(e.message));
    await pagina.goto(url, { waitUntil: 'networkidle' });
    const webgl = await pagina.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
    if (!webgl) throw new Error('WebGL indisponível sem interface');
    await pagina.addStyleTag({ content: '#avisos { display: none !important; }' });
    await pagina.selectOption('#sel-pista', 'media');
    return pagina;
  }
  const foto = async (pagina: Page, nome: string) => {
    await pagina.screenshot({ path: join(TELAS, nome) });
    await pagina.context().close();
    console.log(`telas/${nome}`);
  };

  try {
    let p = await abrir(1.5);
    await p.click('#bt-executar');
    // A renderização por software é lenta: espera os gráficos de 5 s encherem.
    await p.waitForTimeout(22000);
    await foto(p, 'pilotar_media_a.png');

    p = await abrir(1.5);
    await p.click('#abas button[data-aba="zn"]');
    await p.getByRole('button', { name: 'Iniciar busca' }).filter({ visible: true }).click();
    // Espera alguns ensaios e fotografa no meio de um deles.
    await p.getByText(/Ensaio 5 em andamento/).waitFor({ timeout: 180000 });
    await p.waitForTimeout(1800);
    await foto(p, 'ziegler_nichols_ensaio.png');

    p = await abrir(2.5);
    await p.click('#abas button[data-aba="ag"]');
    await p.getByRole('button', { name: 'Iniciar busca' }).filter({ visible: true }).click();
    // Os avisos de geração passam rápido: vale também o de busca concluída.
    await p.getByText(/^(Geração ([6-9]|\d\d):|Busca concluída)/).first().waitFor({ timeout: 300000 });
    await p.waitForTimeout(4000);
    await foto(p, 'algoritmo_genetico.png');

    p = await abrir(1.5);
    await p.click('#grupo-modo button[data-modo="avancado"]');
    await p.click('#bt-config');
    await p.click('.janela-abas button[data-pagina="simulacao"]');
    await p.waitForTimeout(1500);
    await foto(p, 'modo_avancado_parametros.png');
  } finally {
    await navegador.close();
    await servidor.close();
  }
  return [
    '## Capturas da interface',
    '',
    `Geradas sem janela (${canal}, WebGL por software), 1600 x 900 com fator de escala 2, em comum/telas/: pilotar_media_a.png, ziegler_nichols_ensaio.png, algoritmo_genetico.png e modo_avancado_parametros.png.`,
    'A captura do algoritmo genético usa os padrões da interface (até 30 gerações), e não a configuração da A7.',
    `Erros de página: ${erros.length ? erros.join('; ') : 'nenhum'}.`,
    '',
  ].join('\n');
}

mkdirSync(PASTA_COMUM, { recursive: true });
main()
  .catch((e: Error) => `## Capturas da interface\n\nEtapa pulada: ${e.message.split('\n')[0]}\n`)
  .then((texto) => {
    writeFileSync(join(PASTA_COMUM, 'capturas.md'), texto, 'utf8');
    console.log(texto);
    process.exit(0);
  });
