import type { Metadata } from "next";
import { ShaderLabClient } from "./shader-lab-client";

export const metadata: Metadata = {
  title: "Shader Lab · Retrospectiva",
  robots: { index: false, follow: false },
};

export default function ShaderLabPage() {
  return <ShaderLabClient />;
}
