import { z } from 'zod';
import { assetId } from './media';
import { audience, operation, handle } from './profiles';
import { directReportInput } from './reporting';
const details = { caption: z.string().trim().max(240), audience };
export const galleryIntent = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('add'), assetId, primary: z.boolean(), ...details }),
  z.strictObject({ action: z.literal('replace'), assetId, previous: assetId, ...details }),
  z.strictObject({ action: z.literal('edit'), assetId, ...details }),
  z.strictObject({ action: z.literal('delete'), assetId }),
  z.strictObject({
    action: z.literal('order'),
    ids: z
      .array(assetId)
      .max(10)
      .refine((ids) => new Set(ids).size === ids.length),
  }),
]);
export type GalleryIntent = z.infer<typeof galleryIntent>;
export const galleryView = z
  .array(
    z.strictObject({
      assetId,
      slot: z.number().int().min(0).max(10),
      caption: details.caption,
      audience: audience.optional(),
    }),
  )
  .max(11);
export type GalleryView = z.infer<typeof galleryView>;
export const galleryPaths = {
  '/api/v1/gallery/{username}/{assetId}/report': {
    post: {
      ...operation('reportPhoto', z.strictObject({ ok: z.literal(true) }), directReportInput),
      parameters: [
        { name: 'username', in: 'path', required: true, schema: z.toJSONSchema(handle) },
        { name: 'assetId', in: 'path', required: true, schema: z.toJSONSchema(assetId) },
      ],
    },
  },
  '/api/v1/gallery': { post: operation('manageGallery', galleryView, galleryIntent) },
  '/api/v1/gallery/{username}': {
    get: {
      ...operation('viewGallery', galleryView),
      parameters: [
        { name: 'username', in: 'path', required: true, schema: z.toJSONSchema(handle) },
      ],
    },
  },
};
