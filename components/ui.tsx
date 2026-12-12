import type { ButtonHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes, InputHTMLAttributes } from "react";
import { clerkConfigured, convexConfigured } from "@/lib/public-env";

export function SetupBanner() {
  if (convexConfigured && clerkConfigured) return null;
  return (
    <p className="border-b border-line bg-amber-soft px-4 py-3 text-sm text-ink">
      Clerk or Convex is not configured yet. The catalog below stays empty until both are
      connected. Names and categories are the only fields this page will ever show.
    </p>
  );
}

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "quiet" }) {
  const styles = {
    primary: "bg-oxide text-white hover:bg-oxide-dark",
    secondary: "border border-line bg-card text-ink hover:border-ink",
    quiet: "text-oxide hover:text-oxide-dark",
  }[variant];
  return (
    <button
      className={`inline-flex items-center justify-center rounded-full px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}
      {...props}
    />
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium text-ink">{label}</span>
      {children}
    </label>
  );
}

const control =
  "w-full rounded-xl border border-line bg-card px-3 py-2 text-sm text-ink placeholder:text-muted/70";

export function TextInput({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${control} ${className}`} {...props} />;
}

export function TextArea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${control} min-h-28 resize-y ${className}`} {...props} />;
}

export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`${control} ${className}`} {...props} />;
}

export function Pill({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "pine" | "amber" | "oxide";
  children: ReactNode;
}) {
  const tones = {
    neutral: "bg-paper-deep text-ink",
    pine: "bg-pine-soft text-pine",
    amber: "bg-amber-soft text-amber",
    oxide: "bg-danger-soft text-oxide",
  }[tone];
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${tones}`}>
      {children}
    </span>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-oxide">
      {children}
    </p>
  );
}

export function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-5 py-10 text-center">
      <p className="font-serif text-2xl">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted">{body}</p>
    </div>
  );
}
