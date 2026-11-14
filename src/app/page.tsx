import type { Metadata } from "next";
import ForgeLanding from "@/components/forge-landing";

export const metadata: Metadata = {
  title: { absolute: "ForgeKit · 一座城市，为故事开工" },
  description: "走进一座持续运转的 3D 影视创作城市。从编剧室、演员排练与片场拍摄，到摄影机调度和预演审片，沿着制作流程开启你的下一段故事。",
};

export default function Home() {
  return <ForgeLanding />;
}
