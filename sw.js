/* Smart QC — offline shell.
   Pages are network-first so a new build is picked up on the next open;
   everything else falls back to the cache when the phone is offline. */
const CACHE = 'smartqc-v4';
const FILES = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-mask-512.png'];

self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(FILES); }).then(function(){ return self.skipWaiting(); }));
});
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k !== CACHE; }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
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
    /* A page still goes to the network first, so a new build shows up on the
       next open. Two changes make opening fast without that going stale:
       the request uses the browser's own HTTP cache (the site says ten
       minutes, and that is honoured instead of being thrown away with
       no-store), and if the network has not answered in 1.2 seconds the
       saved copy is shown at once while the download carries on in the
       background and lands in the cache for the next open. */
    function cachedPage(){
      return caches.match(e.request, {ignoreSearch:true}).then(function(hit){
        return hit || caches.match('./index.html');
      });
    }
    e.respondWith(new Promise(function(resolve){
      var done = false;
      function finish(res){
        if(done || !res) return;
        done = true;
        resolve(res);
      }
      var timer = setTimeout(function(){
        cachedPage().then(finish).catch(function(){});
      }, 1200);
      fetch(e.request, {cache:'default'}).then(function(res){
        clearTimeout(timer);
        var copy = res.clone();
        caches.open(CACHE).then(function(c){ try{ c.put(e.request, copy); }catch(err){} });
        finish(res);
      }).catch(function(){
        clearTimeout(timer);
        cachedPage().then(finish).catch(function(){ finish(new Response('', {status:503})); });
      });
    }));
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
