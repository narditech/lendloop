import type { Metadata } from "next";
import { ToolBrowser } from "@/components/tool-browser";

export const metadata: Metadata = { title: "Board" };

export default function ToolsPage() {
  return <ToolBrowser />;
}
