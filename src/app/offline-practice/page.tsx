import { OfflinePractice } from "./OfflinePractice";

export const metadata = { title: "অফলাইন অনুশীলন" };

// Static and public on purpose: it holds no user data itself and must load without a network.
export default function Page() {
  return <OfflinePractice />;
}
