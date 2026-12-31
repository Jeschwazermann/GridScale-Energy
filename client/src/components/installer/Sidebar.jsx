import { Link } from "react-router-dom";
import { Sun, X } from "lucide-react";
import { useAuth } from "../../contexts/useAuth";
import Navigation from "./Navigation";

export default function Sidebar({ count, onClose }) {
  const { profile } = useAuth();
  return (
    <aside className="portal-sidebar">
      <div className="flex h-20 shrink-0 items-center justify-between px-5">
        <Link to="/" className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-(--energy) text-(--forest)">
            <Sun size={24} aria-hidden="true" />
          </span>
          <span className="text-lg font-semibold tracking-tight">
            GridScale Africa
          </span>
        </Link>
        {onClose && (
          <button
            aria-label="Close navigation"
            className="p-2"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        )}
      </div>
      <p className="mx-6 mt-6 mb-3 text-xs font-medium tracking-widest text-emerald-100/65 uppercase">
        Workspace
      </p>
      <Navigation count={count} onNavigate={onClose} />
      <div className="mt-auto pt-6">
        <svg
          viewBox="0 0 260 104"
          aria-hidden="true"
          className="w-full text-(--energy)"
        >
          <circle cx="183" cy="61" r="24" fill="var(--solar)" />
          <path d="M0 46Q50 26 119 62T260 53V104H0Z" fill="var(--forest)" />
          <g fill="none" stroke="currentColor" strokeOpacity=".32">
            {Array.from({ length: 9 }, (_, i) => (
              <path
                key={i}
                d={`M0 ${46 + i * 6} Q50 ${26 + i * 7} 119 ${62 + i * 4} T260 ${53 + i * 3}`}
              />
            ))}
          </g>
        </svg>
        <div className="border-t border-white/10 px-6 py-5">
          <p className="truncate font-medium">
            {profile?.company_name || "GridScale Africa"}
          </p>
          <p className="mt-1 text-xs text-emerald-100/70">Installer portal</p>
        </div>
      </div>
    </aside>
  );
}
