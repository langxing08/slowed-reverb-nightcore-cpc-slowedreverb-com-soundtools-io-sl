// The owner's analytics tags (lib/site-config.json "analyticsTags"). They load
// on the production site only — a preview build must stay out of analytics —
// and every host they need is listed in the CSP script-hosts list the build
// emits (scripts/csp-script-hosts.mjs).
import { isPreviewDeployment, type SiteConfig } from "@/lib/site-config";

export function AnalyticsTags({ config }: { config: SiteConfig }) {
  if (isPreviewDeployment()) return null;
  const tags = config.analyticsTags;
  if (!tags) return null;
  return (
    <>
      {tags.ga4 ? (
        <>
          <script async src={`https://www.googletagmanager.com/gtag/js?id=${tags.ga4}`} />
          <script
            dangerouslySetInnerHTML={{
              __html:
                "window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}" +
                "gtag('js',new Date());gtag('config','" +
                tags.ga4 +
                "');",
            }}
          />
        </>
      ) : null}
      {tags.clarity ? (
        <script
          dangerouslySetInnerHTML={{
            __html:
              '(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};' +
              't=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;' +
              "y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})" +
              '(window,document,"clarity","script","' +
              tags.clarity +
              '");',
          }}
        />
      ) : null}
      {tags.cloudflare ? (
        <script
          defer
          src="https://static.cloudflareinsights.com/beacon.min.js"
          data-cf-beacon={JSON.stringify({ token: tags.cloudflare })}
        />
      ) : null}
      {tags.plausible?.src ? (
        <script defer data-domain={tags.plausible.domain ?? ""} src={tags.plausible.src} />
      ) : null}
    </>
  );
}
