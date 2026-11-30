import type { APIRoute } from "astro";
import { accentStylesheet } from "../accent";

/** Built to /accent.css: the app's default accent, as a file from our own origin (the CSP allows no inline styles). */
export const GET: APIRoute = () =>
  new Response(accentStylesheet(), { headers: { "Content-Type": "text/css; charset=utf-8" } });
