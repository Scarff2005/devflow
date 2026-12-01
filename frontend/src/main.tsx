import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/components.css";
import "./styles/layout.css";
import "./styles/pages.css";
import App from "./App";
import { queryClient } from "./lib/queryClient";
import { ensureCsrf } from "./lib/api";

ensureCsrf().catch(() => {
  // The login screen surfaces an actionable error if the API is unreachable.
});

const container = document.getElementById("root");
if (!container) {
  throw new Error("Root container is missing.");
}

createRoot(container).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
