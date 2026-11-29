import type { PageContent, Route, SiteConfig } from "@/lib/content";
import { LegalDoc } from "@/components/site/LegalDoc";

export default function PrivacyPage({
  content,
  config,
  route,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
}) {
  const schema = content.schema as { dateModified?: string } | undefined;
  return (
    <LegalDoc
      content={content}
      config={config}
      path={route.path}
      dateModified={schema?.dateModified}
    />
  );
}
