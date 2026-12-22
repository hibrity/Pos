import { useEffect, useState } from "react";
import { Pdv } from "./pages/Pdv";
import { Totem } from "./pages/Totem";
import { Admin } from "./pages/Admin";
import { Scan } from "./pages/Scan";
import { Vision } from "./pages/Vision";

type Route = "/pdv" | "/totem" | "/admin" | "/scan" | "/vision";

function currentRoute(): Route {
  const h = window.location.hash.replace(/^#/, "");
  if (h === "/totem" || h === "/admin" || h === "/scan" || h === "/vision") return h;
  return "/pdv";
}

export function App() {
  const [route, setRoute] = useState<Route>(currentRoute);

  useEffect(() => {
    const onHash = () => setRoute(currentRoute());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const isTotem = route === "/totem";

  if (isTotem) {
    return (
      <div className="app">
        <main>
          <Totem />
        </main>
      </div>
    );
  }

  return (
    <div className="app">
      <nav className="topbar">
        <strong>SuperPOS</strong>
        <div className="tabs">
          <a href="#/pdv" className={route === "/pdv" ? "active" : ""}>PDV</a>
          <a href="#/totem" className={isTotem ? "active" : ""}>Totem</a>
          <a href="#/admin" className={route === "/admin" ? "active" : ""}>Admin</a>
          <a href="#/scan" className={route === "/scan" ? "active" : ""}>Scan & Go</a>
          <a href="#/vision" className={route === "/vision" ? "active" : ""}>Visão (P&D)</a>
        </div>
      </nav>
      <main>
        {route === "/pdv" && <Pdv />}
        {route === "/admin" && <Admin />}
        {route === "/scan" && <Scan />}
        {route === "/vision" && <Vision />}
      </main>
    </div>
  );
}
