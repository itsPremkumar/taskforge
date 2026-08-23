import { Routes, Route, Navigate } from "react-router-dom";
import { Shell } from "@/components/layout";
import { Home } from "@/pages/home";
import { AppRegistry } from "@/pages/app-registry";
import { AppDetail } from "@/pages/app-detail";
import { RunHistory } from "@/pages/run-history";
import { LiveRunViewer } from "@/pages/run-viewer";
import { ConfigEditor } from "@/pages/config-editor";

/**
 * Top-level route table. The Shell provides persistent navigation; nested
 * routes render into the main content area.
 */
export function AppRoutes() {
  return (
    <Shell>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/apps" element={<AppRegistry />} />
        <Route path="/apps/:id" element={<AppDetail />} />
        <Route path="/apps/:id/edit" element={<ConfigEditor />} />
        <Route path="/runs" element={<RunHistory />} />
        <Route path="/runs/:id" element={<LiveRunViewer />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  );
}
