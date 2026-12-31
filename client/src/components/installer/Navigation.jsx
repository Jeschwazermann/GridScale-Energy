import { NavLink } from "react-router-dom";
import { navigation } from "../../constants/installerNavigation";

export default function Navigation({ mobile = false, count, onNavigate }) {
  return (
    <nav
      aria-label={mobile ? "Quick navigation" : "Workspace"}
      className={mobile ? "portal-tabs md:hidden" : "portal-nav"}
    >
      {navigation.map(({ path, label, short, icon: Icon, badge }) => (
        <NavLink key={path} to={path} onClick={onNavigate}>
          <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
          {mobile ? (short ?? label) : label}
          {badge && count > 0 && (
            <span
              className="lead-count"
              aria-label={`${count} available leads`}
            >
              {count > 99 ? "99+" : count}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
