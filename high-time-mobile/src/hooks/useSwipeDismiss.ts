// 공용 제스처 훅: 아래로 쓸어내려 닫기(Swipe-Down) & 오른쪽으로 쓸어 뒤로가기(Swipe-Right)
import { useEffect, useRef } from 'react';
import { Animated, Easing, PanResponder, Platform } from 'react-native';

/**
 * 모달/바텀시트 상단을 위에서 아래로 쓸어내려 닫는 훅
 */
export function useSwipeDownDismiss(visible: boolean, onClose: () => void) {
  const overlayFade = useRef(new Animated.Value(0)).current;
  const sheetSlideY = useRef(new Animated.Value(400)).current;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (visible) {
      overlayFade.stopAnimation();
      sheetSlideY.stopAnimation();
      overlayFade.setValue(0.2);
      sheetSlideY.setValue(240);
      Animated.parallel([
        Animated.timing(overlayFade, {
          toValue: 1,
          duration: 180,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(sheetSlideY, {
          toValue: 0,
          duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]).start();
      // 안전장치: 애니메이션이 중단되더라도 모달이 투명하거나 내려간 채 멈추지 않도록 보장
      const safetyTimer = setTimeout(() => {
        overlayFade.setValue(1);
        sheetSlideY.setValue(0);
      }, 320);
      return () => clearTimeout(safetyTimer);
    }
  }, [visible]);

  const closeWithSlide = () => {
    Animated.parallel([
      Animated.timing(overlayFade, {
        toValue: 0,
        duration: 170,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(sheetSlideY, {
        toValue: 620,
        duration: 190,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start(() => {
      onCloseRef.current();
    });
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gesture) =>
        gesture.dy > 8 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderMove: (_, gesture) => {
        if (gesture.dy > 0) {
          sheetSlideY.setValue(gesture.dy);
          overlayFade.setValue(Math.max(0.15, 1 - gesture.dy / 420));
        }
      },
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dy > 105 || gesture.vy > 0.68) {
          closeWithSlide();
        } else {
          Animated.parallel([
            Animated.spring(sheetSlideY, {
              toValue: 0,
              bounciness: 5,
              useNativeDriver: Platform.OS !== 'web',
            }),
            Animated.timing(overlayFade, {
              toValue: 1,
              duration: 150,
              useNativeDriver: Platform.OS !== 'web',
            }),
          ]).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(sheetSlideY, {
          toValue: 0,
          bounciness: 5,
          useNativeDriver: Platform.OS !== 'web',
        }).start();
        overlayFade.setValue(1);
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
 */
export function useSwipeRightBack(isOpen: boolean, onBack: () => void) {
  const translateX = useRef(new Animated.Value(0)).current;
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (isOpen) {
      translateX.setValue(0);
    }
  }, [isOpen]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gesture) =>
        gesture.dx > 14 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.4,
      onPanResponderMove: (_, gesture) => {
        if (gesture.dx > 0) {
          translateX.setValue(gesture.dx);
        }
      },
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dx > 85 || gesture.vx > 0.65) {
          Animated.timing(translateX, {
            toValue: 420,
            duration: 180,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: Platform.OS !== 'web',
          }).start(() => {
            translateX.setValue(0);
            onBackRef.current();
          });
        } else {
          Animated.spring(translateX, {
            toValue: 0,
            bounciness: 4,
            useNativeDriver: Platform.OS !== 'web',
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(translateX, {
          toValue: 0,
          bounciness: 4,
          useNativeDriver: Platform.OS !== 'web',
        }).start();
      },
    })
  ).current;

  return {
    translateX,
    swipeBackHandlers: panResponder.panHandlers,
  };
}
