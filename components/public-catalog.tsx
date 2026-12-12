"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { convexConfigured } from "@/lib/public-env";

export function PublicCatalog() {
  if (!convexConfigured) {
    return (
      <p className="text-sm text-muted">
        Once Convex is connected, available tools show up here as a name and a category. Nothing else.
      </p>
    );
  }
  return <CatalogList />;
}

function CatalogList() {
  const tools = useQuery(api.tools.listPublic);
  if (tools === undefined) {
    return <p className="text-sm text-muted">Loading the board…</p>;
  }
  if (tools.length === 0) {
    return (
      <p className="text-sm text-muted">
        Nothing is listed as available right now. Sign in to put a tool on the board.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-line border-y border-line">
      {tools.map((tool) => (
        <li key={`${tool.name}-${tool.category}`} className="flex items-baseline justify-between gap-6 py-3">
          <span className="font-serif text-2xl tracking-tight">{tool.name}</span>
          <span className="shrink-0 text-sm text-muted">{tool.category}</span>
        </li>
      ))}
    </ul>
  );
}
