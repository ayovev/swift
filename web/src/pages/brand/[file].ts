import type { APIRoute, GetStaticPaths } from "astro";
import { BRAND_FILES } from "../../brandFiles";

/** The Brand page's downloads at stable addresses (/brand/swift-lockup-ink.svg and so on), built once as static files. */
export const getStaticPaths = (() =>
  BRAND_FILES.map((file) => ({ params: { file: file.name }, props: { body: file.body } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => {
  const body = props.body as string | Uint8Array<ArrayBuffer>;
  return new Response(body, { headers: { "Content-Type": typeof body === "string" ? "image/svg+xml" : "image/png" } });
};
