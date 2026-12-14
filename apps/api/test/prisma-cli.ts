import { ExecFileSyncOptions, execFileSync } from 'child_process';

/**
 * Roda a CLI do Prisma com o Node atual, sem passar por `npx`.
 * No Windows, o `npx` não entende os atalhos de `.bin` que o pnpm gera.
 */
export function rodarPrisma(args: string[], opcoes: ExecFileSyncOptions = {}): string {
  const cli = require.resolve('prisma/build/index.js');
  const saida = execFileSync(process.execPath, [cli, ...args], {
    cwd: process.cwd(),
    ...opcoes,
  });
  return saida ? saida.toString() : '';
}
