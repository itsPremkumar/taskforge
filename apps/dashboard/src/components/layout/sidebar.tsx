import { NavLink } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Icons } from "@/components/ui";

const nav = [
  { to: "/", label: "Home", icon: "play" },
  { to: "/apps", label: "App Registry", icon: "fileText" },
  { to: "/runs", label: "Run History", icon: "externalLink" },
];

export function Sidebar() {
  return (
    <nav
      aria-label="Main navigation"
      className="flex h-screen w-64 flex-col gap-y-1 overflow-y-auto border-r border-neutral-200 bg-neutral-50/50 p-4 dark:border-neutral-800 dark:bg-neutral-950"
    >
      <div className="flex items-center gap-2 px-2 py-4 text-xl font-semibold text-primary-700">
        <Icons.play className="h-6 w-6" />
        TaskForge
      </div>
      <ul className="space-y-1">
        {nav.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium",
                  "hover:bg-neutral-100 hover:text-neutral-900",
                  isActive
                    ? "bg-primary-50 text-primary-700"
                    : "text-neutral-700",
                )
              }
            >
              {item.icon && (
                <span aria-hidden="true">
                  {(() => {
                    const Icon = Icons[item.icon as keyof typeof Icons];
                    return Icon ? <Icon className="h-4 w-4" /> : null;
                  })()}
                </span>
              )}
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Header() {
  return (
    <header className="flex h-14 items-center justify-between gap-4 border-b border-neutral-200 bg-white px-4 dark:border-neutral-800 dark:bg-neutral-950">
      <h1 className="text-lg font-semibold text-neutral-900">
        TaskForge Dashboard
      </h1>
      <div className="flex items-center gap-2">
        <span className="sr-only">User menu</span>
        <button
          type="button"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-200 text-neutral-700"
          aria-label="User menu"
        >
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-5.8 2.6-5.8 5.8v2.4h11.6v-2.4c0-3.2-2.6-5.8-5.8-5.8z" />
          </svg>
        </button>
      </div>
    </header>
  );
}
