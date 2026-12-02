import { execSync } from 'child_process';
import { config } from 'dotenv';
import path from 'path';
import { Client } from 'pg';

export function nomeDoBanco(databaseUrl: string): string {
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL inválida para o e2e.');
  }
  const nome = decodeURIComponent(url.pathname.replace(/^\//, '').split('/')[0] ?? '');
  if (!nome) {
    throw new Error('DATABASE_URL sem nome de banco para o e2e.');
  }
  return nome;
}

export function afirmarBancoDeTeste(databaseUrl: string): string {
  const nome = nomeDoBanco(databaseUrl);
  if (!nome.endsWith('_test')) {
    throw new Error(`Recusando prisma migrate reset: o banco "${nome}" não termina em _test.`);
  }
  return nome;
}

export default async function globalSetup(): Promise<void> {
  config({ path: path.resolve(process.cwd(), '.env.test') });
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL ausente para o e2e.');
  }

  const nomeBanco = afirmarBancoDeTeste(databaseUrl);
  console.log(`e2e: banco ${nomeBanco} termina em _test; executando prisma migrate reset`);
  const admin = new URL(databaseUrl);
  admin.pathname = '/postgres';
  const cliente = new Client({ connectionString: admin.toString() });
  await cliente.connect();
  const existe = await cliente.query('SELECT 1 FROM pg_database WHERE datname = $1', [nomeBanco]);
  if (existe.rowCount === 0) {
    await cliente.query(`CREATE DATABASE "${nomeBanco.replaceAll('"', '')}"`);
  }
  await cliente.end();

  execSync('npx prisma migrate reset --force', {
    cwd: process.cwd(),
    stdio: 'inherit',
    env: process.env,
  });
}
