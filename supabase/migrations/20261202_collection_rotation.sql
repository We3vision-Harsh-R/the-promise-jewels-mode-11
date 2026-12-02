-- Collection image rotation: which collections the admin has approved for the
-- ±40° rotate-on-hover/drag effect on the website.
--
-- Verified against the live schema before writing:
--   public.collections.id  TEXT (PK)      public.users.id  TEXT (PK)
--   every existing table has RLS ON with no policies, and the application
--   reaches Postgres as `postgres` (BYPASSRLS), never as anon/authenticated.
--
-- Rotation is OFF by default: a collection with no row here is not rotatable.
-- Safe to run more than once.

BEGIN;

CREATE TABLE IF NOT EXISTS public.collection_rotation (
  "id"           TEXT         NOT NULL,
  "collectionId" TEXT         NOT NULL,
  "enabled"      BOOLEAN      NOT NULL DEFAULT false,
  "updatedBy"    TEXT,
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "collection_rotation_pkey" PRIMARY KEY ("id"),

  -- One approval record per collection.
  CONSTRAINT "collection_rotation_collectionId_key" UNIQUE ("collectionId"),

  -- Deleting a collection removes its approval with it.
  CONSTRAINT "collection_rotation_collectionId_fkey"
    FOREIGN KEY ("collectionId") REFERENCES public.collections ("id")
    ON UPDATE CASCADE ON DELETE CASCADE,

  -- Who last changed it. Kept as history of the decision, not a hard dependency:
  -- removing the admin account just clears the name.
  CONSTRAINT "collection_rotation_updatedBy_fkey"
    FOREIGN KEY ("updatedBy") REFERENCES public.users ("id")
    ON UPDATE CASCADE ON DELETE SET NULL
);

-- Row Level Security. The website never talks to Supabase directly: every read
-- and write goes through the API, which connects as `postgres`. So the
-- browser-facing roles get nothing, and the policies say so explicitly.
ALTER TABLE public.collection_rotation ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.collection_rotation FROM anon, authenticated;

DROP POLICY IF EXISTS "collection_rotation_deny_browser_roles" ON public.collection_rotation;
CREATE POLICY "collection_rotation_deny_browser_roles"
  ON public.collection_rotation
  AS RESTRICTIVE
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "collection_rotation_service_role_all" ON public.collection_rotation;
CREATE POLICY "collection_rotation_service_role_all"
  ON public.collection_rotation
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

COMMIT;
