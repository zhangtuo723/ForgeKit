import type { Metadata } from "next";
import { HomeWorkspace } from "@/components/home-workspace";
import "../module-home.css";

export const metadata: Metadata = {
  title: "创作中心",
};

export default function HomePage() {
  return <HomeWorkspace />;
}
