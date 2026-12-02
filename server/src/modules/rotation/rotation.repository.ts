import { randomUUID } from "node:crypto";

import { prisma } from "../../database/prisma.js";
import { logger } from "../../utils/logger.js";

/**
 * Which collections the admin has approved for the rotate effect.
 *
 * A collection with no row here is NOT approved: rotation is off by default and
 * nothing has to be backfilled when a collection is created.
 */
class RotationRepository {
  /** Every collection with its approval state, for the admin screen. */
  async listAll() {
    const [collections, rotations] = await Promise.all([
      prisma.collections.findMany({
        orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          slug: true,
          isActive: true,
          bannerUrl: true,
          brands: { select: { id: true, name: true, slug: true } },
          collection_images: {
            orderBy: [{ isThumbnail: "desc" }, { createdAt: "desc" }],
            take: 1,
            select: { imageUrl: true },
          },
        },
      }),
      prisma.collection_rotation.findMany({
        select: { collectionId: true, enabled: true, updatedAt: true },
      }),
    ]);

    const byCollection = new Map(rotations.map((row) => [row.collectionId, row]));

    return collections.map((collection) => {
      const rotation = byCollection.get(collection.id);

      return {
        id: collection.id,
        name: collection.name,
        slug: collection.slug,
        isActive: collection.isActive,
        brand: collection.brands,
        coverUrl: collection.bannerUrl || collection.collection_images[0]?.imageUrl || null,
        rotationEnabled: rotation?.enabled ?? false,
        rotationUpdatedAt: rotation?.updatedAt ?? null,
      };
    });
  }

  findCollection(collectionId: string) {
    return prisma.collections.findUnique({ where: { id: collectionId }, select: { id: true } });
  }

  setEnabled(collectionId: string, enabled: boolean, userId: string) {
    const now = new Date();

    return prisma.collection_rotation.upsert({
      where: { collectionId },
      create: { id: randomUUID(), collectionId, enabled, updatedBy: userId, createdAt: now, updatedAt: now },
      update: { enabled, updatedBy: userId, updatedAt: now },
      select: { collectionId: true, enabled: true, updatedAt: true },
    });
  }

  /**
   * The ids of the collections that are approved right now.
   *
   * Used by the PUBLIC collection endpoints, so it must never be the reason a
   * collection page fails: if the table is missing (the migration has not been
   * run on this database yet) or the query errors, nothing is approved and the
   * page renders exactly as it did before this feature existed.
   */
  async enabledIds(): Promise<Set<string>> {
    try {
      const rows = await prisma.collection_rotation.findMany({
        where: { enabled: true },
        select: { collectionId: true },
      });

      return new Set(rows.map((row) => row.collectionId));
    } catch (error) {
      logger.warn(`[rotation] could not read approvals, treating all as off: ${(error as Error).message}`);
      return new Set();
    }
  }
}

export default new RotationRepository();
