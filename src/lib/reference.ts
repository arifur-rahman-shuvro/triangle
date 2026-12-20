// Temporary reference lists for onboarding. M2 replaces these with admin-managed curriculum tables.
export const TRACKS = [
  { value: "ssc", label: "SSC", classes: [9, 10] },
  { value: "hsc", label: "HSC", classes: [11, 12] },
] as const;

export const GROUPS = ["বিজ্ঞান", "মানবিক", "ব্যবসায় শিক্ষা"] as const;

export const BOARDS = [
  "ঢাকা", "চট্টগ্রাম", "রাজশাহী", "কুমিল্লা", "যশোর",
  "বরিশাল", "সিলেট", "দিনাজপুর", "ময়মনসিংহ",
] as const;
