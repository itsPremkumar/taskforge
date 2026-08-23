import type { ReactNode } from "react";
import { Header, Sidebar } from "./sidebar";

interface ShellProps {
  children: ReactNode;
}

/** Top-level layout: persistent sidebar + header + main content area. */
export function Shell({ children }: ShellProps) {
  return (
    <div className="flex h-screen w-full">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Header />
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
