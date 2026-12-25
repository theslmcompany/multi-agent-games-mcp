import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { FeedbackButton } from "./FeedbackButton";
import { initFeedback } from "./feedback";
import "./styles.css";

void initFeedback();

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
    <FeedbackButton />
  </React.StrictMode>
);
