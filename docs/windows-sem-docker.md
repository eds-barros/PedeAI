# Rodar no Windows sem Docker

Passo a passo em PowerShell para o Postgres portátil, a API em `apps/api` e o web em `apps/web`. Os nomes de porta e de variável da API são os do código na main. O web segue o [PR #5](https://github.com/eds-barros/PedeAI/pull/5) (`cursor/web-windows-env-msw-2ce3`), que corrige os BUG-001, BUG-004 e BUG-006 e ainda não entrou na main. A seção [Web](#web) separa o que a main faz hoje do que passa a valer nesse merge.

O Compose usa a imagem `postgres:16`. A API escuta em `0.0.0.0` na variável `PORT`, padrão 3000 (`apps/api/src/main.ts`). O prefixo das rotas é `/api/v1`, o Swagger fica em `/api/docs` e a saúde em `GET /api/v1/health`.

## O que instalar antes

- Node.js 22 ou mais (`engines` da raiz). O site é [nodejs.org](https://nodejs.org/).
- O runtime do Visual C++ 2015–2022 x64. O ZIP de binários da EDB não sobe sem ele: [vc_redist.x64.exe](https://aka.ms/vs/17/release/vc_redist.x64.exe).
- PostgreSQL 16 em ZIP, da página [PostgreSQL Binaries](https://www.enterprisedb.com/download-postgresql-binaries) (versão 16, a mesma linha do Compose). O arquivo conferido em dezembro de 2026 é `postgresql-16.16-2-windows-x64-binaries.zip`, com checksum ao lado (`.sha256`).

Não é preciso serviço do Windows nem conta de administrador se a pasta do cluster ficar no seu perfil.

## Postgres portátil

O ZIP extrai uma pasta `pgsql` com `bin`, `lib` e `share`. Este guia guarda o cluster em `%LOCALAPPDATA%\pedeai-pgsql`.

```powershell
$zip = Join-Path $env:TEMP "postgresql-16.16-2-windows-x64-binaries.zip"
Invoke-WebRequest -Uri "https://get.enterprisedb.com/postgresql/postgresql-16.16-2-windows-x64-binaries.zip" -OutFile $zip
Invoke-WebRequest -Uri "https://get.enterprisedb.com/postgresql/postgresql-16.16-2-windows-x64-binaries.zip.sha256" -OutFile "$zip.sha256"
Get-FileHash $zip -Algorithm SHA256
Get-Content "$zip.sha256"

$extraido = Join-Path $env:TEMP "pgsql-16-zip"
Expand-Archive -Path $zip -DestinationPath $extraido -Force
$bin = Join-Path $extraido "pgsql\bin"

$raiz = Join-Path $env:LOCALAPPDATA "pedeai-pgsql"
$data = Join-Path $raiz "data"
$log = Join-Path $raiz "postgres.log"
New-Item -ItemType Directory -Force -Path $raiz | Out-Null
```

Confira se o hash do `Get-FileHash` é o do arquivo `.sha256` antes de seguir. `initdb.exe` fica em `$bin`.

A senha do superusuário `postgres` é só deste cluster. A API não usa essa conta. O usuário da aplicação é o do Compose e de `apps/api/.env.test`: `pedeai` / `pedeai`, banco `pedeai`, mais `pedeai_test` para o e2e.

```powershell
$senhaSuper = Read-Host "Senha do superusuário local postgres"
$pwFile = Join-Path $raiz "super.txt"
$utf8 = New-Object System.Text.UTF8Encoding $false
[System.IO.File]::WriteAllText($pwFile, $senhaSuper, $utf8)

& (Join-Path $bin "initdb.exe") -D $data -U postgres -A scram-sha-256 "--pwfile=$pwFile" -E UTF8 --locale=C
Remove-Item $pwFile

& (Join-Path $bin "pg_ctl.exe") -D $data -l $log start
```

`initdb` cria o cluster. `pg_ctl ... start` sobe o servidor. O log fica em `%LOCALAPPDATA%\pedeai-pgsql\postgres.log`. A porta padrão do `initdb` é 5432, a mesma de `DATABASE_URL`.

Crie o usuário e os bancos que o restante do repositório já usa:

```powershell
$env:PGPASSWORD = $senhaSuper
$psql = Join-Path $bin "psql.exe"
& $psql -h localhost -p 5432 -U postgres -c "CREATE ROLE pedeai LOGIN PASSWORD 'pedeai';"
& $psql -h localhost -p 5432 -U postgres -c "CREATE DATABASE pedeai OWNER pedeai;"
& $psql -h localhost -p 5432 -U postgres -c "CREATE DATABASE pedeai_test OWNER pedeai;"
Remove-Item Env:PGPASSWORD
```

Para parar e subir de novo na próxima sessão:

```powershell
& (Join-Path $bin "pg_ctl.exe") -D $data stop
& (Join-Path $bin "pg_ctl.exe") -D $data -l $log start
```

`$bin` e `$data` precisam estar definidos na sessão (os `Join-Path` acima).

## pnpm pelo corepack

Na raiz do clone, com o Node 22 no `PATH`:

```powershell
node -v
corepack enable
corepack prepare pnpm@10.33.4 --activate
pnpm -v
pnpm install
```

A versão `10.33.4` é o `packageManager` do `package.json` da raiz. `pnpm install` instala o workspace (`apps/*`), inclusive o web.

A API não usa esse lock. O CI e o Dockerfile rodam `npm ci` em `apps/api`, onde está o `package-lock.json`. Faça o mesmo depois de criar o `.env`.

## `.env` da API

Em `apps/api`, copie o exemplo e troque o placeholder `usuario:senha` pelo usuário criado acima. As outras linhas do exemplo continuam válidas: `JWT_ACCESS_SECRET` já tem mais de 16 caracteres, `CORS_ORIGIN` e `APP_URL` são `http://localhost:3001`, `PORT` é `3000`, `NODE_ENV` é `development`.

```powershell
Set-Location apps\api
Copy-Item .env.example .env
$caminho = Join-Path (Get-Location) ".env"
$texto = [System.IO.File]::ReadAllText($caminho)
$texto = $texto.Replace(
  "postgresql://usuario:senha@localhost:5432/pedeai?schema=public",
  "postgresql://pedeai:pedeai@localhost:5432/pedeai?schema=public"
)
$utf8 = New-Object System.Text.UTF8Encoding $false
[System.IO.File]::WriteAllText($caminho, $texto, $utf8)
```

O que o código exige de verdade está em `src/config/ambiente.ts`:

- `DATABASE_URL`, `JWT_ACCESS_SECRET` (16 caracteres ou mais) e `CORS_ORIGIN` são obrigatórias. Sem elas a API não sobe.
- `NODE_ENV` tem padrão `development` se faltar. Não deixe `production`: o seed aborta com `Seed abortado: NODE_ENV=production.`
- `PORT` tem padrão 3000. `APP_URL` tem padrão `http://localhost:3001` e é a base do link `${APP_URL}/redefinir-senha?token=...`.

`CORS_ORIGIN` é a origem do navegador, não a porta da API. Várias origens vão separadas por vírgula. `*` abre qualquer origem; o `.env.example` pede para usar isso só em desenvolvimento, e o código não bloqueia `*` nos outros ambientes.

Migrations e seed, ainda em `apps\api`:

```powershell
npm ci
npx prisma migrate deploy
npx prisma db seed
```

`npx prisma db seed` é o script `npm run seed`. O e2e só aceita `prisma migrate reset` se o nome do banco terminar em `_test` (`.env.test` aponta para `pedeai_test`). O `migrate deploy` do dia a dia usa o banco `pedeai` e não reseta.

Suba a API:

```powershell
npm run start:dev
```

Conferir, em outro PowerShell:

```powershell
Invoke-RestMethod http://localhost:3000/api/v1/health
```

A resposta é `status = ok`. O Swagger abre em [http://localhost:3000/api/docs](http://localhost:3000/api/docs).

Login do admin da pizzaria, senha copiada de `apps/api/prisma/seed.ts`:

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/v1/auth/login -ContentType "application/json" -Body '{"email":"admin.pizzaria@pedeai.local","password":"PizzariaAdmin1"}'
```

O corpo traz `accessToken`, `refreshToken`, `user`, `companies` e `activeCompanyId`.

## Quando a porta 3000 estiver ocupada

Veja quem escuta:

```powershell
Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
```

Escolha uma porta livre. O repositório não define outra além da 3000. No `.env` da API, a linha do exemplo é `PORT=3000`. Troque pelo número que você escolheu e suba de novo com `npm run start:dev`. O processo continua em `0.0.0.0`.

```powershell
$porta = Read-Host "Porta livre para a API"
$caminho = Join-Path (Get-Location) ".env"
$texto = [System.IO.File]::ReadAllText($caminho)
$texto = $texto.Replace("PORT=3000", "PORT=$porta")
$utf8 = New-Object System.Text.UTF8Encoding $false
[System.IO.File]::WriteAllText($caminho, $texto, $utf8)
npm run start:dev
```

`CORS_ORIGIN` fica `http://localhost:3001` enquanto o web continuar na 3001. A porta do web não é variável de ambiente: `apps/web/package.json` roda `next dev --port 3001`. Se você alterar esse script, atualize `CORS_ORIGIN` para a nova origem e `APP_URL` para a mesma origem, senão o navegador é bloqueado e o e-mail de redefinição aponta para o lugar errado.

Quem muda junto com a porta da API é a base que o web chama. O nome no código de `apps/web/src/lib/env.ts` é `NEXT_PUBLIC_API_URL`, já com `/api/v1` e sem barra no final.

## Web

Depende do [PR #5](https://github.com/eds-barros/PedeAI/pull/5). Até ele entrar na main, vale a coluna «Main hoje». Como trocar a porta, ligar o mock e a ordem em que o Next lê os arquivos estão na seção «Trocar a porta da API» de [apps/web/README.md](../apps/web/README.md). Até o merge, leia essa seção na [cópia do PR](https://github.com/eds-barros/PedeAI/blob/cursor/web-windows-env-msw-2ce3/apps/web/README.md). Este guia não repete essa lista.

| Assunto | Main hoje | Depois do merge do PR #5 |
| --- | --- | --- |
| Fallback de `NEXT_PUBLIC_API_URL` em `src/lib/env.ts` (BUG-001) | `http://localhost:3333/api/v1` | `http://localhost:3000/api/v1` |
| `apps/web/.env.development` (BUG-006) | Versionado com `NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1` e `NEXT_PUBLIC_API_MOCK=false` | O arquivo permanece, só com `NEXT_PUBLIC_API_MOCK=false`. A URL sai de lá |
| Alias `msw/browser` em `next.config.ts` (BUG-004) | Caminho absoluto: `path.join(root, "node_modules/msw/lib/browser/index.js")` | `./node_modules/msw/lib/browser/index.js`, relativo a `apps/web` |
| Porta do `dev` | `next dev --port 3001` em `apps/web/package.json`. Não há variável de porta | Igual |

`NEXT_PUBLIC_API_MOCK=true` liga o MSW no navegador e dispensa a API. O padrão é a API real. Como o `.env.development` versionado fica com `false`, gravar `true` só no `.env` não liga o mock: o Next para na primeira definição, e esse arquivo vem antes do `.env`. Para ligar o mock ou apontar a API para outra porta, use o shell, `apps/web/.env.local` ou `apps/web/.env.development.local`.

O `.gitignore` da raiz já ignora `.env.local` e `.env.*.local`. O PR #5 acrescenta `apps/web/.gitignore` com `.env*.local`.

### Problema conhecido no Windows (BUG-004)

Na main, o alias de `msw/browser` é absoluto. No Turbopack do Windows isso vira um caminho com letra de drive e `next dev` e `next build` quebram (`windows imports are not implemented yet`, como o PR #5 descreve). É pré-requisito do web neste sistema esperar esse merge. A API e o `npm test` de `apps/api` não passam por esse alias.

### Apontar o web para a API

Na raiz do clone, com a API já no ar. Depois do PR #5, se a API ficou na 3000, o fallback de `src/lib/env.ts` já é `http://localhost:3000/api/v1` e não precisa de arquivo local. Na main de hoje o fallback ainda é a porta 3333, e o `.env.development` versionado é o que aponta para a 3000. Não grave a URL nesse arquivo: no PR #5 ela sai de lá.

Para outra porta, crie `apps/web/.env.development.local` (ou `.env.local`). `$porta` é a mesma que você colocou em `PORT`:

```powershell
Set-Location (git rev-parse --show-toplevel)
if (-not $porta) { $porta = Read-Host "Porta da API (a mesma de PORT)" }
$utf8 = New-Object System.Text.UTF8Encoding $false
[System.IO.File]::WriteAllText(
  "apps\web\.env.development.local",
  "NEXT_PUBLIC_API_URL=http://localhost:${porta}/api/v1`n",
  $utf8
)
```

Para o mock, no mesmo PowerShell, antes do `dev`:

```powershell
$env:NEXT_PUBLIC_API_MOCK = "true"
```

Ou a linha `NEXT_PUBLIC_API_MOCK=true` no `.env.local` ou no `.env.development.local`. Não basta colocá-la no `.env`.

```powershell
pnpm --filter web dev
```

O navegador abre [http://localhost:3001](http://localhost:3001). Reinicie o `dev` depois de mudar `NEXT_PUBLIC_*`: o valor entra no bundle na subida. O modelo comentado fica em `apps/web/.env.example` depois do PR #5.

## O que este guia não cobre

Cadastros novos (categorias, produtos, adicionais, mesas, clientes, fornecedores, formas de pagamento, setores) e o CSV de importação de produtos ainda não existem na main e não têm PR. A nota está em [sprint2-pendencias.md](sprint2-pendencias.md). Não há arquivo de exemplo de CSV.
