import { z } from "zod";

const schema = z.object({
  url: z.string().url(),
  key: z.string().min(10),
});

export function supabaseEnv() {
  return schema.parse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}
