"use client";

import { useConvexAuth, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

export function useReadyUser() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const me = useQuery(api.users.current, isAuthenticated ? {} : "skip");
  return {
    loading: isLoading || (isAuthenticated && me === undefined),
    waitingForProfile: isAuthenticated && me === null,
    me: me ?? null,
    ready: Boolean(me),
  };
}
