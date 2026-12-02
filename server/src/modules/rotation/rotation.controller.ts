import { Request, Response } from "express";

import { ApiResponse } from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

import rotationService from "./rotation.service.js";

class RotationController {
  list = asyncHandler(async (_req: Request, res: Response) => {
    const collections = await rotationService.list();
    res.status(200).json(new ApiResponse(true, "Rotation settings fetched.", collections));
  });

  setEnabled = asyncHandler(async (req: Request, res: Response) => {
    const result = await rotationService.setEnabled(
      req.params.collectionId as string,
      req.body.enabled,
      req.user!.id,
    );

    res
      .status(200)
      .json(new ApiResponse(true, result.enabled ? "Rotation enabled." : "Rotation disabled.", result));
  });
}

export default new RotationController();
