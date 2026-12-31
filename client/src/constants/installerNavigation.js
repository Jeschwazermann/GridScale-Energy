import {
  Calculator,
  ClipboardList,
  Inbox,
  LayoutDashboard,
  Settings,
  Users,
} from "lucide-react";

export const navigation = [
  { label: "Dashboard", icon: LayoutDashboard, path: "/installer/dashboard" },
  {
    label: "Engineering tools",
    short: "Tools",
    icon: Calculator,
    path: "/installer/engineering",
  },
  { label: "Customers", icon: Users, path: "/installer/customers" },
  {
    label: "New assessment",
    short: "Assess",
    icon: ClipboardList,
    path: "/installer/new-assessment",
  },
  { label: "Leads", icon: Inbox, path: "/installer/leads", badge: true },
  { label: "Settings", icon: Settings, path: "/installer/settings" },
];
