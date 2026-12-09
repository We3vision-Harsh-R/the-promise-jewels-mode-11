import fs from "node:fs";
import path from "node:path";
import { Prisma } from "@prisma/client";

import { prisma } from "../database/prisma.js";
import { logger } from "./logger.js";

/**
 * Says, once at start-up, why a deploy is going to misbehave.
 *
 * The public symptoms of a bad deploy are blunt - a 500, a 503, a 404 on
 * /assets - and all of them look the same from outside. This runs after the
 * port is bound (so it never delays the site) and writes one line per problem
 * to the log. It prints NAMES only: which variable is absent, which table or
 * column the database is missing, which build file is not there. It never
 * prints a value, a connection string or a key.
 *
 * Production only; set BOOT_CHECK=off to silence it.
 */

/** Variables the code needs but env.ts does not hard-fail on. */
const EXPECTED_ENV = [
  "DIRECT_URL",
  "NOTES_ENCRYPTION_KEY",
  "DATA_ENCRYPTION_KEY",
  "FRONTEND_URL",
  "SMTP_HOST",
  "SMTP_USER",
  "SMTP_PASS",
] as const;

function checkBuild(projectRoot: string): void {
  const dist = path.join(projectRoot, "dist");
  const needed = ["index.html", "admin.html"];
  const missing = needed.filter((f) => !fs.existsSync(path.join(dist, f)));

  if (missing.length) {
    logger.error(
      `[BOOT] frontend build is missing: dist/${missing.join(", dist/")}. ` +
        "Every /assets/* request will 404. The build step (npm run build) did not finish on this host.",
    );
    return;
  }

  // Every asset index.html names must exist, or the page loads blank.
  const html = fs.readFileSync(path.join(dist, "index.html"), "utf8");
  const refs = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  const gone = refs.filter((r) => !fs.existsSync(path.join(dist, r)));

  if (gone.length) {
    logger.error(
      `[BOOT] dist/index.html names ${gone.length} asset file(s) that are not in dist/assets (first: ${gone[0]}). ` +
        "The build output is out of step with itself - rebuild instead of copying files.",
    );
  } else {
    logger.info(`[BOOT] frontend build ok (${refs.length} assets referenced by index.html).`);
  }
}

function checkEnv(): void {
  const absent = EXPECTED_ENV.filter((name) => !process.env[name]);
  if (absent.length) {
    logger.warn(`[BOOT] environment variables not set: ${absent.join(", ")}`);
  }

  const url = process.env.DATABASE_URL ?? "";
  if (/\/\/[^/]*@db\.[a-z0-9]+\.supabase\.co/i.test(url)) {
    logger.warn(
      "[BOOT] DATABASE_URL uses Supabase's direct host (db.<ref>.supabase.co), which is IPv6-only and " +
        "unreachable from most hosts. Use the session pooler host (…pooler.supabase.com, port 5432).",
    );
  }
  if (/localhost|127\.0\.0\.1/.test(url)) {
    logger.warn("[BOOT] DATABASE_URL points at localhost in production.");
  }
  if (process.env.VITE_USE_MOCK === "true") {
    logger.warn("[BOOT] VITE_USE_MOCK=true: a build made with this serves mock data, not the database.");
  }
}

async function checkDatabase(): Promise<void> {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    const e = error as { name?: string; errorCode?: string; code?: string; message?: string };
    logger.error(
      `[BOOT] database unreachable (${e.name ?? "Error"} ${e.errorCode ?? e.code ?? ""}). ` +
        "Every endpoint that reads it will answer 503/500. Check DATABASE_URL and whether the Supabase project is paused.",
      e.message,
    );
    return;
  }

  // Read one row from every model with ALL its columns. A table or column the
  // code expects but the database lacks (schema never pushed on this database)
  // fails here by name instead of as an anonymous 500 on a visitor's request.
  const problems: string[] = [];
  for (const model of Prisma.dmmf.datamodel.models) {
    const delegate = (prisma as unknown as Record<string, { findFirst?: (a: object) => Promise<unknown> }>)[
      model.name.charAt(0).toLowerCase() + model.name.slice(1)
    ];
    if (!delegate?.findFirst) continue;
    try {
      await delegate.findFirst({});
    } catch (error) {
      const e = error as Prisma.PrismaClientKnownRequestError;
      const meta = e.meta ? JSON.stringify(e.meta) : "";
      problems.push(`${model.name}: ${e.code ?? e.name} ${meta}`.trim());
    }
  }

  if (problems.length) {
    logger.error(
      `[BOOT] database does not match the code for ${problems.length} model(s) - run "npm run db:push" against it:\n  ` +
        problems.join("\n  "),
    );
  } else {
    logger.info("[BOOT] database ok (every table and column the code reads is present).");
  }
}

export function runBootCheck(projectRoot: string): void {
  if (process.env.BOOT_CHECK === "off") return;
  try {
    checkBuild(projectRoot);
    checkEnv();
  } catch (error) {
    logger.warn("[BOOT] build/env check could not run:", (error as Error).message);
  }
  void checkDatabase().catch((error) => logger.warn("[BOOT] database check failed:", (error as Error).message));
}
