// lib/prisma.ts
import { PrismaClient } from "@prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { Pool, neonConfig } from "@neondatabase/serverless";
import WebSocket from "ws";
import { runtimeEnv } from "@/lib/env";

const PRISMA_SCHEMA_VERSION = "neon-fetch-rhel-engine-notifications-v2";
const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaSchemaVersion?: string;
};

if (globalForPrisma.prisma && globalForPrisma.prismaSchemaVersion !== PRISMA_SCHEMA_VERSION) {
  void globalForPrisma.prisma.$disconnect().catch(() => undefined);
  globalForPrisma.prisma = undefined;
}

function createPrismaClient() {
  const connectionString = runtimeEnv("DATABASE_URL");
  if (!connectionString) throw new Error("DATABASE_URL is not configured.");

  if (!new URL(connectionString).hostname.endsWith(".neon.tech")) {
    return new PrismaClient();
  }

  neonConfig.webSocketConstructor = typeof globalThis.WebSocket === "function" ? globalThis.WebSocket : WebSocket;
  neonConfig.poolQueryViaFetch = true;
  const pool = new Pool({ connectionString });
  const adapter = new PrismaNeon(pool);
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaSchemaVersion = PRISMA_SCHEMA_VERSION;
}
