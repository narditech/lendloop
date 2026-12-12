"use client";

import { ClerkProvider, useAuth } from "@clerk/nextjs";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { ConvexReactClient } from "convex/react";
import type { ReactNode } from "react";
import { CLERK_PUBLISHABLE_KEY, CONVEX_URL } from "@/lib/public-env";
import { AuthSync } from "@/components/auth-sync";

const convex = new ConvexReactClient(CONVEX_URL);

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider
      publishableKey={CLERK_PUBLISHABLE_KEY}
      appearance={{
        variables: {
          colorPrimary: "#9d3b2c",
          colorBackground: "#fffdf8",
          borderRadius: "0.75rem",
        },
      }}
    >
      <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
        <AuthSync />
        {children}
      </ConvexProviderWithClerk>
    </ClerkProvider>
  );
}
