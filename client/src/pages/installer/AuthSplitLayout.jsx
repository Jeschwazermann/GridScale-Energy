import { Link } from "react-router-dom";
import { Sun } from "lucide-react";

/**
 * Split-screen shell used by the forgot/reset password pages.
 * The brand panel is identical to LoginPage; only the right-hand
 * content (children) changes.
 */
export default function AuthSplitLayout({ children }) {
  return (
    <div className="min-h-screen grid md:grid-cols-2">
      {/* ── Left panel — brand ── */}
      <div
        className="hidden md:flex flex-col justify-between p-12 relative overflow-hidden"
        style={{
          background:
            "linear-gradient(135deg, #134e4a 0%, #0d9488 50%, #065f46 100%)",
        }}
      >
        {/* Grid overlay */}
        <div
          className="absolute inset-0 opacity-10"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.15) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.15) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />

        {/* Decorative orbs */}
        <div className="absolute top-20 right-16 w-64 h-64 bg-teal-300 rounded-full opacity-10 blur-3xl" />
        <div className="absolute bottom-24 left-8 w-48 h-48 bg-emerald-300 rounded-full opacity-10 blur-2xl" />

        <div className="relative z-10">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center">
              <Sun size={18} className="text-white" strokeWidth={2} />
            </div>
            <span className="font-display font-bold text-white text-xl tracking-tight">
              GridScale Africa
            </span>
          </Link>
        </div>

        <div className="relative z-10 space-y-6">
          <div>
            <p className="text-teal-300 text-xs font-bold uppercase tracking-widest mb-3">
              Installer Dashboard
            </p>
            <p className="font-display font-bold text-white text-4xl leading-tight">
              Sell solar faster.
              <br />
              <span className="text-teal-300">Close more deals.</span>
            </p>
          </div>
          <p className="text-teal-100 text-base leading-relaxed max-w-sm">
            Run energy assessments, size systems, generate professional
            quotations, and track your pipeline — all in one place.
          </p>

          <ul className="space-y-3">
            {[
              "Appliance-level energy assessments",
              "Accurate solar system sizing",
              "Branded PDF quotations",
              "Customer pipeline management",
            ].map((item) => (
              <li
                key={item}
                className="flex items-center gap-3 text-sm text-teal-100"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-teal-400 shrink-0" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative z-10">
          <p className="text-teal-400/60 text-xs">
            © {new Date().getFullYear()} GridScale Africa
          </p>
        </div>
      </div>

      {/* ── Right panel — page content ── */}
      <div className="flex flex-col justify-center px-6 py-12 md:px-14 bg-white">
        {/* Mobile logo */}
        <div className="flex items-center gap-2 mb-10 md:hidden">
          <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center">
            <Sun size={16} className="text-white" />
          </div>
          <span className="font-display font-bold text-gray-900 text-lg">
            GridScale Africa
          </span>
        </div>

        <div className="max-w-sm w-full mx-auto">{children}</div>
      </div>
    </div>
  );
}
