// =============================================================================
// 📱 HighTime (고교타임) - 웹 폰 프레임 호환 공용 모달 래퍼
// - 실제 iOS/Android 앱에서는 기본 React Native <Modal> 그대로 동작
// - PC 웹 브라우저(8081) 미리보기에서는 스마트폰 프레임(430px) 내부 전체를 100% 채우도록 정렬
// =============================================================================

import React from 'react';
import { Modal, ModalProps, Platform, View, useWindowDimensions } from 'react-native';

export const PhoneModal: React.FC<ModalProps> = ({ children, ...props }) => {
  const { width } = useWindowDimensions();

  if (Platform.OS !== 'web') {
    return (
      <Modal statusBarTranslucent {...props}>
        {children}
      </Modal>
    );
  }

  // 실제 모바일 브라우저(<=520px)에서는 가짜 프레임 없이 전체 화면(상단 노치/다이나믹아일랜드 포함)을 꽉 채움
  if (width <= 520) {
    return (
      <Modal statusBarTranslucent {...props} transparent>
        <View
          style={{
            flex: 1,
            width: '100%',
            height: '100%' as any,
            minHeight: '100dvh' as any,
          }}
        >
          {children}
        </View>
      </Modal>
    );
  }

  return (
    <Modal {...props} transparent>
      <View
        style={{
          flex: 1,
          width: '100%',
          minHeight: '100dvh' as any,
          alignItems: 'center',
          justifyContent: 'center',
          paddingVertical: 16,
          paddingHorizontal: 12,
        }}
      >
        <View
          style={{
            width: '100%',
            maxWidth: 430,
            height: '90dvh' as any,
            maxHeight: 860,
            borderRadius: 36,
            padding: 6,
            overflow: 'hidden',
          }}
        >
          <View style={{ flex: 1, borderRadius: 30, overflow: 'hidden' }}>
            {children}
          </View>
        </View>
      </View>
    </Modal>
  );
};
