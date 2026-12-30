document.querySelector("#erase").addEventListener("click", async () => {
  const status = document.querySelector("#status");
  status.textContent = "Deleting…";
  const results = await Promise.allSettled([
    async () => localStorage.clear(),
    async () => sessionStorage.clear(),
    async () => {
      if (document.cookie.split("; ").some(value => value.startsWith("nsweb_byok_profiles_v1=")))
        document.cookie = "nsweb_byok_profiles_v1=; Path=/; Max-Age=0; SameSite=Lax";
    },
    async () => {
      if (!navigator.serviceWorker) return;
      const worker = await navigator.serviceWorker.getRegistration();
      if (worker) await worker.unregister();
    },
    async () => {
      if (!globalThis.caches) return;
      await Promise.all((await caches.keys()).map(key => caches.delete(key)));
    },
  ].map(task => task()));
  status.textContent = results.some(result => result.status === "rejected")
    ? "Some data could remain. Clear site data in your browser settings."
    : "Deleted this site’s saved data and this tab’s settings.";
});
