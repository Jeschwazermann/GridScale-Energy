import { Link } from "react-router-dom";
import { Sun } from "lucide-react";

function Brand() {
  return (
    <Link
      to="/"
      className="inline-flex items-center gap-3 text-lg font-semibold tracking-tight"
    >
      <span className="grid size-10 place-items-center rounded-xl bg-(--energy) text-(--forest)">
        <Sun size={24} aria-hidden="true" />
      </span>
      GridScale Africa
    </Link>
  );
}

export default function AuthSplitLayout({ children }) {
  return (
    <div className="installer grid min-h-dvh lg:grid-cols-[0.9fr_1.1fr]">
      <aside className="relative hidden bg-(--forest) text-white lg:block">
        <div className="sticky top-0 flex h-dvh min-h-120 flex-col items-start justify-between overflow-hidden p-12 xl:p-16">
          <img
            src="/images/hero-solar.jpg"
            alt=""
            className="absolute inset-0 size-full object-cover"
          />
          <div className="absolute inset-0 bg-linear-to-b from-(--forest)/85 via-(--forest)/15 to-(--forest)" />
          <div className="relative">
            <Brand />
          </div>
          <div className="relative max-w-md">
            <div className="mb-6 h-1 w-12 rounded-full bg-(--solar)" />
            <p className="text-4xl leading-tight font-semibold tracking-tight xl:text-5xl">
              From energy needs to a solar proposal.
            </p>
            <p className="mt-5 text-base leading-relaxed text-emerald-50">
              Compare power costs, size a system and prepare a quotation for
              each customer.
            </p>
          </div>
        </div>
      </aside>
      <main className="flex min-w-0 flex-col items-center justify-center bg-white px-6 py-10 sm:px-12">
        <div className="w-full max-w-md">
          <div className="mb-10 lg:hidden">
            <Brand />
          </div>
          <p className="mb-3 text-xs font-semibold tracking-widest text-teal-700 uppercase">
            Installer portal
          </p>
          {children}
        </div>
      </main>
    </div>
  );
}
