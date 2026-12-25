/* Smart QC — the Android app.
   The app is a thin shell around the live web app.

   Online: every launch loads https://elkokany-png.github.io/Smart-QC-Web/
   (?layout=phone, plus the shell version) from the site, with the normal
   WebView cache so a repeat launch paints fast. The saved copy is painted at
   once and the live page replaces it the moment it has painted.

   Offline: after a successful load the shell keeps that exact page, and if the
   site cannot be reached it opens that saved copy instead (with the live site
   as its base address, so it sees the same saved records and the same
   waiting-to-upload list). A small banner says it is the saved copy.
   The copy that ships inside the APK is only the very first-run fallback, for
   a phone that has never once loaded the page.

   The page talks to the phone through window.ReactNativeWebView:
   {type:"mic"} / {type:"micStop"} for the microphone, {type:"speak"} to read a
   reply aloud, {type:"downloadFile"} to save a report. */
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  View, Text, StyleSheet, Platform, StatusBar as RNStatusBar,
  Pressable, ActivityIndicator, Linking,
} from 'react-native';
import {WebView} from 'react-native-webview';
import {StatusBar} from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Speech from 'expo-speech';
import {ExpoSpeechRecognitionModule, useSpeechRecognitionEvent} from 'expo-speech-recognition';

const OFFLINE_HTML = require('./offline-html');

const APP_VERSION = require('./build-info').version;
/* the address carries the shell version, so a phone that still holds an older
   copy of the page under the plain address cannot be served it */
const LIVE_URL = 'https://elkokany-png.github.io/Smart-QC-Web/?layout=phone&v=' + APP_VERSION;
const LIVE_ORIGIN = 'https://elkokany-png.github.io/';
function isLivePage(url) {
  try {
    const requested = new URL(url);
    const livePage = new URL(LIVE_URL);
    return requested.origin === livePage.origin && requested.pathname === livePage.pathname;
  } catch {
    return false;
  }
}
function isInternalUrl(url) {
  try {
    return new URL(url).origin === new URL(LIVE_ORIGIN).origin;
  } catch {
    return false;
  }
}
/* the version the web page reads to know which build it is running in;
   written at build time from mobile/app.json so it can never drift */
const UA_TAG = require('./build-info').userAgent;

const SHELL_VER = 'smartqc_shell_version';   // the shell version that wrote this phone's cache
const LOADED_KEY = 'smartqc_shell_loaded';   // the page has opened at least once
const SNAP_KEY = 'smartqc_offline_page';     // the last page pulled from the site
const SNAP_AT = 'smartqc_offline_page_at';   // when it was pulled
const SNAP_MAX = 1800000;                    // do not store more than this

/* The page hands over a finished report as base64. expo-file-system 19 (SDK 54)
   moved the old writeAsStringAsync API to expo-file-system/legacy, and calling
   it on the main entry threw silently - which is why nothing was saved. Both
   paths are tried: the legacy writer when it exists, the new File API otherwise.
   The file lands in the app cache and the phone's share sheet opens on it, so it
   can be saved to Files, Drive, WhatsApp or anywhere else. */
async function saveAndShare(base64, filename, mime) {
  const SH = require('expo-sharing');
  let uri = null;
  try {
    const L = require('expo-file-system/legacy');
    if (L && typeof L.writeAsStringAsync === 'function' && L.cacheDirectory) {
      const target = L.cacheDirectory + filename;
      await L.writeAsStringAsync(target, base64, {encoding: 'base64'});
      uri = target;
    }
  } catch (e) { uri = null; }
  if (!uri) {
    const {File, Paths} = require('expo-file-system');
    const bin = global.atob ? global.atob(base64) : '';
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const file = new File(Paths.cache, filename);
    try { if (file.exists) file.delete(); } catch (e) {}
    file.create();
    file.write(bytes);
    uri = file.uri;
  }
  const opts = {dialogTitle: filename};
  if (mime) opts.mimeType = String(mime).split(';')[0];
  /* no share sheet means the file cannot be handed to him, so this counts as
     a failure rather than a silent success */
  if (!(await SH.isAvailableAsync())) throw new Error('sharing is not available on this device');
  await SH.shareAsync(uri, opts);
}

export default function App() {
  const ref = useRef(null);
  const savedRef = useRef(null);
  const liveHttpError = useRef(false);
  const [ready, setReady] = useState(false);         // the boot check has finished
  const [liveUrl, setLiveUrl] = useState(LIVE_URL);  // the address this launch opens
  const [snapshot, setSnapshot] = useState(null);    // the last page pulled from the site
  const [liveOk, setLiveOk] = useState(false);       // the live page has painted
  const [offline, setOffline] = useState(false);     // the live page could not be fetched
  const [fatal, setFatal] = useState(false);         // nothing to show at all
  const [reloadKey, setReloadKey] = useState(0);
  const everLoaded = useRef(false);
  const snapBusy = useRef(false);
  const snapDone = useRef(false);
  const freshRef = useRef(false);                    // first launch after a new APK

  /* A new APK can land on a phone that still holds the old page: the copy kept
     for offline use, the WebView cache, anything the browser stored for the
     address. On the first launch after an update all of it is dropped and the
     page is asked for from a fresh address, so an old copy cannot come back.
     The saved copy is read first, so something is on screen straight away. */
  useEffect(() => {
    let alive = true;
    const boot = async () => {
      try {
        const snap = await AsyncStorage.getItem(SNAP_KEY);
        if (alive && snap && snap.length > 50000) { savedRef.current = snap; setSnapshot(snap); }
      } catch (e) {}
      let fresh = false;
      try {
        const prev = await AsyncStorage.getItem(SHELL_VER);
        if (prev !== APP_VERSION) {
          fresh = true;
          await AsyncStorage.multiRemove([SNAP_KEY, SNAP_AT]);
          savedRef.current = null;
        }
        await AsyncStorage.setItem(SHELL_VER, APP_VERSION);
      } catch (e) {}
      try {
        const v = await AsyncStorage.getItem(LOADED_KEY);
        if (v === '1') everLoaded.current = true;
      } catch (e) {}
      freshRef.current = fresh;
      if (!alive) return;
      if (fresh) { setSnapshot(null); setLiveUrl(LIVE_URL + '&fresh=' + Date.now()); }
      setReady(true);
    };
    boot();
    return () => { alive = false; };
  }, []);

  const inject = (js) => ref.current && ref.current.injectJavaScript(js + ';true;');

  /* keep the page we just loaded, so the next launch without a network opens
     this version instead of an old one */
  const saveSnapshot = useCallback(() => {
    if (snapBusy.current || snapDone.current) return;
    snapBusy.current = true;
    snapDone.current = true;
    const go = async () => {
      try {
        const res = await fetch(LIVE_URL, {headers: {'Cache-Control': 'no-cache'}});
        const text = await res.text();
        if (text && text.length > 50000 && text.length < SNAP_MAX && text.indexOf('<html') !== -1) {
          await AsyncStorage.multiSet([[SNAP_KEY, text], [SNAP_AT, new Date().toISOString()]]);
        }
      } catch (e) {
        /* no snapshot this time; the previous one stays */
      } finally {
        snapBusy.current = false;
      }
    };
    setTimeout(go, 4000);
  }, []);

  useSpeechRecognitionEvent('result', (e) => {
    const t = e.results && e.results[0] && e.results[0].transcript;
    if (t && e.isFinal) inject('window.__voiceResult&&window.__voiceResult(' + JSON.stringify(t) + ')');
  });
  useSpeechRecognitionEvent('error', (e) =>
    inject('window.__voiceError&&window.__voiceError(' + JSON.stringify(e.message || 'الصوت مش شغال') + ')'));

  const onMessage = async (ev) => {
    try {
      const m = JSON.parse(ev.nativeEvent.data);
      if (m.type === 'mic') {
        const p = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
        if (!p.granted) { inject('window.__voiceError&&window.__voiceError("محتاج إذن المايك")'); return; }
        ExpoSpeechRecognitionModule.start({lang: m.lang || 'ar-EG', interimResults: false});
      }
      if (m.type === 'micStop') { try { ExpoSpeechRecognitionModule.stop(); } catch (e) {} }
      if (m.type === 'stopSpeaking') { Speech.stop(); }
      if (m.type === 'downloadFile' && m.content) {
        /* the page shows its success message straight away, so it is told what
           actually happened: window.__dlResult("ok") or ("err") */
        try {
          await saveAndShare(m.content, m.filename || 'report.csv', m.mime);
          inject('window.__dlResult&&window.__dlResult("ok")');
        } catch (e) {
          inject('window.__dlResult&&window.__dlResult("err")');
        }
      }
      if (m.type === 'speak' && m.text) {
        Speech.stop();
        Speech.speak(m.text, {language: m.lang || 'ar-EG'});
      }
      if (m.type === 'openUrl' && m.url) {
        Linking.openURL(m.url).catch(() => {});
      }
    } catch (e) {}
  };

  /* the live page did not load: the saved copy stays on screen with a banner */
  const liveFailed = useCallback(() => {
    setLiveOk(false);
    setOffline(true);
    if (!everLoaded.current && !savedRef.current) setFatal(true);
  }, []);

  const liveLoaded = useCallback(() => {
    setLiveOk(true);
    setOffline(false);
    everLoaded.current = true;
    AsyncStorage.setItem(LOADED_KEY, '1').catch(() => {});
    if (freshRef.current) {
      freshRef.current = false;
      try { ref.current && ref.current.clearCache(true); } catch (e) {}
    }
    saveSnapshot();
  }, [saveSnapshot]);

  const retryLive = useCallback(() => {
    setOffline(false);
    setLiveOk(false);
    setReloadKey((k) => k + 1);
  }, []);

  /* what the overlay shows until the live page has painted: the last page
     pulled from the site, or the copy that shipped inside the APK */
  const savedSource = {html: snapshot || OFFLINE_HTML, baseUrl: LIVE_ORIGIN};
  const showSaved = !liveOk && (snapshot || offline);

  return (
    <View style={styles.c}>
      <StatusBar style="dark" />
      {fatal ? (
        <View style={styles.err}>
          <Text style={styles.errMark}>!</Text>
          <Text style={styles.errTitle}>مفيش اتصال بالنت</Text>
          <Text style={styles.errText}>
            أول مرة التطبيق يفتح محتاج نت عشان ينزّل أحدث نسخة. اتأكد من الشبكة وجرب تاني.
          </Text>
          <Pressable onPress={retryLive} style={styles.btn}>
            <Text style={styles.btnText}>حاول تاني</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.flex}>
          {offline ? (
            <View style={styles.banner}>
              <Text style={styles.bannerText}>
                مفيش نت — دي آخر نسخة نزّلتها من الموقع. اللي بتسجله بيتحفظ هنا وبيترفع أول ما النت يرجع.
              </Text>
              <Pressable onPress={retryLive} style={styles.bannerBtn}>
                <Text style={styles.bannerBtnText}>حاول تاني</Text>
              </Pressable>
            </View>
          ) : null}
          {!ready ? (
            <View style={styles.spinWrap}>
              <ActivityIndicator size="large" color="#0b63e5" />
            </View>
          ) : (
            <View style={styles.flex}>
              <WebView
                key={'live:' + reloadKey}
                ref={ref}
                source={{uri: liveUrl}}
                originWhitelist={['*']}
                applicationNameForUserAgent={UA_TAG}
                cacheEnabled={true}
                cacheMode="LOAD_DEFAULT"
                javaScriptEnabled
                domStorageEnabled
                allowFileAccess
                mediaPlaybackRequiresUserAction={false}
                setSupportMultipleWindows={false}
                onMessage={onMessage}
                onLoadStart={(e) => {
                  if (isLivePage(e.nativeEvent.url)) liveHttpError.current = false;
                }}
                onLoad={() => {
                  if (!liveHttpError.current) liveLoaded();
                }}
                onError={(e) => {
                  const u = (e.nativeEvent && e.nativeEvent.url) || '';
                  if (!u || isLivePage(u)) liveFailed();
                }}
                onHttpError={(e) => {
                  const u = (e.nativeEvent && e.nativeEvent.url) || '';
                  if (isLivePage(u)) {
                    liveHttpError.current = true;
                    liveFailed();
                  }
                }}
                onShouldStartLoadWithRequest={(req) => {
                  const url = req.url || '';
                  if (/^https?:/i.test(url) && !isInternalUrl(url)) {
                    Linking.openURL(url).catch(() => {});
                    return false;
                  }
                  return true;
                }}
                style={styles.web}
              />
              {showSaved ? (
                <WebView
                  key={'saved:' + (offline ? 'off' : 'boot')}
                  source={savedSource}
                  originWhitelist={['*']}
                  applicationNameForUserAgent={UA_TAG}
                  javaScriptEnabled
                  domStorageEnabled
                  allowFileAccess
                  mediaPlaybackRequiresUserAction={false}
                  setSupportMultipleWindows={false}
                  onMessage={onMessage}
                  onShouldStartLoadWithRequest={(req) => {
                    const url = req.url || '';
                    if (/^https?:/i.test(url) && !isInternalUrl(url)) {
                      Linking.openURL(url).catch(() => {});
                      return false;
                    }
                    return true;
                  }}
                  style={styles.saved}
                />
              ) : null}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  c: {
    flex: 1,
    backgroundColor: '#f4f6fb',
    paddingTop: Platform.OS === 'android' ? (RNStatusBar.currentHeight || 24) : 0,
  },
  flex: {flex: 1},
  web: {flex: 1, backgroundColor: '#f4f6fb'},
  saved: {...StyleSheet.absoluteFillObject, backgroundColor: '#f4f6fb'},
  spinWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f4f6fb',
  },
  banner: {
    backgroundColor: '#fff4d6',
    borderBottomWidth: 1,
    borderBottomColor: '#f0d48a',
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bannerText: {flex: 1, fontSize: 12.5, lineHeight: 19, color: '#5a4300', textAlign: 'right'},
  bannerBtn: {backgroundColor: '#0b63e5', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999},
  bannerBtnText: {color: '#fff', fontSize: 12.5, fontWeight: '700'},
  err: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28},
  errMark: {
    width: 56, height: 56, borderRadius: 28, textAlign: 'center', textAlignVertical: 'center',
    fontSize: 32, lineHeight: 56, fontWeight: '700', color: '#fff', backgroundColor: '#c62828',
    overflow: 'hidden', marginBottom: 18,
  },
  errTitle: {fontSize: 20, fontWeight: '700', color: '#111c33', marginBottom: 10, textAlign: 'center'},
  errText: {fontSize: 15, lineHeight: 24, color: '#455', textAlign: 'center', marginBottom: 22},
  btn: {backgroundColor: '#0b63e5', paddingHorizontal: 28, paddingVertical: 12, borderRadius: 999},
  btnText: {color: '#fff', fontSize: 16, fontWeight: '700'},
});
