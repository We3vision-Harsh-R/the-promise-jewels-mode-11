import { Router } from "express";

import { requireAuth } from "../../middleware/auth.middleware.js";
import { requirePermission } from "../../middleware/permission.middleware.js";
import { validate } from "../../middleware/validation.middleware.js";

import rotationController from "./rotation.controller.js";
import { rotationParamsSchema, setRotationSchema } from "./rotation.validation.js";

// Admin only -> mounted at /api/v1/admin/rotation. The website never calls this:
// it learns a collection is rotatable from the public collection payload.
const router = Router();

router.use(requireAuth);

// GET /api/v1/admin/rotation
router.get("/", requirePermission("rotation", "view"), rotationController.list);

// PATCH /api/v1/admin/rotation/:collectionId   { enabled: boolean }
router.patch(
  "/:collectionId",
  requirePermission("rotation", "edit"),
  validate(rotationParamsSchema, "params"),
  validate(setRotationSchema),
  rotationController.setEnabled,
);

export default router;
