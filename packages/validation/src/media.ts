import { z } from 'zod';
import { operation, empty } from './profiles';
export const assetId = z.uuidv7();
export const startUpload = z
  .strictObject({
    idempotencyKey: z.uuid(),
    bytes: z.int().positive(),
    chatId: assetId.optional(),
    video: z.literal(true).optional(),
    voice: z.literal(true).optional(),
    story: z.literal(true).optional(),
    trim: z
      .strictObject({
        startMs: z.int().min(0).max(600000),
        durationMs: z.int().min(250).max(30000),
      })
      .optional(),
  })
  .refine((upload) =>
    upload.story
      ? !upload.chatId &&
        !upload.voice &&
        (!upload.trim || !!upload.video) &&
        upload.bytes <= (upload.video ? 31457280 : 15728640)
      : !upload.trim &&
        (upload.video || upload.voice
          ? !!upload.chatId &&
            !(upload.video && upload.voice) &&
            upload.bytes <= (upload.video ? 52428800 : 12582912)
          : upload.bytes <= 15728640),
  );
export type UploadRequest = z.infer<typeof startUpload>;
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
    put: {
      ...operation('uploadQuarantinedBytes', z.strictObject({ ok: z.literal(true) })),
      parameters: [
        ...idParam,
        { name: 'If-None-Match', in: 'header', required: true, schema: { const: '*' } },
      ],
      requestBody: {
        required: true,
        content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } },
      },
    },
    get: { ...operation('uploadStatus', assetStatus), parameters: idParam },
  },
};
export const variant = z.enum(['profile', 'display', 'thumbnail', 'video', 'poster', 'voice']);
export type MediaVariant = z.infer<typeof variant>;
export const deliveryRequest = z.strictObject({ variant });
export const deliveryQuery = deliveryRequest.extend({
  expires: z.string().regex(/^\d{13}$/),
  signature: z.string().regex(/^[\w-]{43}$/),
});
export const deliveryLink = z.strictObject({
  url: z.string().startsWith('/api/v1/media/content/'),
  expires: z.number().int(),
});
export const deliveryPaths = {
  '/api/v1/media/links/{id}': {
    get: {
      ...operation('mediaLink', deliveryLink),
      parameters: [
        ...idParam,
        { name: 'variant', in: 'query', required: true, schema: z.toJSONSchema(variant) },
      ],
    },
  },
  '/api/v1/media/content/{id}': {
    get: {
      operationId: 'mediaContent',
      parameters: [
        ...idParam,
        ...Object.entries(deliveryQuery.shape).map(([name, schema]) => ({
          name,
          in: 'query',
          required: true,
          schema: z.toJSONSchema(schema),
        })),
      ],
      responses: {
        200: {
          description: 'Authorized media',
          content: { 'image/webp': {}, 'video/mp4': {}, 'audio/mp4': {} },
        },
        206: {
          description: 'Authorized media range',
          content: { 'video/mp4': {}, 'audio/mp4': {} },
        },
      },
    },
  },
};
