import Link from "next/link";
export default function NotFound() {
  return <main className="standalone-state"><img src="/brand/forgekit-mark.svg" width="40" height="40" alt="ForgeKit"/><span className="eyebrow">404 / PAGE NOT FOUND</span><h1>这个页面暂时不在工作空间里。</h1><p>检查一下地址，或返回创作中心选择工作空间。</p><Link className="btn btn-primary" href="/home">返回创作中心</Link></main>;
}
