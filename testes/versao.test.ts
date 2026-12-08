import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { VERSAO } from '../src/nucleo/versao';

describe('Versão', () => {
  it('a versão mostrada no simulador coincide com package.json', () => {
    const pacote = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf-8')) as { version: string };
    expect(VERSAO).toBe(pacote.version);
  });
});
