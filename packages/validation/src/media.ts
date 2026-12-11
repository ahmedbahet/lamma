import { z } from 'zod';
import { operation, empty } from './profiles';
export const assetId = z.uuidv7();
export const startUpload = z.strictObject({
  idempotencyKey: z.uuid(),
  bytes: z.number().int().min(1).max(15728640),
});
export const uploadTicket = z.strictObject({ id: assetId, url: z.url() });
export const assetStatus = z.strictObject({
  id: assetId,
  state: z.enum([
    'UPLOAD_PENDING',
    'UPLOADED',
    'PROCESSING',
    'REJECTED',
    'REVIEW_REQUIRED',
    'READY',
    'DELETED',
  ]),
});
export const idParam = [
  { name: 'id', in: 'path', required: true, schema: z.toJSONSchema(assetId) },
];
export const mediaPaths = {
  '/api/v1/media/uploads': { post: operation('authorizeUpload', uploadTicket, startUpload) },
  '/api/v1/media/uploads/{id}/complete': {
    post: { ...operation('completeUpload', assetStatus, empty), parameters: idParam },
  },
  '/api/v1/media/uploads/{id}': {
    get: { ...operation('uploadStatus', assetStatus), parameters: idParam },
  },
};
