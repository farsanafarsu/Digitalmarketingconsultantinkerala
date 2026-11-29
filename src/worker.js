// Sends every request to one address (https://farsanaa.in) so Google sees a
// single copy of the site, then serves the static files with security and
// caching headers.
const HOST = "farsanaa.in";

// The Google hosts are for Tag Manager, Google Analytics and their preview mode.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://static.cloudflareinsights.com https://*.googletagmanager.com",
  "style-src 'self' 'unsafe-inline' https://*.googletagmanager.com https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.googletagmanager.com https://*.google-analytics.com https://*.g.doubleclick.net https://www.google.com https://www.google.co.in https://*.gstatic.com",
  "connect-src 'self' https://script.google.com https://script.googleusercontent.com https://formsubmit.co https://cloudflareinsights.com https://*.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://*.g.doubleclick.net https://www.google.com https://www.google.co.in",
  "frame-src 'self' https://*.googletagmanager.com",
  "frame-ancestors 'self'",
  "form-action 'self' https://formsubmit.co",
  "base-uri 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests",
].join("; ");

const SECURITY = {
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy": CSP,
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (!local && (url.hostname !== HOST || url.protocol !== "https:")) {
      url.hostname = HOST;
      url.protocol = "https:";
      url.port = "";
      return Response.redirect(url.toString(), 301);
    }

    // Three service pages moved from "-specialist-" to "-expert-" addresses on 26 Nov 2026.
    // Old links and Google's old entries are sent to the new page permanently.
    const moved = url.pathname.match(/^\/(seo|meta-ads|google-ads)-specialist-kerala(\/.*)?$/);
    if (moved) {
      url.pathname = "/" + moved[1] + "-expert-kerala" + (moved[2] && moved[2] !== "/index.html" ? moved[2] : "/");
      return Response.redirect(url.toString(), 301);
    }
    // The influencer page moved to an "-expert-" address on 29 Nov 2026.
    const inf = url.pathname.match(/^\/influencer-marketing-kerala(\/.*)?$/);
    if (inf) {
      url.pathname = "/influencer-marketing-expert-kerala" + (inf[1] && inf[1] !== "/index.html" ? inf[1] : "/");
      return Response.redirect(url.toString(), 301);
    }

    // Google's verification file must return 200 at its exact .html URL,
    // not the asset server's redirect to the extensionless path.
    let assetRequest = request;
    if (/^\/google[0-9a-f]+\.html$/.test(url.pathname)) {
      url.pathname = url.pathname.slice(0, -5);
      assetRequest = new Request(url, request);
    }

    const res = await env.ASSETS.fetch(assetRequest);
    // The asset server adds the trailing slash (/about-farsana -> /about-farsana/)
    // with a temporary 307; make it permanent so Google keeps only the slash URL.
    const loc = res.headers.get("Location");
    if ((res.status === 307 || res.status === 308) && loc) {
      const to = new URL(loc, request.url);
      if (to.hostname === url.hostname) return Response.redirect(to.toString(), 301);
    }
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(SECURITY)) out.headers.set(k, v);

    const type = out.headers.get("Content-Type") || "";
    if (/^text\/(html|plain|css|xml)|javascript|json/.test(type) && !/charset/i.test(type)) {
      out.headers.set("Content-Type", type + "; charset=utf-8");
    }
    // Files under /assets/ change rarely; CSS and JS are linked with ?v= so a
    // new version is fetched as soon as the HTML changes.
    // Font files never change under the same name, so browsers can keep them for a year.
    if (res.status === 200 && url.pathname.startsWith("/assets/fonts/")) {
      out.headers.set("Cache-Control", "public, max-age=31536000, immutable");
    } else if (res.status === 200 && url.pathname.startsWith("/assets/")) {
      out.headers.set("Cache-Control", "public, max-age=2592000");
    }
    return out;
  },
};
