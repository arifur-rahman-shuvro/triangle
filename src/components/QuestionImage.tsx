/** Question figure from the public `question-images` bucket. Renders nothing when a question has no image. */
export function QuestionImage({ path }: { path?: string | null }) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!path || !base) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`${base}/storage/v1/object/public/question-images/${path}`} alt="প্রশ্নের চিত্র" loading="lazy"
    className="my-3 max-h-80 w-full rounded-xl border border-line bg-white object-contain" />;
}
