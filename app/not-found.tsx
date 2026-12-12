import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-oxide">404</p>
      <h1 className="mt-3 font-serif text-4xl">That page isn&apos;t on the board.</h1>
      <Link href="/" className="mt-6 text-sm font-medium text-oxide">
        Back home
      </Link>
    </main>
  );
}
