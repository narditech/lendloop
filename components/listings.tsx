"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CATEGORIES, CONDITIONS, CONDITION_LABELS, type Category, type Condition } from "@/convex/lib/constants";
import { errorText } from "@/lib/errors";
import { ToolStatusPill } from "@/components/status-pill";
import { useReadyUser } from "@/components/use-ready-user";
import { Button, Empty, Field, Notice, Select, TextArea, TextInput } from "@/components/ui";

const blank: { name: string; category: Category; condition: Condition; description: string } = {
  name: "",
  category: "Power tools",
  condition: "good",
  description: "",
};

export function Listings() {
  const { ready, loading, waitingForProfile } = useReadyUser();
  const tools = useQuery(api.tools.mine, ready ? {} : "skip");
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const remove = useMutation(api.tools.remove);
  const [draft, setDraft] = useState(blank);
  const [editing, setEditing] = useState<Id<"tools"> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState<Id<"tools"> | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      if (editing) {
        await update({ toolId: editing, ...draft });
      } else {
        await create(draft);
      }
      setDraft(blank);
      setEditing(null);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setPending(false);
    }
  }

  async function onRemove(toolId: Id<"tools">) {
    setError(null);
    try {
      await remove({ toolId });
      setConfirming(null);
      if (editing === toolId) {
        setEditing(null);
        setDraft(blank);
      }
    } catch (caught) {
      setError(errorText(caught));
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif text-4xl tracking-tight">My listings</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          List tools you actually own. Neighbors see your first name and, if an admin has said so, a trusted-lender badge.
        </p>
      </div>
      <form onSubmit={(event) => void submit(event)} className="space-y-4 rounded-2xl border border-line bg-card p-5">
        <h2 className="font-serif text-2xl">{editing ? "Edit listing" : "Add a tool"}</h2>
        <Field label="Name">
          <TextInput
            required
            value={draft.name}
            maxLength={80}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category">
            <Select
              value={draft.category}
              onChange={(event) =>
                setDraft({ ...draft, category: event.target.value as (typeof CATEGORIES)[number] })
              }
            >
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Condition">
            <Select
              value={draft.condition}
              onChange={(event) =>
                setDraft({ ...draft, condition: event.target.value as (typeof CONDITIONS)[number] })
              }
            >
              {CONDITIONS.map((condition) => (
                <option key={condition} value={condition}>
                  {CONDITION_LABELS[condition]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Description">
          <TextArea
            required
            maxLength={500}
            value={draft.description}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          />
        </Field>
        {error ? <Notice>{error}</Notice> : null}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : editing ? "Save changes" : "List tool"}
          </Button>
          {editing ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setEditing(null);
                setDraft(blank);
                setError(null);
              }}
            >
              Cancel
            </Button>
          ) : null}
        </div>
      </form>
      {loading || waitingForProfile || tools === undefined ? (
        <p className="text-sm text-muted">{waitingForProfile ? "Setting up your profile…" : "Loading your listings…"}</p>
      ) : tools.length === 0 ? (
        <Empty title="No listings yet" body="Add the drill that sits in the closet. Be specific about what's included." />
      ) : (
        <ul className="space-y-3">
          {tools.map((tool) => (
            <li key={tool.id} className="rounded-2xl border border-line bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-serif text-2xl">{tool.name}</h2>
                  <p className="text-sm text-muted">
                    {tool.category} · {CONDITION_LABELS[tool.condition]}
                  </p>
                </div>
                <ToolStatusPill status={tool.status} />
              </div>
              <p className="mt-3 text-sm">{tool.description}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setEditing(tool.id);
                    setDraft({
                      name: tool.name,
                      category: tool.category,
                      condition: tool.condition,
                      description: tool.description,
                    });
                    setError(null);
                  }}
                >
                  Edit
                </Button>
                {confirming === tool.id ? (
                  <Button type="button" variant="quiet" onClick={() => void onRemove(tool.id)}>
                    Confirm remove
                  </Button>
                ) : (
                  <Button type="button" variant="quiet" onClick={() => setConfirming(tool.id)}>
                    Remove
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
