import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/db";
import Dashboard from "@/components/dashboard";
export const metadata = {
  title: "Your coaching workspace",
  robots: { index: false, follow: false },
};
export default async function DashboardPage() {
  const user = await getUser((await cookies()).get("session")?.value);
  if (!user) redirect("/?login=1");
  return <Dashboard user={user} />;
}
