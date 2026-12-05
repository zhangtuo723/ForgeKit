import type { Metadata } from "next";
import ForgeLanding from "@/components/forge-landing";

export const metadata: Metadata = {
  title: { absolute: "ForgeKit · 从剧本，到镜头" },
  description: "ForgeKit 影视创作工作空间。在幕间 Studio 编写剧本、整理人物与素材，在 3D 导演工作台搭建场景、调度机位并预演镜头。",
};

export default function Home() {
  return <ForgeLanding />;
}
