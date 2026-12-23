#!/usr/bin/env bash
# Finds or creates the D1 database, writes its id into wrangler.toml and applies the schema.
set -euo pipefail
NAME=algebra-step-coach
find_id() { npx wrangler d1 list --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).find(x=>x.name===process.argv[1])?.uuid??""))' "$NAME"; }
id=$(find_id)
if [ -z "$id" ]; then npx wrangler d1 create "$NAME" >/dev/null; id=$(find_id); fi
sed -i.bak "s/^database_id = .*/database_id = \"$id\"/" wrangler.toml && rm wrangler.toml.bak # works on Linux and macOS
npx wrangler d1 execute "$NAME" --remote --file schema.sql
