import { NavLink } from 'react-router-dom'

const links = [
  { to: '/apps', label: 'Apps' },
  { to: '/runs', label: 'Run History' },
]

export function NavBar() {
  return (
    <nav
      className="flex items-center justify-between border-b border-gray-200 bg-white/70 px-4 py-3 dark:border-gray-700 dark:bg-gray-900/70"
      aria-label="Main navigation"
    >
      <div className="flex items-center gap-4">
        <span
          className="text-lg font-bold text-gray-900 dark:text-gray-100"
          aria-label="TaskForge"
        >
          TaskForge
        </span>
        <div className="hidden gap-2 sm:flex">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                `rounded-md px-3 py-1.5 text-sm font-medium ${
                  isActive
                    ? 'bg-blue-100 text-blue-900 dark:bg-blue-900/30 dark:text-blue-200'
                    : 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100'
                }`
              }
            >
              {l.label}
            </NavLink>
          ))}
        </div>
      </div>
    </nav>
  )
}
