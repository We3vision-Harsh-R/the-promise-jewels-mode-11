import { useLayoutEffect } from "react";
import Home from "@/pages/Home/Home.jsx";
import { applyCharcoalTheme } from "@/utils/charcoalTheme.js";

/**
 * Home 2: the Home page, same sections and same content from the admin panel,
 * in a charcoal black theme (see charcoalTheme.js). The Home page itself is untouched.
 */
export default function Home2() {
  useLayoutEffect(() => applyCharcoalTheme(), []);

  return <Home />;
}
