import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { NextFunction, Request, Response } from "express";
import sharp from "sharp";

import { env } from "../config/env.js";

/**
 * GET /img-opt?src=<Supabase public image URL>&w=<css-independent pixel width>
 *
 * The spinning ring shows photographs about 60-160 CSS pixels wide, but the
 * originals stored in Supabase are 1000-1300 px (80-130 KB each) and a ring
 * loads dozens of them. This hands the browser the SAME picture scaled to the
 * width it actually needs, once, and keeps the result on disk.
 *
 *  - Only images from this project's own Supabase storage are accepted, so the
 *    route cannot be used to fetch or proxy anything else.
 *  - Never upscales, keeps the aspect ratio, WebP in -> WebP out at a high
 *    quality. The client asks for a width with plenty of headroom over what the
 *    card can show on a 3x screen, including the photograph's own zoom.
 *  - Any failure (storage unreachable, odd file, too large) answers with a
 *    redirect to the original address, so a picture can never go missing.
 *  - Addresses start with a timestamp and never change meaning, so the result
 *    may be cached for a year.
 */

const SUPABASE_ORIGIN = new URL(env.SUPABASE_URL).origin;
const PUBLIC_PREFIX = "/storage/v1/object/public/";
const CACHE_DIR = path.join(os.tmpdir(), "pj-img-cache");
const MAX_SOURCE_BYTES = 12 * 1024 * 1024;
const MIN_W = 96;
const MAX_W = 1600;
const STEP = 96;

// Resizing is CPU work and the host is shared: at most two at a time, the rest
// wait their turn (and the browser simply shows the picture a moment later).
const MAX_PARALLEL = 2;
let running = 0;
const waiting: Array<() => void> = [];
const acquire = () =>
  new Promise<void>((resolve) => {
    if (running < MAX_PARALLEL) {
      running += 1;
      resolve();
    } else {
      waiting.push(() => {
        running += 1;
        resolve();
      });
    }
  });
const release = () => {
  running -= 1;
  waiting.shift()?.();
};

const inFlight = new Map<string, Promise<string | null>>();

async function build(source: URL, width: number, file: string): Promise<string | null> {
  await acquire();
  try {
    if (fs.existsSync(file)) return file;
    const res = await fetch(source, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") || "";
    if (!/^image\/(webp|png|jpeg)$/i.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_SOURCE_BYTES) return null;

    const out = await sharp(buf)
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 90, effort: 4 })
      .toBuffer();

    // Not smaller than the original: not worth swapping.
    if (out.length >= buf.length) return null;

    await fs.promises.mkdir(CACHE_DIR, { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await fs.promises.writeFile(tmp, out);
    await fs.promises.rename(tmp, file);
    return file;
  } catch {
    return null;
  } finally {
    release();
  }
}

export async function ringImage(req: Request, res: Response, next: NextFunction) {
  if (req.method !== "GET" && req.method !== "HEAD") return next();

  let source: URL;
  try {
    source = new URL(String(req.query.src || ""));
  } catch {
    return void res.status(400).type("text/plain").send("Bad request");
  }
  if (source.origin !== SUPABASE_ORIGIN || !source.pathname.startsWith(PUBLIC_PREFIX)) {
    return void res.status(400).type("text/plain").send("Bad request");
  }

  const asked = Number(req.query.w);
  const width = Math.min(MAX_W, Math.max(MIN_W, Math.ceil((Number.isFinite(asked) ? asked : MAX_W) / STEP) * STEP));
  const key = crypto.createHash("sha1").update(`${source.href}|${width}`).digest("hex");
  const file = path.join(CACHE_DIR, `${key}.webp`);

  try {
    let ready: string | null = fs.existsSync(file) ? file : null;
    if (!ready) {
      let job = inFlight.get(key);
      if (!job) {
        job = build(source, width, file).finally(() => inFlight.delete(key));
        inFlight.set(key, job);
      }
      ready = await job;
    }

    if (!ready) return void res.redirect(302, source.href);

    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.type("image/webp");
    res.sendFile(ready, { dotfiles: "deny" }, (err) => {
      if (err && !res.headersSent) res.redirect(302, source.href);
    });
  } catch {
    if (!res.headersSent) res.redirect(302, source.href);
  }
}
