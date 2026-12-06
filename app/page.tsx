import { getPlans } from "@/lib/db";
import { Marketing } from "@/components/marketing";
export const dynamic = "force-dynamic";
export default function Home() {
  return <Marketing plans={getPlans()} />;
}
