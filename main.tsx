import { createRoot } from "react-dom/client";
import Home from "./app/page";
import "./app/globals.css";
import "./app/palette.css";
import "./app/pair.css";
import "./app/planning.css";

createRoot(document.getElementById("root")!).render(<Home/>);
