/* Smart QC — the Android app.
   The app is a thin shell around the live web app.

   Online: every launch and every reload loads
   https://elkokany-png.github.io/Smart-QC-Web/?layout=phone straight from the
   site - network first, no cached copy - so a change on the web page is in the
   app on the next open, without a new APK.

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

const LIVE_URL = 'https://elkokany-png.github.io/Smart-QC-Web/?layout=phone';
const LIVE_ORIGIN = 'https://elkokany-png.github.io/';
const LIVE_HOST = 'elkokany-png.github.io';
/* the version the web page reads to know which build it is running in;
   written at build time from mobile/app.json so it can never drift */
const UA_TAG = require('./build-info').userAgent;

const LOADED_KEY = 'smartqc_shell_loaded';   // the page has opened at least once
const SNAP_KEY = 'smartqc_offline_page';     // the last page pulled from the site
const SNAP_AT = 'smartqc_offline_page_at';   // when it was pulled
const SNAP_MAX = 1800000;                    // do not store more than this

export default function App() {
  const ref = useRef(null);
  const [mode, setMode] = useState('live'); // live | offline | fatal
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [savedHtml, setSavedHtml] = useState(null); // null => use the bundled copy
  const everLoaded = useRef(false);
  const modeRef = useRef('live');
  const snapBusy = useRef(false);
  const snapDone = useRef(false);

  useEffect(() => { modeRef.current = mode; }, [mode]);

  useEffect(() => {
    AsyncStorage.getItem(LOADED_KEY)
      .then((v) => { if (v === '1') everLoaded.current = true; })
      .catch(() => {});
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
        const FS = require('expo-file-system');
        const SH = require('expo-sharing');
        const uri = FS.cacheDirectory + (m.filename || 'file.pdf');
        await FS.writeAsStringAsync(uri, m.content, {encoding: FS.EncodingType.Base64});
        if (await SH.isAvailableAsync()) await SH.shareAsync(uri);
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

  /* the live page did not load: keep the shell, open the last saved copy */
  const failed = useCallback(() => {
    if (modeRef.current === 'offline') return;      // already on a saved copy
    setLoading(false);
    AsyncStorage.getItem(SNAP_KEY)
      .then((snap) => {
        if (snap && snap.length > 50000) { setSavedHtml(snap); setMode('offline'); return; }
        if (!everLoaded.current) { setMode('fatal'); return; }
        setSavedHtml(null);                            // first-run bundle
        setMode('offline');
      })
      .catch(() => {
        if (!everLoaded.current) { setMode('fatal'); return; }
        setSavedHtml(null);
        setMode('offline');
      });
  }, []);

  const loaded = useCallback(() => {
    setLoading(false);
    if (modeRef.current === 'live') {
      everLoaded.current = true;
      AsyncStorage.setItem(LOADED_KEY, '1').catch(() => {});
      saveSnapshot();
    }
  }, [saveSnapshot]);

  const retryLive = useCallback(() => {
    setLoading(true);
    setMode('live');
    setReloadKey((k) => k + 1);
  }, []);

  const source = mode === 'offline'
    ? {html: savedHtml || OFFLINE_HTML, baseUrl: LIVE_ORIGIN}
    : {uri: LIVE_URL};

  return (
    <View style={styles.c}>
      <StatusBar style="dark" />
      {mode === 'fatal' ? (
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
          {mode === 'offline' ? (
            <View style={styles.banner}>
              <Text style={styles.bannerText}>
                مفيش نت — دي آخر نسخة نزّلتها من الموقع. اللي بتسجله بيتحفظ هنا وبيترفع أول ما النت يرجع.
              </Text>
              <Pressable onPress={retryLive} style={styles.bannerBtn}>
                <Text style={styles.bannerBtnText}>حاول تاني</Text>
              </Pressable>
            </View>
          ) : null}
          <WebView
            key={mode + ':' + reloadKey}
            ref={ref}
            source={source}
            originWhitelist={['*']}
            applicationNameForUserAgent={UA_TAG}
            cacheEnabled={false}
            cacheMode="LOAD_NO_CACHE"
            javaScriptEnabled
            domStorageEnabled
            allowFileAccess
            mediaPlaybackRequiresUserAction={false}
            setSupportMultipleWindows={false}
            onMessage={onMessage}
            onLoadEnd={loaded}
            onError={(e) => {
              const u = (e.nativeEvent && e.nativeEvent.url) || '';
              if (u && u.indexOf(LIVE_HOST) === -1 && modeRef.current !== 'live') return;
              failed();
            }}
            onHttpError={(e) => {
              const u = (e.nativeEvent && e.nativeEvent.url) || '';
              if (u.indexOf(LIVE_HOST) !== -1) failed();
            }}
            onShouldStartLoadWithRequest={(req) => {
              const url = req.url || '';
              if (/^https?:/i.test(url) && url.indexOf(LIVE_HOST) === -1) {
                Linking.openURL(url).catch(() => {});
                return false;
              }
              return true;
            }}
            style={styles.web}
          />
          {loading && mode === 'live' ? (
            <View style={styles.spinWrap} pointerEvents="none">
              <ActivityIndicator size="large" color="#0b63e5" />
            </View>
          ) : null}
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
