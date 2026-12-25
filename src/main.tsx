import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./App";
import "./index.css";
import { installViewportRepair } from "./lib/viewport";
import { startAppUpdates } from "./services/app-update";

installViewportRepair();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Service Worker nur im Produktions-Build: App-Shell offline, Hinweis auf neue Versionen.
if (import.meta.env.PROD) startAppUpdates();
