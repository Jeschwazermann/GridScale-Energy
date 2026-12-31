import { useEffect, useRef, useState } from "react";
import { Link, matchPath, useLocation, useNavigate } from "react-router-dom";
import {
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  Settings,
} from "lucide-react";
import { navigation } from "../../constants/installerNavigation";
import { useAuth } from "../../contexts/useAuth";
import Sidebar from "./Sidebar";

function UserMenu() {
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const root = useRef(null);
  const name = profile?.contact_name?.trim() || user.email || "Installer";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("");

  useEffect(() => {
    function dismiss(event) {
      if (!root.current.contains(event.target)) root.current.open = false;
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, []);

  async function logout() {
    setPending(true);
    setError(false);
    try {
      await signOut();
      navigate("/installer/login", { replace: true });
    } catch {
      setError(true);
      setPending(false);
    }
  }

  return (
    <details
      ref={root}
      className="relative"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          root.current.open = false;
          root.current.querySelector("summary").focus();
        }
      }}
    >
      <summary
        aria-label={`Account for ${name}`}
        className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg"
      >
        <span className="grid size-9 place-items-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-900 uppercase">
          {initials}
        </span>
        <span className="hidden max-w-44 truncate font-medium lg:block">
          {name}
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div className="absolute right-0 top-full mt-2 w-60 rounded-xl border border-gray-100 bg-white p-2 shadow-lg">
        <div className="mb-1 border-b border-gray-100 px-3 py-2">
          <p className="truncate font-semibold">{name}</p>
          <p className="truncate text-xs text-gray-500">{user.email}</p>
        </div>
        <Link
          to="/installer/settings"
          onClick={() => {
            root.current.open = false;
          }}
          className="flex items-center gap-3 rounded-lg p-3 hover:bg-gray-50"
        >
          <Settings size={17} /> Account settings
        </Link>
        <button
          disabled={pending}
          onClick={logout}
          className="flex w-full cursor-pointer items-center gap-3 rounded-lg p-3 text-red-800 hover:bg-red-50"
        >
          <LogOut size={17} /> {pending ? "Signing out…" : "Sign out"}
        </button>
        {error && (
          <p role="alert" className="p-2 text-xs text-red-800">
            Sign out failed. Please retry.
          </p>
        )}
      </div>
    </details>
  );
}

export default function Topbar({ count }) {
  const { pathname } = useLocation();
  const drawer = useRef(null);
  const section = navigation.find(({ path }) =>
    matchPath({ path, end: false }, pathname),
  );
  const customer = matchPath("/installer/customers/:id/*", pathname);
  const quotation = customer?.params["*"] === "quotation-builder";
  const close = () => drawer.current.close();

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 48rem)");
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, []);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-gray-100 bg-white px-4 md:h-20 md:px-8">
      <div className="flex items-center gap-2 md:hidden">
        <button
          aria-label="Open navigation"
          aria-haspopup="dialog"
          onClick={() => drawer.current.showModal()}
          className="-ml-2 p-2.5"
        >
          <Menu size={22} />
        </button>
        <span className="font-semibold tracking-tight">GridScale Africa</span>
      </div>
      <dialog
        ref={drawer}
        aria-label="Installer navigation"
        className="portal-drawer"
        onClick={(event) => {
          if (event.target === drawer.current) close();
        }}
      >
        <Sidebar count={count} onClose={close} />
      </dialog>
      <nav
        aria-label="Breadcrumb"
        className="hidden items-center gap-2 text-gray-500 md:flex"
      >
        {customer ? (
          <>
            <Link className="hover:underline" to="/installer/customers">
              Customers
            </Link>
            <ChevronRight size={15} />
            {quotation && (
              <>
                <Link className="hover:underline" to={customer.pathnameBase}>
                  Customer details
                </Link>
                <ChevronRight size={15} />
              </>
            )}
          </>
        ) : (
          <>
            <span>Workspace</span>
            <ChevronRight size={15} />
          </>
        )}
        <span aria-current="page" className="font-medium text-gray-900">
          {quotation
            ? "Quotation builder"
            : customer
              ? "Customer details"
              : section?.label}
        </span>
      </nav>
      <UserMenu key={pathname} />
    </header>
  );
}
