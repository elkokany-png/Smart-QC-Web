/* Smart QC — the Android app.
   The app is a thin shell around the live web app: it opens
   https://elkokany-png.github.io/Smart-QC-Web/ in a WebView, so every
   update on the web page shows up here without reinstalling anything.
   If the phone has no internet, a plain Arabic screen with a retry
   button replaces the blank page.
   The page talks to the phone through window.ReactNativeWebView:
   {type:"mic"} / {type:"micStop"} for the microphone, {type:"speak"}
   to read a reply aloud, {type:"downloadFile"} to save a report. */
import React, {useRef, useState} from 'react';
import {
  View, Text, StyleSheet, Platform, StatusBar as RNStatusBar,
  Pressable, ActivityIndicator, Linking,
} from 'react-native';
import {WebView} from 'react-native-webview';
import {StatusBar} from 'expo-status-bar';
import * as Speech from 'expo-speech';
import {ExpoSpeechRecognitionModule, useSpeechRecognitionEvent} from 'expo-speech-recognition';

/* ?layout=phone: the app always opens in the phone layout, with the bottom bar,
   even though a WebView is not a home-screen install */
const LIVE_URL = 'https://elkokany-png.github.io/Smart-QC-Web/?layout=phone';
const LIVE_HOST = 'elkokany-png.github.io';
const UA_TAG = 'SmartQCApp/1.0';

export default function App() {
  const ref = useRef(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  const inject = (js) => ref.current && ref.current.injectJavaScript(js + ';true;');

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

  const retry = () => {
    setFailed(false);
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  return (
    <View style={styles.c}>
      <StatusBar style="dark" />
      {failed ? (
        <View style={styles.err}>
          <Text style={styles.errMark}>!</Text>
          <Text style={styles.errTitle}>مفيش اتصال بالنت</Text>
          <Text style={styles.errText}>
            التطبيق بيجيب أحدث نسخة من على النت. اتأكد من الشبكة وجرب تاني.
          </Text>
          <Pressable onPress={retry} style={styles.btn}>
            <Text style={styles.btnText}>حاول تاني</Text>
          </Pressable>
        </View>
      ) : (
        <WebView
          key={reloadKey}
          ref={ref}
          source={{uri: LIVE_URL}}
          originWhitelist={['*']}
          applicationNameForUserAgent={UA_TAG}
          javaScriptEnabled
          domStorageEnabled
          allowFileAccess
          mediaPlaybackRequiresUserAction={false}
          setSupportMultipleWindows={false}
          onMessage={onMessage}
          onLoadEnd={() => setLoading(false)}
          onError={() => { setLoading(false); setFailed(true); }}
          onHttpError={(e) => {
            const u = (e.nativeEvent && e.nativeEvent.url) || '';
            if (u.indexOf(LIVE_HOST) !== -1) { setLoading(false); setFailed(true); }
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
      )}
      {loading && !failed ? (
        <View style={styles.spinWrap} pointerEvents="none">
          <ActivityIndicator size="large" color="#0b63e5" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  c: {
    flex: 1,
    backgroundColor: '#f4f6fb',
    paddingTop: Platform.OS === 'android' ? (RNStatusBar.currentHeight || 24) : 0,
  },
  web: {flex: 1, backgroundColor: '#f4f6fb'},
  spinWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f4f6fb',
  },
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
