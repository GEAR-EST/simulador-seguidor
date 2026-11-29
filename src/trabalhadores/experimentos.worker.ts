/**
 * Worker do modo experimento: executa E1 a E4 sem travar a interface.
 */
import { executarExperimentos, type ConfigExperimentos, type IdExperimento, type PistasExperimento, type ResultadoExperimentos } from '../nucleo/experimentos';

export type MensagemParaExperimentos = { ids: IdExperimento[]; pistas: PistasExperimento; config: Partial<ConfigExperimentos> };
export type MensagemDosExperimentos =
  | { tipo: 'progresso'; texto: string }
  | { tipo: 'fim'; resultado: ResultadoExperimentos }
  | { tipo: 'erro'; texto: string };

const escopo = self as unknown as { postMessage(m: MensagemDosExperimentos): void; onmessage: ((ev: MessageEvent<MensagemParaExperimentos>) => void) | null };

escopo.onmessage = (ev) => {
  const { ids, pistas, config } = ev.data;
  try {
    const resultado = executarExperimentos(ids, pistas, config, (texto) => escopo.postMessage({ tipo: 'progresso', texto }));
    escopo.postMessage({ tipo: 'fim', resultado });
  } catch (e) {
    escopo.postMessage({ tipo: 'erro', texto: e instanceof Error ? e.message : String(e) });
  }
};
