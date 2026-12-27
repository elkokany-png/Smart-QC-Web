/* Smart QC — the service worker is retired.

   The page now opens from the browser's own cache, which is what makes a
   reload instant, and the page checks version.json itself on every open, so a
   newer build lands on a plain refresh with no reset. Nothing needs a worker
   any more, so this one deletes every saved copy it made and takes itself out
   of the way. It never answers a request. */
const PREFIX = 'smartqc-';
self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.filter(function(k){ return k.indexOf(PREFIX) === 0; })
        .map(function(k){ return caches.delete(k); }));
    }).then(function(){ return self.registration.unregister(); }).catch(function(){})
  );
});
