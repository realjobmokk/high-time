// =============================================================================
// HighTime - 네이티브(iOS/Android) AsyncStorage 기반 localStorage 호환 브릿지
// - 웹에서는 기본 window.localStorage를 그대로 사용
// - 네이티브에서는 AsyncStorage 데이터를 앱 시작 시 메모리 캐시로 로드한 뒤
//   동기식 localStorage API(getItem/setItem/removeItem/clear)를 제공
// =============================================================================

import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const memoryCache = new Map<string, string>();
let isHydrated = Platform.OS === 'web';

/** 네이티브 환경에 globalThis.localStorage 폴리필 등록 */
export function installNativeLocalStoragePolyfill(): void {
  if (Platform.OS === 'web') return;
  if (typeof globalThis.localStorage !== 'undefined' && (globalThis.localStorage as any).__hightimePolyfill) {
    return;
  }

  const polyfillStorage = {
    __hightimePolyfill: true,
    get length() {
      return memoryCache.size;
    },
    key(index: number): string | null {
      const keys = Array.from(memoryCache.keys());
      return keys[index] ?? null;
    },
    getItem(key: string): string | null {
      return memoryCache.has(key) ? memoryCache.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      const str = String(value);
      memoryCache.set(key, str);
      AsyncStorage.setItem(key, str).catch(() => {});
    },
    removeItem(key: string): void {
      memoryCache.delete(key);
      AsyncStorage.removeItem(key).catch(() => {});
    },
    clear(): void {
      memoryCache.clear();
      AsyncStorage.clear().catch(() => {});
    },
  };

  try {
    (globalThis as any).localStorage = polyfillStorage;
    if (typeof window !== 'undefined') {
      (window as any).localStorage = polyfillStorage;
    }
  } catch {
    // 무시
  }
}

/** 앱 최초 렌더링 전 AsyncStorage → 메모리 캐시로 모든 저장값 복원 */
export async function hydrateNativeStorage(): Promise<void> {
  installNativeLocalStoragePolyfill();
  if (Platform.OS === 'web' || isHydrated) return;

  try {
    const keys = await AsyncStorage.getAllKeys();
    if (keys.length > 0) {
      const pairs = await AsyncStorage.multiGet(keys);
      for (const [k, v] of pairs) {
        if (k && v !== null) {
          memoryCache.set(k, v);
        }
      }
    }
  } catch {
    // 저장소 읽기 실패 시 빈 캐시로 진행
  } finally {
    isHydrated = true;
  }
}

export function isNativeStorageHydrated(): boolean {
  return isHydrated;
}

// 모듈 임포트 즉시 네이티브 폴리필 장착
installNativeLocalStoragePolyfill();
