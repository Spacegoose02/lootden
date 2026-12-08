import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { AuthProvider } from "./auth";
import "./styles.css";
import "./fx.css";
import "./fun.css";
import { registerServiceWorker } from "./pwa";
import { watchAndroidHandheld } from "./android";
import { Boundary, watchForNewBuild } from "./components/Boundary";

watchForNewBuild();
registerServiceWorker();
watchAndroidHandheld();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Boundary whole>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </Boundary>
  </StrictMode>,
);
