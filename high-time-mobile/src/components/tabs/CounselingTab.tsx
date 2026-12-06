// 4번 탭: 입시 질문 게시판 + 실시간 입시·교육 뉴스 화면
import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Animated,
  ActivityIndicator,
  Linking,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import { CurrentUser, DirectQuestion } from '../../types';
import { PhoneModal } from '../PhoneModal';
import { COLORS } from '../../theme/colors';
import { useSwipeDownDismiss } from '../../hooks/useSwipeDismiss';
import {
  fetchEduNews,
  EduNewsCategory,
  EduNewsItem,
} from '../../services/eduNewsService';

interface QuestionCommentItem {
  id: string;
  author: string;
  grade?: string;
  isAnonymous?: boolean;
  content: string;
  createdAt: string;
}

function parseQuestionComments(answer: string | null, fallbackTime?: string | null): QuestionCommentItem[] {
  if (!answer) return [];
  try {
    const parsed = JSON.parse(answer);
    if (Array.isArray(parsed)) return parsed;
  } catch {}
  return [
    {
      id: 'legacy-answer',
      author: '선배 답변',
      content: answer,
      createdAt: fallbackTime || '방금 전',
    },
  ];
}

interface CounselingTabProps {
  currentUser: CurrentUser;
  directQuestions: DirectQuestion[];
  myQuestionIds?: Set<string>;
  onOpenAskDirect: (defaultCategory?: string, defaultTopic?: string) => void;
  onAddQuestionComment: (questionId: string, content: string, isAnonymous?: boolean) => void;
  onDeleteQuestion?: (questionId: string) => void;
  onDeleteQuestionComment?: (questionId: string, commentId: string) => void;
}

const NEWS_CATEGORIES: { id: EduNewsCategory; label: string; askCategory: string }[] = [
  { id: 'all', label: '전체', askCategory: '수시/학종' },
  { id: 'suneung', label: '수능·정시', askCategory: '정시/수능' },
  { id: 'susi', label: '수시·학종', askCategory: '수시/학종' },
  { id: 'policy', label: '교육정책', askCategory: '대학/학과선택' },
];

export const CounselingTab: React.FC<CounselingTabProps> = ({
  currentUser,
  directQuestions,
  myQuestionIds,
  onOpenAskDirect,
  onAddQuestionComment,
  onDeleteQuestion,
  onDeleteQuestionComment,
}) => {
  const [subTab, setSubTab] = useState<'direct' | 'news'>('direct');
  const [selectedCategory, setSelectedCategory] = useState<string>('전체');
  const [isCategoryOpen, setIsCategoryOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);
  const [modalCommentText, setModalCommentText] = useState('');
  const [isCommentAnon, setIsCommentAnon] = useState(false);

  // 입시·교육 뉴스 상태
  const [newsCategory, setNewsCategory] = useState<EduNewsCategory>('all');
  const [newsList, setNewsList] = useState<EduNewsItem[]>([]);
  const [isNewsLoading, setIsNewsLoading] = useState<boolean>(false);

  const loadNews = useCallback(async (cat: EduNewsCategory) => {
    setIsNewsLoading(true);
    try {
      const items = await fetchEduNews(cat);
      setNewsList(items);
    } finally {
      setIsNewsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (subTab === 'news') {
      loadNews(newsCategory);
    }
  }, [subTab, newsCategory, loadNews]);

  const handleOpenNewsArticle = async (url: string) => {
    if (!url) return;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      return;
    }
    try {
      await WebBrowser.openBrowserAsync(url);
    } catch {
      Linking.openURL(url).catch(() => {});
    }
  };

  const selectedQuestion = directQuestions.find((q) => q.id === selectedQuestionId) || null;
  const {
    overlayFade: detailOverlayFade,
    sheetSlideY: detailSlideY,
    closeWithSlide: closeDetailWithSlide,
    dragHandlers: detailDragHandlers,
  } = useSwipeDownDismiss(Boolean(selectedQuestion), () => {
    setSelectedQuestionId(null);
    setModalCommentText('');
  });

  const ADMISSION_Q_CATEGORIES = ['전체', '수시/학종', '정시/수능', '생기부/세특', '내신/공부법', '대학/학과선택'];
  const trimmedSearch = searchQuery.trim().toLowerCase();
  const filteredQuestions = directQuestions.filter((q) => {
    const matchCat = selectedCategory === '전체' || q.targetAuthor === selectedCategory;
    if (!matchCat) return false;
    if (!trimmedSearch) return true;
    return (
      q.topic.toLowerCase().includes(trimmedSearch) ||
      q.question.toLowerCase().includes(trimmedSearch) ||
      q.targetAuthor.toLowerCase().includes(trimmedSearch)
    );
  });

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* 서브 탭 전환 (입시 질문 게시판 | 입시·교육 뉴스) */}
        <View style={styles.subTabBar}>
          <TouchableOpacity
            style={[styles.subTab, subTab === 'direct' && styles.subTabActive]}
            onPress={() => setSubTab('direct')}
            activeOpacity={0.78}
          >
            <Text style={[styles.subTabText, subTab === 'direct' && styles.subTabTextActive]}>
              입시 질문 게시판
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.subTab, subTab === 'news' && styles.subTabActive]}
            onPress={() => setSubTab('news')}
            activeOpacity={0.78}
          >
            <Text style={[styles.subTabText, subTab === 'news' && styles.subTabTextActive]}>
              입시·교육 뉴스
            </Text>
          </TouchableOpacity>
        </View>

        {/* 상단 에디토리얼 안내 카드 */}
        <View style={styles.banner}>
          <Text style={styles.bannerTitle}>
            {subTab === 'direct' ? '입시 고민, 함께 풀어요.' : '입시·교육 소식, 한눈에.'}
          </Text>
          <Text style={styles.bannerSub}>
            {subTab === 'direct'
              ? '수시·정시·생기부 질문을 전국 친구·선배들과 나눠보세요.'
              : '수능·수시·고교학점제 최신 기사를 매일 실시간으로 모아드려요.'}
          </Text>
        </View>

        {/* 입시 질문 게시판 검색창 + 카테고리 드롭다운 버튼 + 아코디언 패널 */}
        {subTab === 'direct' && (
        <View style={{ gap: 10 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: COLORS.surface,
                borderWidth: 1,
                borderColor: COLORS.border,
                borderRadius: 12,
                paddingHorizontal: 14,
                paddingVertical: 10,
                gap: 9,
              }}
            >
              <Ionicons name="search-outline" size={18} color={COLORS.muted} />
              <TextInput
                style={{ flex: 1, fontSize: 13, color: COLORS.ink, paddingVertical: 2 }}
                placeholder="입시 질문, 수시/정시, 생기부 키워드 검색"
                placeholderTextColor={COLORS.muted}
                value={searchQuery}
                onChangeText={setSearchQuery}
                returnKeyType="search"
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')} activeOpacity={0.7}>
                  <Ionicons name="close-circle" size={18} color={COLORS.muted} />
                </TouchableOpacity>
              )}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <TouchableOpacity
                style={[
                  styles.categoryToggleBtn,
                  (selectedCategory !== '전체' || isCategoryOpen) && styles.categoryToggleBtnActive,
                ]}
                onPress={() => setIsCategoryOpen((prev) => !prev)}
                activeOpacity={0.75}
              >
                <Ionicons
                  name="pricetag-outline"
                  size={13}
                  color={selectedCategory !== '전체' || isCategoryOpen ? COLORS.accent : COLORS.ink}
                />
                <Text
                  style={[
                    styles.categoryToggleText,
                    (selectedCategory !== '전체' || isCategoryOpen) &&
                      styles.categoryToggleTextActive,
                  ]}
                >
                  {selectedCategory === '전체' ? '카테고리' : selectedCategory}
                </Text>
                <Ionicons
                  name={isCategoryOpen ? 'chevron-up' : 'chevron-down'}
                  size={14}
                  color={selectedCategory !== '전체' || isCategoryOpen ? COLORS.accent : COLORS.muted}
                />
              </TouchableOpacity>
              <Text style={{ fontSize: 12, fontWeight: '600', color: COLORS.muted }}>
                질문 {filteredQuestions.length}개
              </Text>
            </View>

            {isCategoryOpen && (
              <View style={styles.categoryAccordionPanel}>
                {ADMISSION_Q_CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      onPress={() => {
                        setSelectedCategory(cat);
                        setIsCategoryOpen(false);
                      }}
                      style={[styles.filterChip, active && styles.filterChipActive]}
                      activeOpacity={0.75}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          active && styles.filterChipTextActive,
                        ]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        )}
        {/* 입시 질문 게시판 목록 */}
        {subTab === 'direct' && (
        <View style={styles.list}>
            {filteredQuestions.length === 0 ? (
              <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                <Text style={{ fontSize: 13, color: '#64748b', fontWeight: '700' }}>
                  아직 등록된 입시 질문 게시글이 없습니다.
                </Text>
              </View>
            ) : (
              filteredQuestions.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={styles.qaCard}
                onPress={() => setSelectedQuestionId(item.id)}
                activeOpacity={0.75}
              >
                {/* 질문 카드 헤더 */}
                <View style={styles.qaTop}>
                  <View style={styles.qaTopLeft}>
                    <View
                      style={[
                        styles.statusBadge,
                        item.status === '답변완료' ? styles.statusDone : styles.statusPending,
                      ]}
                    >
                      <Ionicons
                        name={item.status === '답변완료' ? 'checkmark-circle' : 'time'}
                        size={11}
                        color={item.status === '답변완료' ? '#16a34a' : '#d97706'}
                      />
                      <Text
                        style={[
                          styles.statusText,
                          item.status === '답변완료' ? styles.statusDoneText : styles.statusPendingText,
                        ]}
                      >
                        {item.status}
                      </Text>
                    </View>
                    <Text style={styles.qaTo}>{item.targetAuthor}</Text>
                  </View>
                  <View style={styles.qaTopRight}>
                    {item.isPublic && (
                      <View style={styles.publicBadge}>
                        <Text style={styles.publicBadgeText}>공개답변</Text>
                      </View>
                    )}
                    {myQuestionIds?.has(item.id) && onDeleteQuestion && (
                      <TouchableOpacity
                        onPress={(e: any) => {
                          e?.stopPropagation?.();
                          onDeleteQuestion(item.id);
                        }}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Ionicons name="trash-outline" size={15} color={COLORS.accent} />
                      </TouchableOpacity>
                    )}
                    <Ionicons name="chevron-forward" size={16} color="#94a3b8" />
                  </View>
                </View>

                {/* 질문 주제 */}
                <Text style={styles.qaTopic}>{item.topic}</Text>
                <Text style={styles.qaQuestion} numberOfLines={2}>
                  Q. {item.question}
                </Text>

                <View style={styles.qaFooterRow}>
                  <Text style={styles.qaTime}>{item.createdAt}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Ionicons name="chatbubble-outline" size={13} color={COLORS.muted} />
                    <Text style={styles.qaCommentCount}>
                      {parseQuestionComments(item.answer, item.answeredAt).length}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
              ))
            )}
          </View>
        )}

        {/* 실시간 입시·교육 뉴스 탭 */}
        {subTab === 'news' && (
          <View style={{ gap: 12 }}>
            {/* 뉴스 카테고리 필터 칩 + 새로고침 */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 7 }}
              >
                {NEWS_CATEGORIES.map((cat) => {
                  const active = newsCategory === cat.id;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[
                        styles.filterChip,
                        active && styles.filterChipActive,
                      ]}
                      onPress={() => setNewsCategory(cat.id)}
                      activeOpacity={0.78}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          active && styles.filterChipTextActive,
                        ]}
                      >
                        {cat.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              <TouchableOpacity
                onPress={() => loadNews(newsCategory)}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  backgroundColor: COLORS.surface,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                activeOpacity={0.7}
                accessibilityLabel="뉴스 새로고침"
              >
                <Ionicons name="refresh" size={16} color={COLORS.ink} />
              </TouchableOpacity>
            </View>

            {isNewsLoading ? (
              <View style={{ paddingVertical: 44, alignItems: 'center', gap: 10 }}>
                <ActivityIndicator size="small" color={COLORS.accent} />
                <Text style={{ fontSize: 12.5, color: COLORS.muted, fontWeight: '600' }}>
                  최신 입시·교육 소식을 불러오는 중...
                </Text>
              </View>
            ) : newsList.length === 0 ? (
              <View style={{ paddingVertical: 44, alignItems: 'center', gap: 8 }}>
                <Ionicons name="newspaper-outline" size={34} color={COLORS.muted} />
                <Text style={{ fontSize: 13, color: COLORS.muted, fontWeight: '600' }}>
                  불러온 교육 뉴스가 없습니다. 잠시 후 새로고침해 주세요.
                </Text>
              </View>
            ) : (
              <View style={styles.list}>
                {newsList.map((news) => {
                  const askCat =
                    NEWS_CATEGORIES.find((c) => c.id === newsCategory)?.askCategory || '수시/학종';
                  return (
                    <TouchableOpacity
                      key={news.id}
                      style={styles.qaCard}
                      onPress={() => handleOpenNewsArticle(news.link)}
                      activeOpacity={0.78}
                    >
                      <View style={styles.qaTop}>
                        <View style={styles.qaTopLeft}>
                          <View
                            style={{
                              backgroundColor: COLORS.sageCard,
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                              borderRadius: 6,
                            }}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.ink }}>
                              {news.source}
                            </Text>
                          </View>
                          <Text style={styles.qaTime}>{news.publishedAt}</Text>
                        </View>
                        <Ionicons name="open-outline" size={15} color={COLORS.muted} />
                      </View>

                      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginBottom: 10 }}>
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[styles.qaTopic, { lineHeight: 20, marginBottom: 5 }]}
                            numberOfLines={2}
                          >
                            {news.title}
                          </Text>
                          {Boolean(news.summary) && (
                            <Text
                              style={{ fontSize: 12, color: COLORS.muted, lineHeight: 17 }}
                              numberOfLines={2}
                            >
                              {news.summary}
                            </Text>
                          )}
                        </View>
                        {Boolean(news.thumbnailUrl) && (
                          <Image
                            source={{ uri: news.thumbnailUrl }}
                            style={{
                              width: 82,
                              height: 82,
                              borderRadius: 12,
                              backgroundColor: COLORS.sageCard,
                            }}
                            resizeMode="cover"
                          />
                        )}
                      </View>

                      <View style={styles.qaFooterRow}>
                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: COLORS.accent }}>
                          기사 원문 보기 →
                        </Text>
                        <TouchableOpacity
                          onPress={(e: any) => {
                            e?.stopPropagation?.();
                            onOpenAskDirect(askCat, news.title.slice(0, 56));
                          }}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            backgroundColor: COLORS.sageCard,
                            paddingHorizontal: 9,
                            paddingVertical: 5,
                            borderRadius: 99,
                          }}
                          activeOpacity={0.75}
                        >
                          <Ionicons name="chatbubble-ellipses-outline" size={12} color={COLORS.ink} />
                          <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.ink }}>
                            이 소식으로 질문
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* 하단 고정 글쓰기 바 (입시 질문 게시판에서만 표시) */}
      {subTab === 'direct' && (
        <View style={styles.bottomActionBar}>
          <TouchableOpacity
            style={styles.ctaBtn}
            onPress={() => onOpenAskDirect()}
            activeOpacity={0.85}
          >
            <Ionicons name="pencil" size={16} color="#ffffff" />
            <Text style={styles.ctaBtnText}>입시 질문 올리기</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* 입시질문 상세 & 댓글 모달 (아래로 쓸어내리면 닫힘) */}
      <PhoneModal visible={Boolean(selectedQuestion)} animationType="none" transparent onRequestClose={closeDetailWithSlide}>
        <Animated.View style={[styles.detailOverlay, { opacity: detailOverlayFade }]}>
          <KeyboardAvoidingView
            style={{ flex: 1, justifyContent: 'flex-end' }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <TouchableOpacity
              style={StyleSheet.absoluteFill}
              activeOpacity={1}
              onPress={closeDetailWithSlide}
            />
            <Animated.View
              style={[styles.detailContainer, { transform: [{ translateY: detailSlideY }] }]}
            >
              <View {...detailDragHandlers}>
                <View style={{ alignItems: 'center', paddingTop: 10, paddingBottom: 2 }}>
                  <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: '#d2d6cc' }} />
                </View>
                <View style={styles.detailHeader}>
                  <TouchableOpacity
                    onPress={closeDetailWithSlide}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Ionicons name="arrow-back" size={22} color="#1e293b" />
                  </TouchableOpacity>
                  <Text style={styles.detailHeaderTitle}>
                    입시 질문 · {selectedQuestion?.targetAuthor}
                  </Text>
                  {selectedQuestion && myQuestionIds?.has(selectedQuestion.id) && onDeleteQuestion ? (
                    <TouchableOpacity
                      onPress={() => onDeleteQuestion(selectedQuestion.id)}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <Ionicons name="trash-outline" size={20} color={COLORS.accent} />
                    </TouchableOpacity>
                  ) : (
                    <View style={{ width: 22 }} />
                  )}
                </View>
              </View>

            {selectedQuestion && (() => {
              const comments = parseQuestionComments(
                selectedQuestion.answer,
                selectedQuestion.answeredAt
              );
              const submitModalComment = () => {
                const trimmed = modalCommentText.trim();
                if (!trimmed) return;
                onAddQuestionComment(selectedQuestion.id, trimmed, isCommentAnon);
                setModalCommentText('');
              };

              return (
                <>
                  <ScrollView style={styles.detailScroll} showsVerticalScrollIndicator={false}>
                    <View style={styles.detailMetaRow}>
                      <View
                        style={[
                          styles.statusBadge,
                          selectedQuestion.status === '답변완료'
                            ? styles.statusDone
                            : styles.statusPending,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusText,
                            selectedQuestion.status === '답변완료'
                              ? styles.statusDoneText
                              : styles.statusPendingText,
                          ]}
                        >
                          {selectedQuestion.status}
                        </Text>
                      </View>
                      <Text style={styles.qaTime}>{selectedQuestion.createdAt}</Text>
                    </View>

                    <Text style={styles.detailTitle}>{selectedQuestion.topic}</Text>
                    <Text style={styles.detailContent}>{selectedQuestion.question}</Text>

                    <View style={styles.detailDivider} />

                    <Text style={styles.detailCommentTitle}>댓글 {comments.length}개</Text>

                    {comments.length === 0 ? (
                      <Text style={styles.detailEmptyComment}>
                        아직 등록된 답변이 없습니다. 첫 댓글을 남겨보세요!
                      </Text>
                    ) : (
                      <View style={{ gap: 10, paddingBottom: 16 }}>
                        {comments.map((c) => {
                          const isMyComment =
                            c.author === currentUser.name ||
                            (Boolean(currentUser.nickname) && c.author === currentUser.nickname);
                          return (
                            <View key={c.id} style={styles.detailCommentCard}>
                              <View style={styles.detailCommentTop}>
                                <Text style={styles.detailCommentAuthor}>
                                  {c.isAnonymous ? '익명' : c.author}
                                  {c.grade ? ` · ${c.grade}` : ''}
                                </Text>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                  <Text style={styles.qaTime}>{c.createdAt}</Text>
                                  {isMyComment && onDeleteQuestionComment && (
                                    <TouchableOpacity
                                      onPress={() =>
                                        onDeleteQuestionComment(selectedQuestion.id, c.id)
                                      }
                                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                    >
                                      <Ionicons
                                        name="trash-outline"
                                        size={13}
                                        color={COLORS.accent}
                                      />
                                    </TouchableOpacity>
                                  )}
                                </View>
                              </View>
                              <Text style={styles.detailCommentBody}>{c.content}</Text>
                            </View>
                          );
                        })}
                      </View>
                    )}
                  </ScrollView>

                  <View style={styles.detailInputBar}>
                    <TouchableOpacity
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 4 }}
                      onPress={() => setIsCommentAnon((prev) => !prev)}
                      activeOpacity={0.7}
                    >
                      <Ionicons
                        name={isCommentAnon ? 'checkbox' : 'square-outline'}
                        size={16}
                        color={isCommentAnon ? COLORS.accent : '#94a3b8'}
                      />
                      <Text style={{ fontSize: 12, fontWeight: '600', color: COLORS.muted }}>
                        익명
                      </Text>
                    </TouchableOpacity>
                    <TextInput
                      style={styles.detailInput}
                      value={modalCommentText}
                      onChangeText={setModalCommentText}
                      placeholder="답변이나 댓글을 입력하세요..."
                      placeholderTextColor="#94a3b8"
                      returnKeyType="send"
                      onSubmitEditing={submitModalComment}
                    />
                    <TouchableOpacity
                      style={[
                        styles.detailSendBtn,
                        !modalCommentText.trim() && { backgroundColor: '#cbd5e1' },
                      ]}
                      onPress={submitModalComment}
                    >
                      <Ionicons name="send" size={16} color="#ffffff" />
                    </TouchableOpacity>
                  </View>
                </>
              );
            })()}
            </Animated.View>
          </KeyboardAvoidingView>
        </Animated.View>
      </PhoneModal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 28,
    gap: 18,
  },
  subTabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.sageCard,
    borderRadius: 10,
    padding: 4,
    gap: 4,
  },
  subTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 8,
  },
  subTabActive: {
    backgroundColor: COLORS.surface,
  },
  subTabText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.muted,
  },
  subTabTextActive: {
    color: COLORS.ink,
    fontWeight: '700',
  },
  banner: {
    backgroundColor: COLORS.sageSurface,
    borderRadius: 14,
    padding: 18,
    gap: 5,
  },
  bannerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.34,
  },
  bannerSub: {
    fontSize: 12,
    color: COLORS.muted,
    lineHeight: 18,
    letterSpacing: -0.24,
  },
  chipRow: {
    gap: 7,
    alignItems: 'center',
  },
  categoryToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  categoryToggleBtnActive: {
    borderColor: COLORS.accent,
  },
  categoryToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink,
  },
  categoryToggleTextActive: {
    color: COLORS.accent,
  },
  categoryAccordionPanel: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
  },
  filterChip: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink,
  },
  filterChipTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  list: {
    width: '100%',
  },
  qaCard: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 18,
    paddingBottom: 20,
    gap: 8,
  },
  bottomActionBar: {
    backgroundColor: COLORS.bg,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 12,
  },
  ctaBtn: {
    backgroundColor: COLORS.ink,
    borderRadius: 10,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
  qaTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  qaTopLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  qaTopRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  statusDone: {
    backgroundColor: '#dcfce7',
  },
  statusPending: {
    backgroundColor: '#fef3c7',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '800',
  },
  statusDoneText: {
    color: '#16a34a',
  },
  statusPendingText: {
    color: '#d97706',
  },
  qaTo: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '600',
    flex: 1,
  },
  publicBadge: {
    backgroundColor: '#eff6ff',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  publicBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#2563eb',
  },
  qaTopic: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.34,
    marginBottom: 4,
  },
  qaQuestion: {
    fontSize: 13,
    color: COLORS.muted,
    lineHeight: 19,
    marginBottom: 6,
  },
  answerBox: {
    backgroundColor: '#f0fdf4',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#bbf7d0',
    marginBottom: 8,
  },
  answerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 6,
  },
  answerHeaderText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#16a34a',
  },
  answerText: {
    fontSize: 12,
    color: '#14532d',
    lineHeight: 18,
  },
  qaTime: {
    fontSize: 10,
    color: '#94a3b8',
  },
  consultCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  consultCategoryBadge: {
    backgroundColor: '#ede9fe',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  consultCategoryText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#7c3aed',
  },
  consultMajor: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '600',
    flex: 1,
  },
  consultTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 6,
  },
  consultMeta: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  consultMetaText: {
    fontSize: 11,
    color: '#6366f1',
    fontWeight: '600',
  },
  consultContent: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 17,
    marginBottom: 10,
  },
  expertBox: {
    backgroundColor: '#eef2ff',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#c7d2fe',
    marginBottom: 8,
  },
  expertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 6,
  },
  expertHeaderText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#4f46e5',
  },
  expertAdvice: {
    fontSize: 12,
    color: '#3730a3',
    lineHeight: 18,
  },
  qCommentSection: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  qNoCommentText: {
    fontSize: 11.5,
    color: '#94a3b8',
    marginBottom: 8,
  },
  qCommentInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  qCommentInput: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 7,
    fontSize: 12,
    color: '#0f172a',
  },
  qCommentSendBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#dc2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qaFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  qaCommentCount: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
  },
  detailOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  detailContainer: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    height: '88%',
    overflow: 'hidden',
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  detailHeaderTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  detailScroll: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 14,
  },
  detailMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  detailTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0f172a',
    marginBottom: 8,
  },
  detailContent: {
    fontSize: 14,
    color: '#334155',
    lineHeight: 21,
  },
  detailDivider: {
    height: 1,
    backgroundColor: '#f1f5f9',
    marginVertical: 16,
  },
  detailCommentTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 10,
  },
  detailEmptyComment: {
    fontSize: 12.5,
    color: '#94a3b8',
    textAlign: 'center',
    paddingVertical: 24,
  },
  detailCommentCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  detailCommentTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  detailCommentAuthor: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#1e293b',
  },
  detailCommentBody: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 19,
  },
  detailInputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: '#ffffff',
  },
  detailInput: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0f172a',
  },
  detailSendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#dc2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

