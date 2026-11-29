# Simulador - Seguidor de Linha

Simulador 3D de um robô seguidor de linha controlado por PID, feito para o ensino de controle clássico. O site roda no navegador, sem instalação, sem contas e sem rastreamento.

## Situação

Etapa 1 concluída: cena 3D com três câmeras, pistas fácil e média, robô com sensores, PID manual com gráficos e métricas, temas de pista e loop ou parada ao fim da volta.

## Como rodar

Requisitos: Node.js 20 ou mais recente.

```bash
npm install
npm run dev
```

Abra o endereço mostrado no terminal (por padrão `http://localhost:5173/simulador-seguidor/`).

Outros comandos:

```bash
npm test         # testes (Vitest)
npm run build    # gera o site estático em dist/
npm run preview  # serve a pasta dist/
```

## Como publicar

O workflow `.github/workflows/pages.yml` roda os testes, gera o site e publica no GitHub Pages a cada envio para `main`. No repositório, em Settings, Pages, escolha "GitHub Actions" como origem. A opção `base` em `vite.config.ts` precisa ter o nome do repositório (`/simulador-seguidor/`).

## Licença

MIT. Veja `LICENSE`.
