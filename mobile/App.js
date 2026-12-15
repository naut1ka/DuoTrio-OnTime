import { useCallback, useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { Fraunces_400Regular } from '@expo-google-fonts/fraunces/400Regular';
import { Fraunces_700Bold } from '@expo-google-fonts/fraunces/700Bold';
import { AlegreyaSans_400Regular } from '@expo-google-fonts/alegreya-sans/400Regular';
import { AlegreyaSans_500Medium } from '@expo-google-fonts/alegreya-sans/500Medium';
import { AlegreyaSans_700Bold } from '@expo-google-fonts/alegreya-sans/700Bold';
import { IMFellEnglishSC_400Regular } from '@expo-google-fonts/im-fell-english-sc/400Regular';
import { AuthProvider } from './src/context/AuthContext';
import RootNavigator from './src/navigation/RootNavigator';
import IntroSplash from './src/components/IntroSplash';
import { colors } from './src/theme';

export const FONT_WAIT_MS = 3000;

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Fraunces_400Regular,
    Fraunces_700Bold,
    AlegreyaSans_400Regular,
    AlegreyaSans_500Medium,
    AlegreyaSans_700Bold,
    IMFellEnglishSC_400Regular,
  });
  const [introDone, setIntroDone] = useState(false);
  const [waitedForFonts, setWaitedForFonts] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setWaitedForFonts(true), FONT_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  const hideNativeSplash = useCallback(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  const appReady = fontsLoaded || Boolean(fontError) || waitedForFonts;

  return (
    <SafeAreaProvider style={{ backgroundColor: colors.background }}>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        {appReady ? (
          <AuthProvider>
            <StatusBar style="dark" />
            <RootNavigator />
          </AuthProvider>
        ) : null}
        {introDone ? null : (
          <IntroSplash fontsLoaded={fontsLoaded} onReady={hideNativeSplash} onDone={() => setIntroDone(true)} />
        )}
      </View>
    </SafeAreaProvider>
  );
}
