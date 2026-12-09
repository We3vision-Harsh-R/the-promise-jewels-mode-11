import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

/**
 * DATABASE_URL, with the connection-pool limits this app needs added when the
 * URL does not already say them.
 *
 * Supabase's session pooler allows 15 client connections in total on the free
 * plan, for EVERYTHING that connects: this process, a second instance started
 * by a deploy overlapping the old one, a dev machine, a migration. Prisma's own
 * default pool is (CPU cores x 2 + 1) per process - on a many-core host that is
 * enough to hit the ceiling alone - and once it is hit the database answers
 * "(EMAXCONNSESSION) max clients reached", which is what showed up as a mix of
 * HTTP 500 and 503 on unrelated public endpoints.
 *
 * So the pool is capped here, in code, instead of depending on someone having
 * remembered `connection_limit=` in the host's environment settings:
 *   DB_POOL_SIZE     connections this process may hold   (default 5)
 *   DB_POOL_TIMEOUT  seconds a query waits for a free one (default 20)
 * A value written in DATABASE_URL itself always wins.
 */
function databaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;

  try {
    const url = new URL(raw);
    const size = Number(process.env.DB_POOL_SIZE ?? 5);
    const timeout = Number(process.env.DB_POOL_TIMEOUT ?? 20);

    if (!url.searchParams.has("connection_limit") && Number.isInteger(size) && size > 0) {
      url.searchParams.set("connection_limit", String(size));
    }
    if (!url.searchParams.has("pool_timeout") && Number.isInteger(timeout) && timeout > 0) {
      url.searchParams.set("pool_timeout", String(timeout));
    }
    // The transaction pooler (port 6543) does not support prepared statements;
    // without this flag every other query fails with "prepared statement ...
    // already exists".
    if (url.port === "6543" && !url.searchParams.has("pgbouncer")) {
      url.searchParams.set("pgbouncer", "true");
    }

    return url.toString();
  } catch {
    // Not a parseable URL: hand it to Prisma untouched and let it report it.
    return raw;
  }
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ["error", "warn"],
    datasourceUrl: databaseUrl(),
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
