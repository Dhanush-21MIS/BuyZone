import { PrismaClient } from "@prisma/client";
import { PrismaD1 } from "@prisma/adapter-d1";
import { getCloudflareContext } from "@opennextjs/cloudflare";

const globalForPrisma = globalThis;

function getLocalPrisma() {
  if (!globalForPrisma.localPrisma) {
    globalForPrisma.localPrisma = new PrismaClient({
      log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    });
  }
  return globalForPrisma.localPrisma;
}

/**
 * Returns a request-scoped Cloudflare D1 PrismaClient when running on
 * Cloudflare Workers, or falls back to local SQLite PrismaClient in Node dev.
 */
function resolvePrismaClient() {
  try {
    const ctx = getCloudflareContext();
    if (ctx && ctx.env && ctx.env.DB) {
      const adapter = new PrismaD1(ctx.env.DB);
      return new PrismaClient({ adapter });
    }
  } catch {
    // Not running inside Cloudflare Workers runtime; use local SQLite
  }
  return getLocalPrisma();
}

export const prisma = new Proxy(
  {},
  {
    get(_target, prop) {
      const client = resolvePrismaClient();
      const value = client[prop];
      return typeof value === "function" ? value.bind(client) : value;
    },
  }
);
