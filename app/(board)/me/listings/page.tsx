import type { Metadata } from "next";
import { Listings } from "@/components/listings";

export const metadata: Metadata = { title: "My listings" };

export default function ListingsPage() {
  return <Listings />;
}
