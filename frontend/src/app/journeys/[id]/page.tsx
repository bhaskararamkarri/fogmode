import { JourneyDashboardClient } from "@/components/JourneyDashboardClient";

export function generateStaticParams() {
  return [{ id: "demo" }];
}

export default function JourneyDashboardPage() {
  return <JourneyDashboardClient />;
}
