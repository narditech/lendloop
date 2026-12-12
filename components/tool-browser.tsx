"use client";

import { useQuery } from "convex/react";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { CATEGORIES, CONDITION_LABELS } from "@/convex/lib/constants";
import { TrustedBadge, ToolStatusPill } from "@/components/status-pill";
import { useReadyUser } from "@/components/use-ready-user";
import { Empty, Select } from "@/components/ui";

export function ToolBrowser() {
  const { loading, waitingForProfile, ready } = useReadyUser();
  const [category, setCategory] = useState<string>("");
  const [availability, setAvailability] = useState<"available" | "lent" | "all">("available");
  const tools = useQuery(
    api.tools.browse,
    ready
      ? {
          category: category ? (category as (typeof CATEGORIES)[number]) : undefined,
          availability,
        }
      : "skip",
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-4xl tracking-tight">The board</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Signed-in neighbors can see condition, a short note, and the lender&apos;s first name. The public page stays narrower than this.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <label className="text-sm">
          <span className="mb-1.5 block font-medium">Category</span>
          <Select value={category} onChange={(event) => setCategory(event.target.value)} className="min-w-44">
            <option value="">All categories</option>
            {CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </label>
        <label className="text-sm">
          <span className="mb-1.5 block font-medium">Availability</span>
          <Select
            value={availability}
            onChange={(event) => setAvailability(event.target.value as "available" | "lent" | "all")}
            className="min-w-44"
          >
            <option value="available">Available</option>
            <option value="lent">Out today</option>
            <option value="all">Available and out</option>
          </Select>
        </label>
      </div>
      {loading || waitingForProfile || tools === undefined ? (
        <p className="text-sm text-muted">{waitingForProfile ? "Setting up your profile…" : "Loading tools…"}</p>
      ) : tools.length === 0 ? (
        <Empty title="Nothing in this filter" body="Try another category, or list a tool of your own." />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {tools.map((tool) => (
            <li key={tool.id}>
              <Link
                href={`/tools/${tool.id}`}
                className="block h-full rounded-2xl border border-line bg-card p-5 hover:border-ink"
              >
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-serif text-2xl tracking-tight">{tool.name}</h2>
                  <ToolStatusPill status={tool.status} />
                </div>
                <p className="mt-1 text-sm text-muted">{tool.category}</p>
                <p className="mt-3 line-clamp-3 text-sm">{tool.description}</p>
                <p className="mt-4 flex flex-wrap items-center gap-2 text-sm text-muted">
                  <span>
                    {CONDITION_LABELS[tool.condition]} · {tool.ownerFirstName}
                  </span>
                  {tool.trustedLender ? <TrustedBadge /> : null}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
