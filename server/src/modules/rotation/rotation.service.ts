import { ApiError } from "../../utils/ApiError.js";

import rotationRepository from "./rotation.repository.js";

class RotationService {
  list() {
    return rotationRepository.listAll();
  }

  async setEnabled(collectionId: string, enabled: boolean, userId: string) {
    const collection = await rotationRepository.findCollection(collectionId);

    if (!collection) {
      throw new ApiError(404, "Collection not found.");
    }

    return rotationRepository.setEnabled(collectionId, enabled, userId);
  }
}

export default new RotationService();
