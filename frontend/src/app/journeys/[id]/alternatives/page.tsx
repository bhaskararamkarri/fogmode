import { AlternativesClient } from "@/components/AlternativesClient";

export function generateStaticParams() {
  return [{ id: "demo" }];
}

export default function AlternativesPage() {
  return <AlternativesClient />;
}
