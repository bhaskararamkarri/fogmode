"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

export function useJourneyId(): string | null {
  const params = useParams<{ id?: string }>();
  const paramId = params?.id || "demo";
  const [resolvedId, setResolvedId] = useState<string | null>(null);

  useEffect(() => {
    const segments = window.location.pathname.split("/").filter(Boolean);
    if (segments[0] === "journeys" && segments[1] && segments[1] !== "demo") {
      setResolvedId(segments[1]);
    } else {
      setResolvedId(paramId);
    }
  }, [paramId]);

  return resolvedId;
}
