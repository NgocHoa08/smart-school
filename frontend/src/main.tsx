import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import { UiThemeProvider } from "./context/UiThemeContext";
import App from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <UiThemeProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </UiThemeProvider>
    </BrowserRouter>
  </React.StrictMode>
);
