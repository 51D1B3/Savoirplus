import { clientsClaim } from "workbox-core";
import { ExpirationPlugin } from "workbox-expiration";
import { createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { CacheFirst, StaleWhileRevalidate } from "workbox-strategies";
import { RangeRequestsPlugin } from "workbox-range-requests";

precacheAndRoute(self.__WB_MANIFEST);
clientsClaim();

self.addEventListener("message", (evenement) => {
  if (evenement.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (evenement) => {
  evenement.waitUntil(
    Promise.all([
      caches.delete("catalogue-v1"),
      caches.delete("catalogue-filtres-v1"),
    ]),
  );
});

const gestionnairePage = createHandlerBoundToURL("/index.html");
registerRoute(
  new NavigationRoute(gestionnairePage, {
    denylist: [/^\/api(?:\/|$)/],
  }),
);

registerRoute(
  ({ request, url }) => request.method === "GET" && url.pathname === "/api/catalogue",
  new StaleWhileRevalidate({
    cacheName: "catalogue-v1",
    plugins: [
      new ExpirationPlugin({
        maxEntries: 1,
        maxAgeSeconds: 30 * 24 * 60 * 60,
      }),
    ],
  }),
);

const pdfEnregistreSeulement = new CacheFirst({
  cacheName: "pdf-v1",
  plugins: [
    new RangeRequestsPlugin(),
    {
      cacheWillUpdate: async () => null,
    },
  ],
});

registerRoute(
  ({ request, url }) =>
    request.method === "GET" && /^\/api\/cours\/\d+\/fichier$/.test(url.pathname),
  async ({ request, event }) => {
    try {
      return await pdfEnregistreSeulement.handle({ request, event });
    } catch {
      return new Response(
        JSON.stringify({
          erreur: "Ce cours n'est pas enregistré. Connectez-vous à internet pour l'ouvrir ou l'enregistrer.",
        }),
        {
          status: 503,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        },
      );
    }
  },
);
