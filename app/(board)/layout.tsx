import { auth } from "@clerk/nextjs/server";
import { BoardShell } from "@/components/board-shell";

export const dynamic = "force-dynamic";

export default async function BoardLayout({ children }: { children: React.ReactNode }) {
  await auth.protect();
  return <BoardShell>{children}</BoardShell>;
}
