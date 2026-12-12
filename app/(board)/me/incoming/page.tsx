import type { Metadata } from "next";
import { Incoming } from "@/components/incoming";

export const metadata: Metadata = { title: "Incoming" };

export default function IncomingPage() {
  return <Incoming />;
}
