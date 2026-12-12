import { HomeActions } from "@/components/home-actions";
import { PublicCatalog } from "@/components/public-catalog";
import { SiteHeader } from "@/components/site-header";
import { SetupBanner } from "@/components/ui";

export default function HomePage() {
  return (
    <div className="min-h-screen">
      <SetupBanner />
      <SiteHeader />
      <main id="content">
        <section className="mx-auto max-w-5xl px-4 pb-10 pt-14 sm:pt-20">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-oxide">Neighborhood tool library</p>
          <h1 className="mt-4 max-w-3xl font-serif text-5xl leading-[1.02] tracking-tight sm:text-6xl">
            Borrow what&apos;s already on the block.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted">
            LendLoop is a small board for neighbors who would rather share a ladder than buy a second one.
            The public list is only a name and a category. The rest stays with the people who sign in.
          </p>
          <HomeActions />
        </section>
        <section className="mx-auto max-w-5xl px-4 pb-20">
          <div className="mb-4 flex items-end justify-between gap-4">
            <h2 className="font-serif text-3xl tracking-tight">Available right now</h2>
            <p className="hidden text-sm text-muted sm:block">No owners. No descriptions. No contact details.</p>
          </div>
          <PublicCatalog />
        </section>
      </main>
    </div>
  );
}
