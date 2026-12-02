// 네이티브(iOS/Android) AsyncStorage 기반 localStorage 폴리필 최우선 로드
import './src/services/nativeStoragePolyfill';

import React, { useEffect, useState } from 'react';
import { Platform, View, ActivityIndicator } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { registerRootComponent } from 'expo';

import App from './App';
import {
  hydrateNativeStorage,
  isNativeStorageHydrated,
} from './src/services/nativeStoragePolyfill';
import { COLORS } from './src/theme/colors';

function RootApp() {
  const [ready, setReady] = useState(
    Platform.OS === 'web' || isNativeStorageHydrated()
  );

  useEffect(() => {
    if (ready) return;
    let mounted = true;
    hydrateNativeStorage().finally(() => {
      if (mounted) setReady(true);
    });
    return () => {
      mounted = false;
    };
  }, [ready]);

  if (!ready) {
    return React.createElement(
      View,
      {
        style: {
          flex: 1,
          backgroundColor: COLORS.bg,
          alignItems: 'center',
          justifyContent: 'center',
        },
      },
      React.createElement(ActivityIndicator, { size: 'large', color: COLORS.accent })
    );
  }

  return React.createElement(SafeAreaProvider, null, React.createElement(App, null));
}

registerRootComponent(RootApp);
