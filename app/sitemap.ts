import { siteUrl } from "@/lib/settings";
import { searchProducts } from "@/lib/products";
export const dynamic="force-dynamic";
export default function sitemap(){
  return ["","/shop",...searchProducts({}).map(p=>"/product/"+p.id)].map(path=>({url:siteUrl()+path}));
}
