import { createRoot } from "react-dom/client";
import { Root } from "@/main";
import "@/styles/globals.css";

const container = document.getElementById("root")!;
const root = createRoot(container);
root.render(<Root />);
