// =============================================================================
// HighTime - 게시글 신고 모달 (전공게시판 · 우리학교 자유게시판 공용)
// - 전공게시판: "전공과 무관한 잡담(자유게시판 내용)"을 1순위 사유로 제공
// - 우리학교 게시판: 부적절·이상한 내용, 비방·저격, 도배 등 사유 제공
// - 신고 시 내 화면에서 즉시 숨김 옵션 기본 활성화
// =============================================================================

import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PhoneModal } from '../components/PhoneModal';
import { COLORS } from '../theme/colors';
import { ReportBoardType } from '../services/reportService';

const MAJOR_REPORT_REASONS = [
  '전공과 무관한 잡담 (자유게시판 내용)',
  '욕설 · 비방 · 혐오 표현',
  '광고 · 도배 · 상업적 홍보',
  '음란물 · 불쾌하거나 이상한 내용',
  '개인정보 노출 · 연락처 유도',
  '기타 사유',
];

const SCHOOL_REPORT_REASONS = [
  '불쾌하거나 이상한 내용 · 음란물',
  '욕설 · 비방 · 특정인 저격',
  '광고 · 도배 · 낚시성 글',
  '개인정보 노출 · 연락처 유도',
  '게시판 성격에 맞지 않는 글',
  '기타 사유',
];

interface ReportPostModalProps {
  visible: boolean;
  boardType: ReportBoardType;
  postTitle: string;
  onClose: () => void;
  onSubmit: (reason: string, detail: string, hideForMe: boolean) => void;
}

export const ReportPostModal: React.FC<ReportPostModalProps> = ({
  visible,
  boardType,
  postTitle,
  onClose,
  onSubmit,
}) => {
  const reasons = boardType === 'major' ? MAJOR_REPORT_REASONS : SCHOOL_REPORT_REASONS;
  const [selectedReason, setSelectedReason] = useState<string>(reasons[0]);
  const [detailText, setDetailText] = useState<string>('');
  const [hideForMe, setHideForMe] = useState<boolean>(true);

  useEffect(() => {
    if (visible) {
      setSelectedReason(reasons[0]);
      setDetailText('');
      setHideForMe(true);
    }
  }, [visible, boardType]);

  const handleConfirm = () => {
    onSubmit(selectedReason, detailText.trim(), hideForMe);
  };

  return (
    <PhoneModal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <Ionicons name="flag" size={17} color={COLORS.accent} />
              <Text style={styles.title}>게시글 신고</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="close" size={20} color={COLORS.muted} />
            </TouchableOpacity>
          </View>

          <View style={styles.targetBox}>
            <Text style={styles.targetBoardLabel}>
              {boardType === 'major' ? '전공게시판' : '우리학교 게시판'}
            </Text>
            <Text style={styles.targetTitle} numberOfLines={1}>
              {postTitle}
            </Text>
          </View>

          <ScrollView
            style={{ maxHeight: 270 }}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ gap: 7 }}
          >
            {reasons.map((reason) => {
              const active = selectedReason === reason;
              return (
                <TouchableOpacity
                  key={reason}
                  style={[styles.reasonRow, active && styles.reasonRowActive]}
                  onPress={() => setSelectedReason(reason)}
                  activeOpacity={0.78}
                >
                  <Ionicons
                    name={active ? 'radio-button-on' : 'radio-button-off'}
                    size={17}
                    color={active ? COLORS.accent : COLORS.muted}
                  />
                  <Text style={[styles.reasonText, active && styles.reasonTextActive]}>
                    {reason}
                  </Text>
                </TouchableOpacity>
              );
            })}

            <TextInput
              style={styles.detailInput}
              value={detailText}
              onChangeText={setDetailText}
              placeholder="추가 설명이 있다면 입력해 주세요 (선택)"
              placeholderTextColor={COLORS.muted}
              maxLength={120}
            />
          </ScrollView>

          <TouchableOpacity
            style={styles.hideToggleRow}
            onPress={() => setHideForMe((v) => !v)}
            activeOpacity={0.75}
          >
            <Ionicons
              name={hideForMe ? 'checkbox' : 'square-outline'}
              size={18}
              color={hideForMe ? COLORS.ink : COLORS.muted}
            />
            <Text style={styles.hideToggleText}>신고한 게시글 내 화면에서 바로 숨기기</Text>
          </TouchableOpacity>

          <View style={styles.btnRow}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose} activeOpacity={0.78}>
              <Text style={styles.cancelBtnText}>취소</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.submitBtn}
              onPress={handleConfirm}
              activeOpacity={0.85}
            >
              <Text style={styles.submitBtnText}>신고 접수하기</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </PhoneModal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 18,
    gap: 12,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
  },
  targetBox: {
    backgroundColor: COLORS.sageCard,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    gap: 2,
  },
  targetBoardLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.accent,
  },
  targetTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.ink,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  reasonRowActive: {
    borderColor: COLORS.accent,
    backgroundColor: '#fff7f5',
  },
  reasonText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.ink,
    flex: 1,
  },
  reasonTextActive: {
    fontWeight: '800',
    color: COLORS.accent,
  },
  detailInput: {
    marginTop: 2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 12.5,
    color: COLORS.ink,
    backgroundColor: COLORS.bg,
  },
  hideToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 2,
  },
  hideToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: COLORS.sageCard,
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.muted,
  },
  submitBtn: {
    flex: 1.5,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
  },
  submitBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ffffff',
  },
});
