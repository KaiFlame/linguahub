import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

const element = document.getElementById("root");
if (!element) throw new Error("Elemento principal ausente.");
createRoot(element).render(<App />);
