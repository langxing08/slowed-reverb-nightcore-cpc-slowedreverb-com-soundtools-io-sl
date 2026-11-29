import type { PageContent, Route, SiteConfig } from "@/lib/content";
import { LegalDoc } from "@/components/site/LegalDoc";

export default function TermsPage({
  content,
  config,
  route,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
}) {
  return <LegalDoc content={content} config={config} path={route.path} />;
}
