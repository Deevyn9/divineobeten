import { defineCollection, z } from "astro:content";

const projects = defineCollection({
  type: "content",
  schema: z.object({
    title: z.string(),
    category: z.string(),
    year: z.union([z.string(), z.number()]),
    description: z.string(),
    tags: z.array(z.string()),
    image: z.string(),
    images: z.array(z.string()).optional(),
    preview: z.string().optional(),
    live: z.string().optional(),
    liveLocked: z.boolean().optional(),
    order: z.number().optional(),
  }),
});

export const collections = { projects };