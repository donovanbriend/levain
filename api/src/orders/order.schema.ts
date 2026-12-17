import { z } from 'zod';
import { zDate, zEmail, zTime } from '../common/zod.pipe';

/** Commande saisie par un client (boutique) ou par le boulanger (téléphone, comptoir). */
export const orderSchema = z.object({
  pickupDate: zDate,
  pickupTime: zTime,
  customerName: z.string().trim().min(1, 'nom requis').max(80),
  customerPhone: z.string().trim().max(30).default(''),
  customerEmail: z.union([zEmail, z.literal('')]).default(''),
  note: z.string().trim().max(500).default(''),
  items: z
    .array(
      z.object({
        variantId: z.uuid(),
        quantity: z.number().int().min(1).max(500),
        inscription: z.string().trim().max(80).default(''),
      }),
    )
    .min(1, 'la commande est vide')
    .max(50),
});
