"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";

const primary = "rounded-full bg-oxide px-5 py-2.5 text-sm font-medium text-white hover:bg-oxide-dark";
const secondary = "rounded-full border border-line bg-card px-5 py-2.5 text-sm font-medium hover:border-ink";

export function HomeActions() {
  const { isSignedIn } = useAuth();
  return (
    <div className="mt-8 flex flex-wrap gap-3">
      {isSignedIn ? (
        <Link href="/tools" className={primary}>
          Open the board
        </Link>
      ) : (
        <>
          <Link href="/sign-in" className={primary}>
            Sign in
          </Link>
          <Link href="/sign-up" className={secondary}>
            Create an account
          </Link>
        </>
      )}
    </div>
  );
}
