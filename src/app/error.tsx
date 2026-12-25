"use client";

import { useEffect } from "react";
import { Unavailable } from "@/components/unavailable";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return <Unavailable retry={retry} />;
}
