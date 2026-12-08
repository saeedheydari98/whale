import { PrismaClient } from "@prisma/client";
import { readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";

const prisma = new PrismaClient();
const run = (...args) => execFileSync(process.execPath, ["node_modules/prisma/build/index.js", ...args], { stdio: "inherit" });
try {
  const tables = await prisma.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
  // Historical migrations start with ALTER TABLE, so fresh databases need the
  // current schema as their baseline. Never push over an existing database.
  const checkpoints = await prisma.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname = 'docker_bootstrap' AND tablename = '_docker_bootstrap'`;
  const resuming = checkpoints.length > 0;
  if (tables.length === 0 || resuming) {
    // Keep the checkpoint outside the application schema to resume safely.
    await prisma.$executeRawUnsafe('CREATE SCHEMA IF NOT EXISTS docker_bootstrap');
    await prisma.$executeRawUnsafe('CREATE TABLE IF NOT EXISTS docker_bootstrap."_docker_bootstrap" (id integer PRIMARY KEY)');
    run("db", "push", "--skip-generate");
    for (const migration of readdirSync("prisma/migrations", { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort()) {
      const applied = await prisma.$queryRawUnsafe('SELECT migration_name FROM "_prisma_migrations" WHERE migration_name = $1 AND finished_at IS NOT NULL', migration).catch(() => []);
      if (!applied.length) run("migrate", "resolve", "--applied", migration);
    }
    await prisma.$executeRawUnsafe('DROP TABLE docker_bootstrap."_docker_bootstrap"');
  }
  run("migrate", "deploy");
} finally {
  await prisma.$disconnect();
}
