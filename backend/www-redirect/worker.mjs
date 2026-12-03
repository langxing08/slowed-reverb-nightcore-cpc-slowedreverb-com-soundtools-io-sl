// www.slowrv.com canonicalizes to the apex https://slowrv.com with a 301,
// preserving path and query. This utility Worker exists because the owner
// asked for slowrv.com to serve immediately (2026-12-03) without waiting for
// the next release: the production Worker runs the version that went live
// then, which redirects workers.dev hosts only, not www. It is bound to
// www.slowrv.com as a Workers custom domain (PUT /accounts/{account}/workers/domains),
// while the apex stays bound to the site's own Worker. The next release
// carries the same www redirect inside worker.mjs, so either host answering
// is correct and this Worker is belt and braces, never a second site.
// Deploy: cd backend/www-redirect && npx wrangler deploy
export default {
  fetch(request) {
    const url = new URL(request.url);
    url.protocol = "https:";
    url.hostname = "slowrv.com";
    url.port = "";
    return new Response(null, {
      status: 301,
      headers: {
        Location: url.toString(),
        "Cache-Control": "public, max-age=3600",
        "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
};
