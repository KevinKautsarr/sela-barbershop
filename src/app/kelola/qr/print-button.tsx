"use client";

import { Button } from "@/components/button";

export function PrintButton() {
  return (
    <Button className="mt-4" onClick={() => window.print()}>
      Cetak poster
    </Button>
  );
}
