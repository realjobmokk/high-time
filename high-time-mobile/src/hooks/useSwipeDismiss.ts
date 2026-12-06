// 공용 제스처 훅: 아래로 쓸어내려 닫기(Swipe-Down) & 오른쪽으로 쓸어 뒤로가기(Swipe-Right)
// - iOS/Android 네이티브 드라이버(useNativeDriver) + 스프링 물리 곡선으로 60/120fps 부드러운 전환 보장
import { useEffect, useRef } from 'react';
import { Animated, Easing, PanResponder, Platform } from 'react-native';

const USE_NATIVE = Platform.OS !== 'web';

/**
 * 모달/바텀시트 상단을 위에서 아래로 쓸어내려 닫는 훅
 */
export function useSwipeDownDismiss(visible: boolean, onClose: () => void) {
  const overlayFade = useRef(new Animated.Value(0)).current;
  const sheetSlideY = useRef(new Animated.Value(360)).current;
  const isClosingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (visible) {
      isClosingRef.current = false;
      overlayFade.stopAnimation();
      sheetSlideY.stopAnimation();
      overlayFade.setValue(0);
      sheetSlideY.setValue(320);

      Animated.parallel([
        Animated.timing(overlayFade, {
          toValue: 1,
          duration: 210,
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE,
        }),
        Animated.spring(sheetSlideY, {
          toValue: 0,
          damping: 28,
          stiffness: 290,
          mass: 0.9,
          overshootClamping: true,
          useNativeDriver: USE_NATIVE,
        }),
      ]).start();
    }
  }, [visible]);

  const closeWithSlide = () => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    Animated.parallel([
      Animated.timing(overlayFade, {
        toValue: 0,
        duration: 180,
        easing: Easing.out(Easing.quad),
        useNativeDriver: USE_NATIVE,
      }),
      Animated.timing(sheetSlideY, {
        toValue: 560,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE,
      }),
    ]).start(() => {
      isClosingRef.current = false;
      onCloseRef.current();
    });
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gesture) =>
        gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx) * 1.15,
      onPanResponderMove: (_, gesture) => {
        if (gesture.dy > 0) {
          sheetSlideY.setValue(gesture.dy);
          overlayFade.setValue(Math.max(0.1, 1 - gesture.dy / 440));
        }
      },
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dy > 95 || gesture.vy > 0.6) {
          closeWithSlide();
        } else {
          Animated.parallel([
            Animated.spring(sheetSlideY, {
              toValue: 0,
              damping: 26,
              stiffness: 300,
              mass: 0.85,
              useNativeDriver: USE_NATIVE,
            }),
            Animated.timing(overlayFade, {
              toValue: 1,
              duration: 160,
              easing: Easing.out(Easing.quad),
              useNativeDriver: USE_NATIVE,
            }),
          ]).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.parallel([
          Animated.spring(sheetSlideY, {
            toValue: 0,
            damping: 26,
            stiffness: 300,
            mass: 0.85,
            useNativeDriver: USE_NATIVE,
          }),
          Animated.timing(overlayFade, {
            toValue: 1,
            duration: 160,
            useNativeDriver: USE_NATIVE,
          }),
        ]).start();
      },
    })
  ).current;

  return {
    overlayFade,
    sheetSlideY,
    closeWithSlide,
    dragHandlers: panResponder.panHandlers,
  };
}

/**
 * 1:1 채팅방 등에서 왼쪽 → 오른쪽으로 쓸어 이전 목록으로 돌아가는 훅
 * (진입 시 부드러운 iOS 스타일 슬라이드-인 포함)
 */
export function useSwipeRightBack(isOpen: boolean, onBack: () => void) {
  const translateX = useRef(new Animated.Value(0)).current;
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (isOpen) {
      translateX.stopAnimation();
      translateX.setValue(42);
      Animated.spring(translateX, {
        toValue: 0,
        damping: 28,
        stiffness: 320,
        mass: 0.85,
        overshootClamping: true,
        useNativeDriver: USE_NATIVE,
      }).start();
    }
  }, [isOpen]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gesture) =>
        gesture.dx > 12 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.35,
      onPanResponderMove: (_, gesture) => {
        if (gesture.dx > 0) {
          translateX.setValue(gesture.dx);
        }
      },
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dx > 80 || gesture.vx > 0.6) {
          Animated.timing(translateX, {
            toValue: 420,
            duration: 185,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: USE_NATIVE,
          }).start(() => {
            translateX.setValue(0);
            onBackRef.current();
          });
        } else {
          Animated.spring(translateX, {
            toValue: 0,
            damping: 26,
            stiffness: 300,
            mass: 0.85,
            useNativeDriver: USE_NATIVE,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(translateX, {
          toValue: 0,
          damping: 26,
          stiffness: 300,
          mass: 0.85,
          useNativeDriver: USE_NATIVE,
        }).start();
      },
    })
  ).current;

  return {
    translateX,
    swipeBackHandlers: panResponder.panHandlers,
  };
}
