// 2번 탭(전공게시판): 2열 전공 카드 그리드 -> 선택 전공 게시글 목록 화면 (Figma v2.0 에디토리얼 디자인)
import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MajorPost, CurrentUser, School } from '../../types';
import { MAJOR_CATEGORIES, POST_TAGS } from '../../data/mockData';
import { PhoneModal } from '../PhoneModal';
import { COLORS } from '../../theme/colors';

interface MajorBoardTabProps {
  posts: MajorPost[];
  currentUser: CurrentUser;
  currentSchool: School;
  onSelectPost: (post: MajorPost) => void;
  onDeletePost: (postId: string) => void;
  onOpenWriteModal: () => void;
  onToggleLike: (postId: string) => void;
  onToggleScrap?: (postId: string) => void;
  onStartDirectChat: (post: MajorPost) => void;
}

export const MajorBoardTab: React.FC<MajorBoardTabProps> = ({
  posts,
  currentUser,
  currentSchool,
  onSelectPost,
  onDeletePost,
  onOpenWriteModal,
  onToggleLike,
  onToggleScrap,
  onStartDirectChat,
}) => {
  // 우리학교 탭과 통일: 진입 즉시 전체 전공 글 표시 + 상단 배너 클릭 시 전공 선택 시트 오픈
  const [activeMajorId, setActiveMajorId] = useState<string>('all');
  const [selectedTag, setSelectedTag] = useState<string>('전체');
  const [sortBy, setSortBy] = useState<'latest' | 'likes'>('latest');
  const [isMajorSheetOpen, setIsMajorSheetOpen] = useState<boolean>(false);
  const [isTagPanelOpen, setIsTagPanelOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [majorSearchQuery, setMajorSearchQuery] = useState<string>('');

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const activeMajorObj = MAJOR_CATEGORIES.find((m) => m.id === activeMajorId) || MAJOR_CATEGORIES[0];

  // 전공 + 태그 + 검색어 필터링 및 정렬
  const filteredPosts = posts
    .filter((post) => {
      const matchMajor = activeMajorId === 'all' || post.majorId === activeMajorId;
      if (!matchMajor) return false;
      const matchTag = selectedTag === '전체' || post.tag === selectedTag;
      if (!matchTag) return false;
      if (!trimmedQuery) return true;
      return (
        post.title.toLowerCase().includes(trimmedQuery) ||
        post.content.toLowerCase().includes(trimmedQuery) ||
        post.majorName.toLowerCase().includes(trimmedQuery) ||
        post.tag.toLowerCase().includes(trimmedQuery)
      );
    })
    .sort((a, b) => (sortBy === 'likes' ? b.likes - a.likes : 0));

  const isMyPost = (post: MajorPost) =>
    Boolean(post.isMine) ||
    (post.author.school === currentSchool.name &&
      (post.author.nickname === currentUser.name ||
        (Boolean(currentUser.nickname) && post.author.nickname === currentUser.nickname)));

  const renderPostList = () => {
    if (filteredPosts.length === 0) {
      return (
        <View style={styles.emptyWrap}>
          <Ionicons name="documents-outline" size={38} color={COLORS.muted} />
          <Text style={styles.emptyText}>
            {trimmedQuery
              ? `'${searchQuery}'에 대한 검색 결과가 없습니다.`
              : '이 전공에 아직 게시글이 없습니다.'}
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.postList}>
        {filteredPosts.map((post) => {
          const mine = isMyPost(post);
          const shortSchool = post.author.school.replace('고등학교', '고');
          return (
            <TouchableOpacity
              key={post.id}
              style={styles.postItem}
              onPress={() => onSelectPost(post)}
              activeOpacity={0.75}
            >
              <View style={styles.postTopRow}>
                <Text style={styles.postCategory} numberOfLines={1}>
                  {post.majorName} · {post.tag}
                </Text>
                <View style={styles.postTopRight}>
                  <Text style={styles.postTime}>{post.createdAt}</Text>
                  {mine && (
                    <TouchableOpacity
                      onPress={(e: any) => {
                        e?.stopPropagation?.();
                        onDeletePost(post.id);
                      }}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="trash-outline" size={14} color={COLORS.accent} />
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              <Text style={styles.postTitle} numberOfLines={2}>
                {post.title}
              </Text>
              <Text style={styles.postBody} numberOfLines={2}>
                {post.content}
              </Text>

              {/* 첨부 이미지 썸네일 미리보기 */}
              {post.images && post.images.length > 0 && (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  {post.images.slice(0, 3).map((uri, idx) => (
                    <Image
                      key={`${post.id}-img-${idx}`}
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
                  {!post.author.isAnonymous &&
                  (post.author.avatarUrl || (mine ? currentUser.profileImage : undefined)) ? (
                    <Image
                      source={{
                        uri:
                          post.author.avatarUrl ||
                          (mine ? currentUser.profileImage : undefined) ||
                          '',
                      }}
                      style={styles.authorAvatarImg}
                    />
                  ) : (
                    <View style={styles.authorAvatar}>
                      <Text style={styles.authorAvatarText}>
                        {(post.author.isAnonymous ? '익' : post.author.nickname).slice(0, 1)}
                      </Text>
                    </View>
                  )}
                  <Text style={styles.authorText} numberOfLines={1}>
                    {post.author.isAnonymous ? '익명' : post.author.nickname} ·{' '}
                    {shortSchool} {post.author.grade}
                  </Text>
                </View>
                {/* 본인 글 및 익명 글에는 1:1 채팅 버튼 숨김 */}
                {!mine && !post.author.isAnonymous && post.author.nickname !== '익명' && (
                  <TouchableOpacity
                    style={styles.chatBtn}
                    onPress={(e: any) => {
                      e?.stopPropagation?.();
                      onStartDirectChat(post);
                    }}
                    activeOpacity={0.75}
                    accessibilityLabel="1:1 채팅"
                  >
                    <Ionicons name="chatbubble-ellipses-outline" size={14} color={COLORS.ink} />
                  </TouchableOpacity>
                )}
              </View>

              {/* 목록에서는 개수/상태만 표시하고, 게시글 상세에 들어가야 좋아요·저장 가능 */}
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
                  <Text style={styles.metaText}>{post.commentCount}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons
                    name={post.isScrappedByUser ? 'bookmark' : 'bookmark-outline'}
                    size={13}
                    color={post.isScrappedByUser ? COLORS.accent : COLORS.muted}
                  />
                  <Text
                    style={[
                      styles.metaText,
                      post.isScrappedByUser && styles.metaTextLiked,
                    ]}
                  >
                    {post.scraps}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  // 전공별 검색 및 프로필 관심분야(targetMajor) 매칭용 키워드
  const majorKeywordsMap: Record<string, string[]> = {
    cs_tech: ['컴퓨터', '컴공', '소프트웨어', 'it', 'ai', '인공지능', '코딩', '정보', '데이터', '전자컴퓨터'],
    med_bio: ['의약학', '의학', '약학', '의대', '치의', '한의', '간호', '바이오', '생명', '보건'],
    nat_eng: ['자연', '공학', '기계', '전자', '전기', '화학', '물리', '수학', '건축', '신소재', '반도체'],
    biz_econ: ['경영', '경제', '금융', '회계', '무역', '마케팅', '상경', '비즈니스'],
    social_law: ['사회', '법학', '법대', '정치', '외교', '행정', '심리', '언론', '미디어', '신문방송'],
    hum_lang: ['인문', '어문', '국문', '영문', '역사', '철학', '외국어', '문학', '언어'],
    edu: ['교육', '사범', '교사', '초등교육', '유아교육', '수학교육', '영어교육'],
    art_sports: ['예체능', '디자인', '미술', '음악', '체육', '연극', '영화', '애니메이션', '패션'],
  };

  // 프로필 관심분야(targetMajor)와 가장 잘 맞는 전공 ID 찾기
  const targetMajorNorm = (currentUser.targetMajor || '').replace(/\s+/g, '').toLowerCase();
  const preferredMajorId = React.useMemo(() => {
    if (!targetMajorNorm) return null;
    let bestId: string | null = null;
    let bestScore = 0;
    for (const cat of MAJOR_CATEGORIES) {
      if (cat.id === 'all') continue;
      const keywords = [
        ...cat.name.toLowerCase().split(/[·/\s]+/),
        ...(majorKeywordsMap[cat.id] || []),
      ].filter(Boolean);
      let score = 0;
      for (const kw of keywords) {
        if (targetMajorNorm.includes(kw.toLowerCase())) {
          score += kw.length;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestId = cat.id;
      }
    }
    return bestId;
  }, [targetMajorNorm]);

  // 관심분야 전공을 맨 앞으로 정렬 + 바텀시트 검색어 필터링
  const trimmedMajorSearch = majorSearchQuery.trim().toLowerCase();
  const gridCategories = MAJOR_CATEGORIES.filter((c) => c.id !== 'all')
    .sort((a, b) => {
      if (a.id === preferredMajorId) return -1;
      if (b.id === preferredMajorId) return 1;
      return 0;
    })
    .filter((cat) => {
      if (!trimmedMajorSearch) return true;
      const kwList = majorKeywordsMap[cat.id] || [];
      return (
        cat.name.toLowerCase().includes(trimmedMajorSearch) ||
        kwList.some((kw) => kw.toLowerCase().includes(trimmedMajorSearch))
      );
    });

  // 통합 피드 화면 (우리학교와 동일한 흐름 + 전공 선택 바텀시트)
  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* 1줄: 검색창 */}
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={COLORS.muted} />
          <TextInput
            style={styles.searchInput}
            placeholder="과목, 세특 주제, 키워드 검색"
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

        {/* 2줄: 통합 필터 바 (최신순 / 카테고리 드롭다운 / 전공 선택) */}
        <View style={styles.filterToolbar}>
          <TouchableOpacity
            style={[
              styles.toolbarBtn,
              sortBy === 'likes' && styles.toolbarBtnActive,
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
                styles.toolbarBtnText,
                sortBy === 'likes' && styles.toolbarBtnTextActive,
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

          <TouchableOpacity
            style={[
              styles.toolbarBtn,
              (selectedTag !== '전체' || isTagPanelOpen) && styles.toolbarBtnActive,
            ]}
            onPress={() => setIsTagPanelOpen((prev) => !prev)}
            activeOpacity={0.75}
          >
            <Ionicons
              name="pricetag-outline"
              size={13}
              color={selectedTag !== '전체' || isTagPanelOpen ? COLORS.accent : COLORS.ink}
            />
            <Text
              style={[
                styles.toolbarBtnText,
                (selectedTag !== '전체' || isTagPanelOpen) && styles.toolbarBtnTextActive,
              ]}
              numberOfLines={1}
            >
              {selectedTag === '전체' ? '카테고리' : selectedTag}
            </Text>
            <Ionicons
              name={isTagPanelOpen ? 'chevron-up' : 'chevron-down'}
              size={14}
              color={selectedTag !== '전체' || isTagPanelOpen ? COLORS.accent : COLORS.muted}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.toolbarBtn,
              { flex: 1, justifyContent: 'space-between' },
              activeMajorId !== 'all' && styles.toolbarBtnActive,
            ]}
            onPress={() => {
              setIsTagPanelOpen(false);
              setIsMajorSheetOpen(true);
            }}
            activeOpacity={0.75}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1 }}>
              <Ionicons
                name={(activeMajorId === 'all' ? 'menu' : activeMajorObj?.icon || 'menu') as any}
                size={15}
                color={activeMajorId !== 'all' ? COLORS.accent : COLORS.ink}
              />
              <Text
                style={[
                  styles.toolbarBtnText,
                  activeMajorId !== 'all' && styles.toolbarBtnTextActive,
                ]}
                numberOfLines={1}
              >
                {activeMajorId === 'all' ? '전공 선택' : activeMajorObj?.name || '전공 선택'}
              </Text>
            </View>
            <Ionicons
              name="chevron-down"
              size={14}
              color={activeMajorId !== 'all' ? COLORS.accent : COLORS.muted}
            />
          </TouchableOpacity>
        </View>

        {/* 카테고리 선택 바텀시트 (모든 카테고리를 한눈에 직관적으로 선택) */}
        <PhoneModal
          visible={isTagPanelOpen}
          transparent
          animationType="slide"
          onRequestClose={() => setIsTagPanelOpen(false)}
        >
          <View style={styles.catSheetOverlay}>
            <TouchableOpacity
              style={StyleSheet.absoluteFill}
              activeOpacity={1}
              onPress={() => setIsTagPanelOpen(false)}
            />
            <View style={styles.catSheetBox}>
              <View style={styles.catSheetHandle} />
              <View style={styles.catSheetHeader}>
                <Text style={styles.catSheetTitle}>카테고리</Text>
                <TouchableOpacity onPress={() => setIsTagPanelOpen(false)} hitSlop={8}>
                  <Ionicons name="close" size={22} color={COLORS.muted} />
                </TouchableOpacity>
              </View>

              <View style={{ gap: 8 }}>
                {POST_TAGS.map((tag) => {
                  const isActive = selectedTag === tag;
                  const iconName =
                    tag === '전체'
                      ? 'apps-outline'
                      : tag.includes('세특')
                      ? 'document-text-outline'
                      : tag.includes('도서')
                      ? 'book-outline'
                      : tag.includes('동아리')
                      ? 'trophy-outline'
                      : tag.includes('진로')
                      ? 'compass-outline'
                      : 'chatbubble-ellipses-outline';
                  return (
                    <TouchableOpacity
                      key={tag}
                      style={[
                        styles.catSheetRow,
                        isActive && styles.catSheetRowActive,
                      ]}
                      onPress={() => {
                        setSelectedTag(tag);
                        setIsTagPanelOpen(false);
                      }}
                      activeOpacity={0.75}
                    >
                      <View style={styles.catSheetRowLeft}>
                        <Ionicons
                          name={iconName as any}
                          size={18}
                          color={isActive ? COLORS.accent : COLORS.muted}
                        />
                        <Text
                          style={[
                            styles.catSheetRowText,
                            isActive && styles.catSheetRowTextActive,
                          ]}
                        >
                          {tag}
                        </Text>
                      </View>
                      {isActive && (
                        <Ionicons name="checkmark-circle" size={20} color={COLORS.accent} />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>
        </PhoneModal>

        {renderPostList()}
      </ScrollView>

      {/* 하단 고정 글쓰기 바 */}
      <View style={styles.bottomActionBar}>
        <TouchableOpacity
          style={styles.writeBtn}
          onPress={onOpenWriteModal}
          activeOpacity={0.85}
        >
          <Ionicons name="pencil" size={16} color="#ffffff" />
          <Text style={styles.writeBtnText}>글쓰기</Text>
        </TouchableOpacity>
      </View>

      {/* 전공 선택 바텀시트 모달 */}
      <PhoneModal visible={isMajorSheetOpen} animationType="fade" transparent>
        <TouchableOpacity
          style={{
            flex: 1,
            backgroundColor: 'rgba(34, 39, 34, 0.45)',
            justifyContent: 'flex-end',
          }}
          activeOpacity={1}
          onPress={() => setIsMajorSheetOpen(false)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={{
              backgroundColor: COLORS.bg,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
              paddingBottom: 28,
              height: '76%',
            }}
          >
            <View
              style={{
                width: 36,
                height: 4,
                borderRadius: 2,
                backgroundColor: COLORS.border,
                alignSelf: 'center',
                marginBottom: 14,
              }}
            />
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 12,
              }}
            >
              <Text style={{ fontSize: 17, fontWeight: '800', color: COLORS.ink }}>
                전공 선택
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {activeMajorId !== 'all' && (
                  <TouchableOpacity
                    onPress={() => {
                      setActiveMajorId('all');
                      setMajorSearchQuery('');
                      setIsMajorSheetOpen(false);
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.accent }}>
                      선택 해제
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity onPress={() => setIsMajorSheetOpen(false)}>
                  <Ionicons name="close" size={22} color={COLORS.muted} />
                </TouchableOpacity>
              </View>
            </View>

            {/* 전공 검색 입력창 (기존 전체 전공 글 보기 대체) */}
            <View style={[styles.searchBox, { marginBottom: 14 }]}>
              <Ionicons name="search-outline" size={18} color={COLORS.muted} />
              <TextInput
                style={styles.searchInput}
                placeholder="전공명 또는 관심 분야 검색 (예: 컴퓨터, 의학, 디자인)"
                placeholderTextColor={COLORS.muted}
                value={majorSearchQuery}
                onChangeText={setMajorSearchQuery}
                returnKeyType="search"
              />
              {majorSearchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setMajorSearchQuery('')} activeOpacity={0.7}>
                  <Ionicons name="close-circle" size={18} color={COLORS.muted} />
                </TouchableOpacity>
              )}
            </View>

            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={{ flexGrow: 1 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {gridCategories.length === 0 ? (
                <View
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    paddingBottom: 24,
                  }}
                >
                  <Ionicons name="search-outline" size={28} color={COLORS.muted} />
                  <Text style={{ fontSize: 15, fontWeight: '700', color: COLORS.ink }}>
                    일치하는 전공이 없습니다
                  </Text>
                  <Text style={{ fontSize: 12, fontWeight: '500', color: COLORS.muted }}>
                    다른 키워드로 검색해 보세요.
                  </Text>
                </View>
              ) : (
                <View style={styles.majorGrid}>
                  {gridCategories.map((cat, idx) => {
                    const count = posts.filter((p) => p.majorId === cat.id).length;
                    const isSage = idx % 4 === 0 || idx % 4 === 3;
                    const isSelected = activeMajorId === cat.id;
                    const isPreferred = cat.id === preferredMajorId;
                    return (
                      <TouchableOpacity
                        key={cat.id}
                        style={[
                          styles.majorGridCard,
                          isSage ? styles.majorGridCardSage : styles.majorGridCardWhite,
                          isSelected && { borderColor: COLORS.accent, borderWidth: 1.5 },
                        ]}
                        onPress={() => {
                          setActiveMajorId(isSelected ? 'all' : cat.id);
                          setMajorSearchQuery('');
                          setIsMajorSheetOpen(false);
                        }}
                        activeOpacity={0.8}
                      >
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            width: '100%',
                          }}
                        >
                          <View style={styles.majorGridIconWrap}>
                            <Ionicons name={cat.icon as any} size={22} color={COLORS.ink} />
                          </View>
                          {isPreferred && (
                            <View
                              style={{
                                backgroundColor: COLORS.accentSoft,
                                paddingHorizontal: 7,
                                paddingVertical: 3,
                                borderRadius: 999,
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 10,
                                  fontWeight: '700',
                                  color: COLORS.accent,
                                }}
                              >
                                내 관심
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.majorGridTitle}>{cat.name}</Text>
                        <Text style={styles.majorGridCount}>{count}개</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </ScrollView>
          </TouchableOpacity>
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
    paddingBottom: 24,
    gap: 16,
  },

  // 검색창 (순백 + 테두리)
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 9,
  },
  filterToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  toolbarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 10,
  },
  toolbarBtnActive: {
    borderColor: COLORS.accent,
  },
  toolbarBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink,
    flexShrink: 1,
  },
  toolbarBtnTextActive: {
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
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: COLORS.ink,
    paddingVertical: 2,
  },
  searchResultLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },

  // 2열 전공 카드 그리드
  gridTopRow: {
    gap: 4,
  },
  introTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.4,
  },
  introSub: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 3,
  },
  allMajorsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.sageSurface,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  allMajorsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  allMajorsTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  allMajorsCount: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.accent,
  },
  majorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  majorGridCard: {
    width: '48%',
    minHeight: 118,
    borderRadius: 16,
    padding: 16,
    justifyContent: 'space-between',
  },
  majorGridCardSage: {
    backgroundColor: COLORS.sageSurface,
  },
  majorGridCardWhite: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  majorGridIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  majorGridTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.3,
  },
  majorGridCount: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.muted,
    marginTop: 2,
  },

  // 2단계 선택 전공 헤더
  detailTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.bg,
  },
  backToGridBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailTopTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.3,
  },
  detailCountText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
  },

  // 게시글 리스트 (순백 카드형)
  postList: {
    width: '100%',
    gap: 10,
  },
  postItem: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 16,
    gap: 8,
  },
  postTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  postCategory: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.accent,
    letterSpacing: -0.22,
  },
  postTopRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  postTime: {
    fontSize: 11,
    color: COLORS.muted,
  },
  postTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.34,
    lineHeight: 24,
  },
  postBody: {
    fontSize: 13,
    color: COLORS.muted,
    lineHeight: 19,
    letterSpacing: -0.26,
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
  chatBtn: {
    backgroundColor: COLORS.sageButton,
    borderRadius: 6,
    paddingHorizontal: 10,
    height: 29,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.ink,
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
  metaDot: {
    fontSize: 11,
    color: COLORS.muted,
  },

  // 빈 상태
  emptyWrap: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.muted,
  },

  // 하단 고정 글쓰기 바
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
    letterSpacing: -0.28,
  },
});
