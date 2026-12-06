// 2번 탭: 우리학교 폐쇄형 커뮤니티 화면 (인증된 소속 학교 재학생 전용)
import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  KeyboardAvoidingView,
  Platform,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SchoolPost, School, CurrentUser } from '../../types';
import { PhoneModal } from '../PhoneModal';
import { COLORS } from '../../theme/colors';
import { useSwipeDownDismiss } from '../../hooks/useSwipeDismiss';

interface SchoolBoardTabProps {
  currentSchool: School;
  currentUser: CurrentUser;
  posts: SchoolPost[];
  onDeletePost: (postId: string) => void;
  onOpenWriteModal: (initialCategory?: string) => void;
  onToggleLike: (postId: string) => void;
  onAddComment: (postId: string, content: string, isAnonymous: boolean) => void;
  onDeleteComment: (postId: string, commentId: string) => void;
  onReportPost?: (post: SchoolPost) => void;
}

const SCHOOL_CATEGORIES = ['전체', '자유게시판', '정보/세특', '동아리', '분실물'];

export const SchoolBoardTab: React.FC<SchoolBoardTabProps> = ({
  currentSchool,
  currentUser,
  posts,
  onDeletePost,
  onOpenWriteModal,
  onToggleLike,
  onAddComment,
  onDeleteComment,
  onReportPost,
}) => {
  const [selectedCategory, setSelectedCategory] = useState('전체');
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const [sortBy, setSortBy] = useState<'latest' | 'likes'>('latest');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');
  const [isCommentAnon, setIsCommentAnon] = useState(true);
  const [zoomImageUri, setZoomImageUri] = useState<string | null>(null);

  const selectedPost = posts.find((p) => p.id === selectedPostId) || null;
  const {
    overlayFade: detailOverlayFade,
    sheetSlideY: detailSlideY,
    closeWithSlide: closeDetailWithSlide,
    dragHandlers: detailDragHandlers,
  } = useSwipeDownDismiss(Boolean(selectedPost), () => {
    setSelectedPostId(null);
    setCommentText('');
  });
  const trimmedQuery = searchQuery.trim().toLowerCase();

  const filteredPosts = posts
    .filter((post) => {
      const matchCategory = selectedCategory === '전체' || post.category === selectedCategory;
      if (!matchCategory) return false;
      if (!trimmedQuery) return true;
      return (
        post.title.toLowerCase().includes(trimmedQuery) ||
        post.content.toLowerCase().includes(trimmedQuery) ||
        post.category.toLowerCase().includes(trimmedQuery)
      );
    })
    .sort((a, b) => (sortBy === 'likes' ? (b.likes || 0) - (a.likes || 0) : 0));

  const handleDelete = (postId: string) => {
    onDeletePost(postId);
  };

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* 1) 소속 학교 이름 배너 (맨 위) */}
        <View style={styles.schoolBanner}>
          <View style={[styles.schoolBannerLeft, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
            <Ionicons name="shield-checkmark" size={16} color={COLORS.success} />
            <Text style={styles.schoolName}>{currentSchool.name}</Text>
          </View>
        </View>

        {/* 2) 검색창 */}
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={COLORS.muted} />
          <TextInput
            style={styles.searchInput}
            placeholder="우리학교 게시글, 동아리, 정보 검색"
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

        {/* 3) 카테고리 드롭다운 + 최신/인기 정렬 + 아코디언 패널 */}
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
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

              <TouchableOpacity
                style={[
                  styles.categoryToggleBtn,
                  sortBy === 'likes' && styles.categoryToggleBtnActive,
                ]}
                onPress={() => setSortBy((prev) => (prev === 'latest' ? 'likes' : 'latest'))}
                activeOpacity={0.75}
              >
                <Ionicons
                  name={sortBy === 'likes' ? 'flame' : 'time-outline'}
                  size={14}
                  color={sortBy === 'likes' ? COLORS.accent : COLORS.ink}
                />
                <Text
                  style={[
                    styles.categoryToggleText,
                    sortBy === 'likes' && styles.categoryToggleTextActive,
                  ]}
                >
                  {sortBy === 'likes' ? '인기순' : '최신순'}
                </Text>
                <Ionicons
                  name="swap-vertical-outline"
                  size={13}
                  color={sortBy === 'likes' ? COLORS.accent : COLORS.muted}
                />
              </TouchableOpacity>
            </View>
            <Text style={{ fontSize: 12, fontWeight: '600', color: COLORS.muted }}>
              게시글 {filteredPosts.length}개
            </Text>
          </View>

          {/* 카테고리 선택 바텀시트 (모든 카테고리를 한눈에 직관적으로 선택) */}
          <PhoneModal
            visible={isCategoryOpen}
            transparent
            animationType="slide"
            onRequestClose={() => setIsCategoryOpen(false)}
          >
            <View style={styles.catSheetOverlay}>
              <TouchableOpacity
                style={StyleSheet.absoluteFill}
                activeOpacity={1}
                onPress={() => setIsCategoryOpen(false)}
              />
              <View style={styles.catSheetBox}>
                <View style={styles.catSheetHandle} />
                <View style={styles.catSheetHeader}>
                  <Text style={styles.catSheetTitle}>카테고리</Text>
                  <TouchableOpacity onPress={() => setIsCategoryOpen(false)} hitSlop={8}>
                    <Ionicons name="close" size={22} color={COLORS.muted} />
                  </TouchableOpacity>
                </View>

                <View style={{ gap: 8 }}>
                  {SCHOOL_CATEGORIES.map((cat) => {
                    const isSelected = selectedCategory === cat;
                    const iconName =
                      cat === '전체'
                        ? 'apps-outline'
                        : cat.includes('자유')
                        ? 'chatbubble-ellipses-outline'
                        : cat.includes('세특')
                        ? 'document-text-outline'
                        : cat.includes('동아리')
                        ? 'people-outline'
                        : 'search-outline';
                    return (
                      <TouchableOpacity
                        key={cat}
                        style={[
                          styles.catSheetRow,
                          isSelected && styles.catSheetRowActive,
                        ]}
                        onPress={() => {
                          setSelectedCategory(cat);
                          setIsCategoryOpen(false);
                        }}
                        activeOpacity={0.75}
                      >
                        <View style={styles.catSheetRowLeft}>
                          <Ionicons
                            name={iconName as any}
                            size={18}
                            color={isSelected ? COLORS.accent : COLORS.muted}
                          />
                          <Text
                            style={[
                              styles.catSheetRowText,
                              isSelected && styles.catSheetRowTextActive,
                            ]}
                          >
                            {cat}
                          </Text>
                        </View>
                        {isSelected && (
                          <Ionicons name="checkmark-circle" size={20} color={COLORS.accent} />
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </View>
          </PhoneModal>
        </View>

        {/* 게시글 목록 */}
        {filteredPosts.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Ionicons name="school-outline" size={38} color={COLORS.muted} />
            <Text style={styles.emptyText}>
              {trimmedQuery
                ? `'${searchQuery}'에 대한 검색 결과가 없습니다.`
                : '이 카테고리에 게시글이 없습니다.'}
            </Text>
          </View>
        ) : (
          <View style={styles.postList}>
            {filteredPosts.map((post) => {
              const isMine =
                Boolean(post.isMine) ||
                post.author === currentUser.name ||
                (Boolean(currentUser.nickname) && post.author === currentUser.nickname);
              return (
                <TouchableOpacity
                  key={post.id}
                  style={styles.postCard}
                  onPress={() => setSelectedPostId(post.id)}
                  activeOpacity={0.75}
                >
                  <View style={styles.cardTop}>
                    <Text style={styles.catBadgeText}>{post.category}</Text>
                    <View style={styles.cardTopRight}>
                      <Text style={styles.postTime}>{post.createdAt}</Text>
                      {isMine && (
                        <TouchableOpacity
                          onPress={(e: any) => {
                            e?.stopPropagation?.();
                            handleDelete(post.id);
                          }}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Ionicons name="trash-outline" size={14} color={COLORS.accent} />
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>

                  <Text style={styles.cardTitle} numberOfLines={2}>
                    {post.title}
                  </Text>
                  <Text style={styles.cardSnippet} numberOfLines={2}>
                    {post.content}
                  </Text>

                  {/* 첨부 이미지 썸네일 미리보기 */}
                  {post.images && post.images.length > 0 && (
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                      {post.images.slice(0, 3).map((uri, idx) => (
                        <Image
                          key={`${post.id}-school-img-${idx}`}
                          source={{ uri }}
                          style={{
                            width: post.images!.length === 1 ? '100%' : 84,
                            height: post.images!.length === 1 ? 160 : 84,
                            borderRadius: 12,
                            backgroundColor: COLORS.sageCard,
                          }}
                          resizeMode="cover"
                        />
                      ))}
                    </View>
                  )}

                  <View style={styles.authorChatRow}>
                    <View style={styles.authorLeft}>
                      {!post.isAnonymous && isMine && currentUser.profileImage ? (
                        <Image
                          source={{ uri: currentUser.profileImage }}
                          style={styles.authorAvatarImg}
                        />
                      ) : (
                        <View style={styles.authorAvatar}>
                          <Text style={styles.authorAvatarText}>
                            {(post.isAnonymous ? '익' : post.author || '학').slice(0, 1)}
                          </Text>
                        </View>
                      )}
                      <Text style={styles.authorText} numberOfLines={1}>
                        {post.isAnonymous ? '익명' : post.author} · {post.grade}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.metaRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Ionicons
                        name={post.isLikedByUser ? 'heart' : 'heart-outline'}
                        size={14}
                        color={post.isLikedByUser ? COLORS.accent : COLORS.muted}
                      />
                      <Text
                        style={[
                          styles.metaText,
                          post.isLikedByUser && styles.metaTextLiked,
                        ]}
                      >
                        {post.likes}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Ionicons name="chatbubble-outline" size={13} color={COLORS.muted} />
                      <Text style={styles.metaText}>
                        {post.comments ? post.comments.length : post.commentCount}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* 하단 고정 글쓰기 바 */}
      <View style={styles.bottomActionBar}>
        <TouchableOpacity
          style={styles.writeBtn}
          onPress={() =>
            onOpenWriteModal(selectedCategory !== '전체' ? selectedCategory : '자유게시판')
          }
          activeOpacity={0.85}
        >
          <Ionicons name="pencil" size={16} color="#ffffff" />
          <Text style={styles.writeBtnText}>글쓰기</Text>
        </TouchableOpacity>
      </View>

      {/* 우리학교 게시글 상세 & 좋아요/댓글 모달 (아래로 쓸어내리면 닫힘) */}
      <PhoneModal visible={Boolean(selectedPost)} animationType="none" transparent onRequestClose={closeDetailWithSlide}>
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
              style={[styles.detailModal, { transform: [{ translateY: detailSlideY }] }]}
            >
              <View {...detailDragHandlers}>
                <View style={{ alignItems: 'center', paddingTop: 10, paddingBottom: 2 }}>
                  <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: '#d2d6cc' }} />
                </View>
                <View style={styles.detailHeader}>
                  <Text style={styles.detailHeaderTitle}>우리학교 게시글</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    {selectedPost &&
                      onReportPost &&
                      !(
                        Boolean(selectedPost.isMine) ||
                        selectedPost.author === currentUser.name ||
                        (Boolean(currentUser.nickname) &&
                          selectedPost.author === currentUser.nickname)
                      ) && (
                        <TouchableOpacity
                          onPress={() => {
                            const target = selectedPost;
                            setSelectedPostId(null);
                            setTimeout(
                              () => onReportPost(target),
                              Platform.OS === 'web' ? 0 : 280
                            );
                          }}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 3,
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                            borderRadius: 7,
                            backgroundColor: COLORS.sageCard,
                          }}
                          activeOpacity={0.75}
                        >
                          <Ionicons name="flag-outline" size={14} color={COLORS.muted} />
                          <Text style={{ fontSize: 11.5, fontWeight: '700', color: COLORS.muted }}>
                            신고
                          </Text>
                        </TouchableOpacity>
                      )}
                    <TouchableOpacity onPress={closeDetailWithSlide}>
                      <Ionicons name="close" size={22} color="#64748b" />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>

            {selectedPost && (
              <>
                <ScrollView style={styles.detailBody} showsVerticalScrollIndicator={false}>
                  <View style={styles.detailMetaRow}>
                    <View style={styles.catBadge}>
                      <Text style={styles.catBadgeText}>{selectedPost.category}</Text>
                    </View>
                    <Text style={styles.footerInfo}>
                      {selectedPost.isAnonymous ? '익명' : selectedPost.author} · {selectedPost.grade} ·{' '}
                      {selectedPost.createdAt}
                    </Text>
                  </View>

                  <Text style={styles.detailTitle}>{selectedPost.title}</Text>
                  <Text style={styles.detailContent}>{selectedPost.content}</Text>

                  {/* 첨부 이미지 갤러리 (터치 시 확대 보기) */}
                  {selectedPost.images && selectedPost.images.length > 0 && (
                    <View style={{ gap: 10, marginTop: 14, marginBottom: 4 }}>
                      {selectedPost.images.map((uri, idx) => (
                        <TouchableOpacity
                          key={`${selectedPost.id}-detail-img-${idx}`}
                          activeOpacity={0.9}
                          onPress={() => setZoomImageUri(uri)}
                        >
                          <Image
                            source={{ uri }}
                            style={{
                              width: '100%',
                              height: 220,
                              borderRadius: 14,
                              backgroundColor: COLORS.sageCard,
                            }}
                            resizeMode="cover"
                          />
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}

                  {/* 좋아요 버튼 */}
                  <View style={styles.detailActionRow}>
                    <TouchableOpacity
                      style={[
                        styles.detailLikeBtn,
                        selectedPost.isLikedByUser && styles.detailLikeBtnActive,
                      ]}
                      onPress={() => onToggleLike(selectedPost.id)}
                    >
                      <Ionicons
                        name={selectedPost.isLikedByUser ? 'heart' : 'heart-outline'}
                        size={16}
                        color={selectedPost.isLikedByUser ? '#ffffff' : '#dc2626'}
                      />
                      <Text
                        style={[
                          styles.detailLikeText,
                          selectedPost.isLikedByUser && { color: '#ffffff' },
                        ]}
                      >
                        공감 {selectedPost.likes}
                      </Text>
                    </TouchableOpacity>
                    <Text style={styles.commentCountLabel}>
                      댓글 {(selectedPost.comments || []).length}개
                    </Text>
                  </View>

                  {/* 댓글 목록 */}
                  <View style={styles.commentList}>
                    {(selectedPost.comments || []).length === 0 ? (
                      <Text style={styles.emptyCommentText}>
                        아직 댓글이 없습니다. 첫 댓글을 남겨보세요!
                      </Text>
                    ) : (
                      (selectedPost.comments || []).map((c) => {
                        const isMyComment =
                          c.author === currentUser.name ||
                          (Boolean(currentUser.nickname) && c.author === currentUser.nickname);
                        return (
                          <View key={c.id} style={styles.commentItem}>
                            <View style={styles.commentTop}>
                              <Text style={styles.commentAuthor}>
                                {c.isAnonymous ? '익명' : c.author} · {c.grade}
                              </Text>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <Text style={styles.commentTime}>{c.createdAt}</Text>
                                {isMyComment && (
                                  <TouchableOpacity
                                    onPress={() => onDeleteComment(selectedPost.id, c.id)}
                                  >
                                    <Ionicons name="trash-outline" size={13} color="#dc2626" />
                                  </TouchableOpacity>
                                )}
                              </View>
                            </View>
                            <Text style={styles.commentContent}>{c.content}</Text>
                          </View>
                        );
                      })
                    )}
                  </View>
                </ScrollView>

                {/* 하단 댓글 입력창 */}
                <View style={styles.commentInputBar}>
                  <TouchableOpacity
                    style={styles.anonCheckBtn}
                    onPress={() => setIsCommentAnon(!isCommentAnon)}
                  >
                    <Ionicons
                      name={isCommentAnon ? 'checkbox' : 'square-outline'}
                      size={16}
                      color={isCommentAnon ? '#dc2626' : '#94a3b8'}
                    />
                    <Text style={styles.anonCheckText}>익명</Text>
                  </TouchableOpacity>
                  <TextInput
                    style={styles.commentInput}
                    value={commentText}
                    onChangeText={setCommentText}
                    placeholder="댓글을 입력하세요..."
                    placeholderTextColor="#94a3b8"
                    returnKeyType="send"
                    onSubmitEditing={() => {
                      const trimmed = commentText.trim();
                      if (!trimmed) return;
                      onAddComment(selectedPost.id, trimmed, isCommentAnon);
                      setCommentText('');
                    }}
                  />
                  <TouchableOpacity
                    style={[
                      styles.commentSendBtn,
                      !commentText.trim() && { backgroundColor: '#cbd5e1' },
                    ]}
                    onPress={() => {
                      const trimmed = commentText.trim();
                      if (!trimmed) return;
                      onAddComment(selectedPost.id, trimmed, isCommentAnon);
                      setCommentText('');
                    }}
                  >
                    <Ionicons name="send" size={14} color="#ffffff" />
                  </TouchableOpacity>
                </View>
              </>
            )}
            </Animated.View>
          </KeyboardAvoidingView>
        </Animated.View>
      </PhoneModal>
      {/* 첨부 이미지 전체화면 확대 보기 */}
      <PhoneModal
        visible={Boolean(zoomImageUri)}
        transparent
        animationType="fade"
        onRequestClose={() => setZoomImageUri(null)}
      >
        <TouchableOpacity
          style={{
            flex: 1,
            backgroundColor: 'rgba(0, 0, 0, 0.9)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 16,
          }}
          activeOpacity={1}
          onPress={() => setZoomImageUri(null)}
        >
          {zoomImageUri && (
            <Image
              source={{ uri: zoomImageUri }}
              style={{ width: '100%', height: '78%', borderRadius: 12 }}
              resizeMode="contain"
            />
          )}
          <Text style={{ color: '#e2e8f0', fontSize: 12, marginTop: 14 }}>
            화면을 터치하면 닫힙니다
          </Text>
        </TouchableOpacity>
      </PhoneModal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 28,
    gap: 18,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.searchBg,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 9,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: COLORS.ink,
    paddingVertical: 2,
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
  catSheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 22, 18, 0.36)',
    justifyContent: 'flex-end',
  },
  catSheetBox: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 34,
    gap: 10,
  },
  catSheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: 4,
  },
  catSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  catSheetTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
  },
  catSheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bg,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  catSheetRowActive: {
    backgroundColor: '#fef2f2',
    borderColor: COLORS.accent,
  },
  catSheetRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  catSheetRowText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
  },
  catSheetRowTextActive: {
    fontWeight: '800',
    color: COLORS.accent,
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
  schoolBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.sageSurface,
    borderRadius: 14,
    padding: 16,
    gap: 10,
  },
  schoolBannerLeft: {
    flex: 1,
    gap: 3,
  },
  schoolName: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.32,
  },
  schoolSub: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.success,
  },
  lockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.accentSoft,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
  },
  lockBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.accent,
  },
  postList: {
    width: '100%',
    gap: 10,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.muted,
  },
  postCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 16,
    gap: 8,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  catBadge: {
    backgroundColor: COLORS.accentSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  catBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.accent,
  },
  cardTopRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  postTime: {
    fontSize: 11,
    color: COLORS.muted,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
    lineHeight: 24,
    letterSpacing: -0.34,
  },
  cardSnippet: {
    fontSize: 13,
    color: COLORS.muted,
    lineHeight: 19,
    letterSpacing: -0.26,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  authorChatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 2,
  },
  authorLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  authorAvatarImg: {
    width: 22,
    height: 22,
    borderRadius: 7,
  },
  authorAvatar: {
    width: 22,
    height: 22,
    borderRadius: 7,
    backgroundColor: COLORS.avatarGreenBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorAvatarText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.accent,
  },
  authorText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.muted,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontSize: 11,
    color: COLORS.muted,
  },
  metaTextLiked: {
    color: COLORS.accent,
    fontWeight: '700',
  },
  footerInfo: {
    fontSize: 11,
    color: COLORS.muted,
  },
  interactionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  interactionItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  interactionText: {
    fontSize: 11,
    color: COLORS.muted,
  },
  footerDot: {
    fontSize: 11,
    color: COLORS.muted,
  },
  bottomActionBar: {
    backgroundColor: COLORS.bg,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 12,
  },
  writeBtn: {
    backgroundColor: COLORS.ink,
    borderRadius: 10,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  writeBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
  detailOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  detailModal: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '88%',
    minHeight: '55%',
    overflow: 'hidden',
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  detailHeaderTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0f172a',
  },
  detailBody: {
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
    fontSize: 13.5,
    color: '#334155',
    lineHeight: 20,
    marginBottom: 16,
  },
  detailActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#f1f5f9',
  },
  detailLikeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  detailLikeBtnActive: {
    backgroundColor: '#dc2626',
    borderColor: '#dc2626',
  },
  detailLikeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#dc2626',
  },
  commentCountLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
  },
  commentList: {
    paddingVertical: 12,
    gap: 8,
  },
  emptyCommentText: {
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    paddingVertical: 20,
  },
  commentItem: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  commentTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  commentAuthor: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1e293b',
  },
  commentTime: {
    fontSize: 10,
    color: '#94a3b8',
  },
  commentContent: {
    fontSize: 12.5,
    color: '#334155',
    lineHeight: 18,
  },
  commentInputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: '#ffffff',
  },
  anonCheckBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  anonCheckText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  commentInput: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 12.5,
    color: '#0f172a',
  },
  commentSendBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#dc2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
