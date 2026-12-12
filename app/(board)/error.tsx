"use client";

import { errorText } from "@/lib/errors";
import { Button } from "@/components/ui";

export default function BoardError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="rounded-2xl border border-line bg-card px-5 py-10">
      <h1 className="font-serif text-3xl">That didn&apos;t load</h1>
      <p className="mt-3 text-sm text-muted">{errorText(error)}</p>
      <Button type="button" className="mt-6" onClick={() => reset()}>
        Try again
      </Button>
    </div>
  );
}
