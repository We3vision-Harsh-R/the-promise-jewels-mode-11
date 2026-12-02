import request from '@/services/api/client.js'

// Admin > Rotation. Both calls need a signed-in account with the "rotation"
// permission; the website itself never calls them (it reads `rotationEnabled`
// off the public collection payload).

/** Every collection with whether visitors may rotate its images. */
export async function listRotation() {
  const rows = await request('/admin/rotation')
  return Array.isArray(rows) ? rows : []
}

/** Approve (true) or stop (false) rotation for one collection. */
export function setRotation(collectionId, enabled) {
  return request(`/admin/rotation/${collectionId}`, { method: 'PATCH', body: { enabled } })
}
