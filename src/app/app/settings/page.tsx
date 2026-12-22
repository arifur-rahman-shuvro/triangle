import { requireStudent } from "@/lib/auth/session";
import { SettingsForm } from "./SettingsForm";

export const metadata = { title: "সেটিংস" };

export default async function Settings() {
  await requireStudent();
  return <main className="space-y-4 px-5 py-4"><h1 className="text-2xl font-bold">সেটিংস</h1><SettingsForm /></main>;
}
