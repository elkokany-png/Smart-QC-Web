/* Smart QC — offline shell.
   A page always comes from the network, never from the HTTP cache, so a new
   build shows on the next open. The saved copy is only used when the network
   really fails (offline), never as a shortcut while the download is slow.
   Everything else falls back to the cache when the phone is offline.

   The saved copy belongs to one build: the build number is in its name, the
   page registers this file as sw.js?v=<build>, and a new build therefore
   installs a new worker with an empty saved copy and deletes the older ones.
   That is what makes a plain refresh pick up a new build — no /reset/. */
const BUILD = '1.2.68';
const CACHE = 'smartqc-' + BUILD;
const FILES = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-mask-512.png'];

self.addEventListener('install', function(e){
  /* cache:'reload' asks the site itself, not the HTTP cache, so the copy
     saved here is the build that is on the site now */
  e.waitUntil(caches.open(CACHE).then(function(c){
    return c.addAll(FILES.map(function(u){ return new Request(u, {cache:'reload'}); }));
  }).then(function(){ return self.skipWaiting(); }));
});
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k !== CACHE; }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener('message', function(e){
  if(e.data && e.data.type === 'SKIP_WAITING'){ try{ self.skipWaiting(); }catch(err){} }
});
self.addEventListener('fetch', function(e){
  if(e.request.method !== 'GET') return;
  var url = new URL(e.request.url);
  if(url.origin !== location.origin) return;
  /* the build number beside the page is never cached: the page asks it which
     build is on the site now, and a saved answer would be a lie */
  if(/\/version\.json$/.test(url.pathname)){
    e.respondWith(fetch(e.request, {cache:'no-store'}).catch(function(){
      return caches.match(e.request, {ignoreSearch:true});
    }));
    return;
  }
  var isPage = e.request.mode === 'navigate' || /\.html?$/.test(url.pathname) || url.pathname.endsWith('/');
  if(isPage){
    /* the saved copy of one page, whatever address it was saved under */
    function cachedPage(){
      return caches.match(e.request, {ignoreSearch:true}).then(function(hit){
        return hit || caches.match('./index.html');
      });
    }
    function save(res){
      if(res && res.ok){
        var one = res.clone(), two = res.clone();
        caches.open(CACHE).then(function(c){
          try{ c.put(e.request, one); }catch(err){}
          try{ c.put(new Request('./index.html'), two); }catch(err){}
        }).catch(function(){});
      }
      return res;
    }
    /* A reload that is chasing a newer build carries ?v=<build>: it must come
       from the site itself, never from the saved copy — that is how a new
       build lands on a plain refresh without /reset/. */
    if(url.searchParams.has('v')){
      e.respondWith(
        fetch(e.request, {cache:'no-store'}).then(save).catch(function(){
          return cachedPage().then(function(hit){
            return hit || new Response('', {status:503});
          });
        })
      );
      return;
    }
    /* Every other open or reload draws the saved copy at once — no waiting
       for the network, so no logo flash on a reload — and the fresh copy is
       fetched behind it and saved for the next open. The page checks
       version.json itself and moves to a newer build when there is one. */
    e.respondWith(
      cachedPage().then(function(hit){
        var fresh = fetch(e.request, {cache:'no-store'}).then(save).catch(function(){ return null; });
        if(hit){
          e.waitUntil(fresh);
          return hit;
        }
        return fresh.then(function(res){
          return res || new Response('', {status:503});
        });
      })
    );
    return;
  }
  e.respondWith(
    caches.match(e.request, {ignoreSearch:true}).then(function(hit){
      if(hit) return hit;
      return fetch(e.request).then(function(res){
        var copy = res.clone();
        caches.open(CACHE).then(function(c){ try{ c.put(e.request, copy); }catch(err){} });
        return res;
      }).catch(function(){
        return caches.match('./index.html');
      });
    })
  );
});
