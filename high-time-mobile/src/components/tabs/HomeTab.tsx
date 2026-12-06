// 1번 탭: 종합 [홈] 메인 대시보드 화면 (Figma v2.0 에디토리얼 디자인 적용)
// - 선택한 고등학교의 나이스(NEIS) 실시간 급식표 및 학사일정 연동
// - 현재 시각 기준 실시간 수강 중인 과목 자동 계산 및 시간표 표시
import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CurrentUser,
  School,
  MajorPost,
  MealInfo,
  DDayItem,
  CustomTimetableBlock,
  WeekdayKey,
} from '../../types';
import { INITIAL_DDAY_LIST } from '../../data/mockData';
import { PREVIEW_MEAL, PREVIEW_SCHEDULE } from '../../data/previewData';
import {
  fetchNeisMealInfo,
  fetchNeisSchedule,
} from '../../services/neisService';
import {
  buildUserChatKey,
  fetchMealVotesFromDb,
  toggleMealVoteInDb,
  fetchUserCalendarEventsFromDb,
} from '../../services/supabaseService';
import { TimetableModal, getPeriodSchedule } from '../../modals/TimetableModal';
import {
  ScheduleCalendarModal,
  CustomCalendarEvent,
} from '../../modals/ScheduleCalendarModal';
import { SkeletonBox } from '../SkeletonBox';
import { COLORS } from '../../theme/colors';

interface HomeTabProps {
  isPreviewMode?: boolean;
  currentUser: CurrentUser;
  currentSchool: School;
  hotPosts: MajorPost[];
  customTimetable: CustomTimetableBlock[];
  onAddOrUpdateTimetableBlock: (block: CustomTimetableBlock) => void;
  onDeleteTimetableBlock: (blockId: string) => void;
  onReplaceTimetableBlocks: (blocks: CustomTimetableBlock[]) => void;
  onNavigateTab: (tab: 'board' | 'major' | 'school' | 'home' | 'study' | 'counseling' | 'chat' | 'profile') => void;
  onOpenWriteModal: (targetBoard: 'major' | 'school') => void;
  onSelectPost: (post: MajorPost) => void;
  onOpenAskModal: () => void;
}

const FULL_WEEKDAYS = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];

export const HomeTab: React.FC<HomeTabProps> = ({
  isPreviewMode = false,
  currentUser,
  currentSchool,
  hotPosts,
  customTimetable,
  onAddOrUpdateTimetableBlock,
  onDeleteTimetableBlock,
  onReplaceTimetableBlocks,
  onNavigateTab,
  onOpenWriteModal,
  onSelectPost,
}) => {
  const [mealInfo, setMealInfo] = useState<MealInfo | null>(null);
  const [isMealLoading, setIsMealLoading] = useState(false);
  const [mealVoteCount, setMealVoteCount] = useState(isPreviewMode ? 12 : 0);
  const [hasVotedMeal, setHasVotedMeal] = useState(false);
  const [isTimetableModalOpen, setIsTimetableModalOpen] = useState(false);
  const [isCalendarModalOpen, setIsCalendarModalOpen] = useState(false);

  // 나이스 학사일정 상태
  const [dDayList, setDDayList] = useState<DDayItem[]>(INITIAL_DDAY_LIST);

  // 현재 시각 상태 (30초마다 갱신)
  const [nowTime, setNowTime] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowTime(new Date());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  // 실시간 교육부 나이스(NEIS) 오픈 API 호출 (랜딩페이지 체험 모드에서는 고정 급식/학사일정 사용)
  useEffect(() => {
    if (isPreviewMode) {
      setMealInfo(PREVIEW_MEAL);
      setDDayList(PREVIEW_SCHEDULE);
      setIsMealLoading(false);
      return;
    }

    let isMounted = true;
    const loadNeisAll = async () => {
      setIsMealLoading(true);
      const [mealRes, schedRes] = await Promise.all([
        fetchNeisMealInfo(currentSchool),
        fetchNeisSchedule(currentSchool),
      ]);

      if (isMounted) {
        setMealInfo(mealRes);
        if (schedRes.length > 0) {
          setDDayList(schedRes);
        }
        setIsMealLoading(false);
      }
    };
    loadNeisAll();
    return () => {
      isMounted = false;
    };
  }, [currentSchool, isPreviewMode]);

  // 달력에 사용자가 직접 추가한 개인 일정 로드 (로컬 즉시 복원 + DB 동기화)
  const [userCalendarEvents, setUserCalendarEvents] = useState<CustomCalendarEvent[]>([]);
  useEffect(() => {
    if (isPreviewMode) {
      setUserCalendarEvents([]);
      return;
    }
    let active = true;
    const calendarUserKey = buildUserChatKey(
      currentUser.username,
      currentUser.name,
      currentSchool.name
    );
    const storageKey = `hightime_custom_calendar_events_${encodeURIComponent(
      currentUser.username || `${currentSchool.name}_${currentUser.name}`
    )}`;
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(storageKey);
        setUserCalendarEvents(raw ? JSON.parse(raw) : []);
      }
    } catch {
      setUserCalendarEvents([]);
    }
    if (calendarUserKey) {
      fetchUserCalendarEventsFromDb(calendarUserKey).then((dbEvents) => {
        if (!active || !dbEvents) return;
        setUserCalendarEvents(dbEvents);
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(storageKey, JSON.stringify(dbEvents));
          }
        } catch {}
      });
    }
    return () => {
      active = false;
    };
  }, [currentUser.username, currentUser.name, currentSchool.name, isPreviewMode]);

  const displayMenu = mealInfo?.menu || [];
  const displayCalorie = mealInfo?.calorie || '-';

  // 날짜 및 요일 포맷
  const fullDateLabel = `${nowTime.getMonth() + 1}월 ${nowTime.getDate()}일 ${FULL_WEEKDAYS[nowTime.getDay()]}`;
  const todayWeekdayLabel = FULL_WEEKDAYS[nowTime.getDay()];

  // 오늘 요일('월'~'금') 계산 및 시간표 정렬
  const dayNames: Record<number, WeekdayKey> = {
    1: '월',
    2: '화',
    3: '수',
    4: '목',
    5: '금',
  };
  const todayDayKey: WeekdayKey = dayNames[nowTime.getDay()] || '월';
  const isWeekend = !isPreviewMode && (nowTime.getDay() === 0 || nowTime.getDay() === 6);
  const previewDayKey: WeekdayKey =
    nowTime.getDay() === 0 || nowTime.getDay() === 6 ? '월' : todayDayKey;

  // 홈 화면 [내 시간표]에는 오늘 요일의 수업만 표시 (체험 모드에서는 주말에도 월요일 고정 시간표 표시)
  const todayBlocks = [...customTimetable]
    .filter((b) => !isWeekend && b.day === (isPreviewMode ? previewDayKey : todayDayKey))
    .sort((a, b) => a.startHour - b.startHour);
  const displayedBlocks = todayBlocks;

  const nowMinutes = nowTime.getHours() * 60 + nowTime.getMinutes();

  const activeBlock = todayBlocks.find((b) => {
    const sched = getPeriodSchedule(b.startHour);
    return nowMinutes >= sched.startMin && nowMinutes <= sched.endMin;
  });
  const nextBlock = todayBlocks.find((b) => {
    const sched = getPeriodSchedule(b.startHour);
    return sched.startMin > nowMinutes;
  });

  const classStatusHeadline = isWeekend
    ? '오늘은 수업이 없어요'
    : activeBlock
      ? `지금은 ${activeBlock.subject} 수업 중`
      : nextBlock
        ? `다음 수업은 ${nextBlock.subject}예요`
        : todayBlocks.length > 0
          ? '오늘 수업이 모두 끝났어요'
          : '오늘 등록된 수업이 없어요';

  // 수능 D-Day 자동 계산
  const getSuneungDate = (year: number) => {
    const nov1 = new Date(year, 10, 1);
    const firstThuOffset = (4 - nov1.getDay() + 7) % 7;
    return new Date(year, 10, 1 + firstThuOffset + 14);
  };
  const suneungDDayLabel = (() => {
    const today = new Date(nowTime.getFullYear(), nowTime.getMonth(), nowTime.getDate());
    let target = getSuneungDate(today.getFullYear());
    let diff = Math.round((target.getTime() - today.getTime()) / 86400000);
    if (diff < 0) {
      target = getSuneungDate(today.getFullYear() + 1);
      diff = Math.round((target.getTime() - today.getTime()) / 86400000);
    }
    return diff === 0 ? '수능 D-DAY' : `수능 D-${diff}`;
  })();

  const todayDateKey = `${nowTime.getFullYear()}-${String(nowTime.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(nowTime.getDate()).padStart(2, '0')}`;
  const mealUserKey = buildUserChatKey(
    currentUser.username,
    currentUser.name,
    currentSchool.name
  );
  const localMealVoteKey = `hightime_meal_vote_${encodeURIComponent(
    `${currentSchool.id}_${todayDateKey}_${mealUserKey}`
  )}`;

  // 오늘의 급식 투표 수 및 내 투표 여부 로드 (DB 우선 + 로컬 폴백)
  useEffect(() => {
    if (isPreviewMode || !currentSchool.id) return;
    let active = true;
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(localMealVoteKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (typeof parsed?.count === 'number') setMealVoteCount(parsed.count);
          if (typeof parsed?.hasVoted === 'boolean') setHasVotedMeal(parsed.hasVoted);
        }
      }
    } catch {}

    fetchMealVotesFromDb(currentSchool.id, todayDateKey, mealUserKey).then((res) => {
      if (!active || !res) return;
      setMealVoteCount(res.count);
      setHasVotedMeal(res.hasVoted);
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(localMealVoteKey, JSON.stringify(res));
        }
      } catch {}
    });
    return () => {
      active = false;
    };
  }, [isPreviewMode, currentSchool.id, todayDateKey, mealUserKey, localMealVoteKey]);

  // 급식 투표 핸들러 (로컬 + DB 동시 반영)
  const handleVoteMeal = () => {
    const nextVoted = !hasVotedMeal;
    const nextCount = Math.max(0, mealVoteCount + (nextVoted ? 1 : -1));
    setHasVotedMeal(nextVoted);
    setMealVoteCount(nextCount);
    if (!isPreviewMode) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(
            localMealVoteKey,
            JSON.stringify({ count: nextCount, hasVoted: nextVoted })
          );
        }
      } catch {}
      toggleMealVoteInDb(currentSchool.id, todayDateKey, mealUserKey, nextVoted);
    }
  };

  // 급식 메뉴는 개수 제한 없이 전부 표시 (메뉴 1개당 1칸)
  const mealLines: string[] = displayMenu
    .map((m) => String(m.name || '').trim())
    .filter((name) => name.length > 0);

  const displayName = (currentUser.name || currentUser.nickname || '학생').trim();
  const shortSchoolName = currentSchool.name.replace('고등학교', '고');
  const topHotPost = hotPosts[0] || null;

  // 달력에 추가한 사용자 일정 + NEIS 학사일정을 D-Day가 가까운 순으로 병합
  const visibleSchedules = (() => {
    const todayStart = new Date(
      nowTime.getFullYear(),
      nowTime.getMonth(),
      nowTime.getDate()
    ).getTime();

    const parseDdayNum = (dDayStr: string): number => {
      if (!dDayStr) return 9999;
      if (dDayStr.toUpperCase() === 'D-DAY') return 0;
      const m = dDayStr.match(/D-(\d+)/i);
      return m ? Number(m[1]) : 9999;
    };

    const customItems: (DDayItem & { _sortDays: number; _isCustom: boolean })[] =
      userCalendarEvents
        .map((ev) => {
          const [y, m, d] = (ev.date || '').split('-').map(Number);
          if (!y || !m || !d) return null;
          const evTime = new Date(y, m - 1, d).getTime();
          const diffDays = Math.round((evTime - todayStart) / (1000 * 60 * 60 * 24));
          if (diffDays < 0) return null;
          return {
            title: ev.title,
            dDay: diffDays === 0 ? 'D-Day' : `D-${diffDays}`,
            targetDate: `${m}월 ${d}일`,
            _sortDays: diffDays,
            _isCustom: true,
          };
        })
        .filter((x): x is DDayItem & { _sortDays: number; _isCustom: boolean } => x !== null);

    const neisItems: (DDayItem & { _sortDays: number; _isCustom: boolean })[] = dDayList.map(
      (item) => ({
        ...item,
        _sortDays: parseDdayNum(item.dDay),
        _isCustom: false,
      })
    );

    const merged = [...customItems, ...neisItems].sort((a, b) => {
      if (a._sortDays !== b._sortDays) return a._sortDays - b._sortDays;
      if (a._isCustom !== b._isCustom) return a._isCustom ? -1 : 1;
      return 0;
    });

    return merged.slice(0, 4);
  })();

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* 1. 오늘의 인사 (좌측 학교명 + 우측 오늘 날짜 → 수능 D-Day 위) */}
      <View style={styles.greetingSection}>
        <View style={styles.dateRow}>
          <Text style={styles.schoolNameText} numberOfLines={1}>
            {currentSchool?.name || ''}
          </Text>
          <Text style={styles.dateText}>
            {`${nowTime.getMonth() + 1}월 ${nowTime.getDate()}일`}
          </Text>
        </View>
        <View style={styles.greetingRow}>
          <TouchableOpacity
            style={styles.greetingUserWrap}
            onPress={() => onNavigateTab('profile')}
            activeOpacity={0.75}
          >
            {currentUser.profileImage ? (
              <Image
                source={{ uri: currentUser.profileImage }}
                style={styles.homeAvatarImg}
              />
            ) : (
              <View style={styles.homeAvatarPlaceholder}>
                <Text style={styles.homeAvatarInitial}>
                  {displayName.slice(0, 1)}
                </Text>
              </View>
            )}
            <Text style={styles.greetingTitle} numberOfLines={1}>
              <Text style={styles.greetingNameHighlight}>{displayName}</Text>님, 반가워요.
            </Text>
          </TouchableOpacity>
          <View style={styles.suneungBadge}>
            <Text style={styles.suneungBadgeText}>{suneungDDayLabel}</Text>
          </View>
        </View>
      </View>

      {/* 2. 오늘의 학교생활 (단일 화이트 카드: 상단 수업 상태 + 하단 2열 급식 식단) */}
      <View style={styles.schoolLifeCard}>
        <View style={styles.schoolLifeHeader}>
          <View style={styles.schoolLifeStatusRow}>
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor:
                    !isWeekend && (activeBlock || nextBlock) ? COLORS.accent : '#9ca3af',
                },
              ]}
            />
            <Text style={styles.schoolLifeTitle} numberOfLines={1}>
              {!isWeekend && activeBlock ? (
                <>
                  지금은 <Text style={styles.activeSubjectHighlight}>{activeBlock.subject}</Text> 수업 중
                </>
              ) : !isWeekend && nextBlock ? (
                <>
                  다음 수업은 <Text style={styles.activeSubjectHighlight}>{nextBlock.subject}</Text>예요
                </>
              ) : (
                classStatusHeadline
              )}
            </Text>
          </View>
        </View>

        <View style={styles.cardInnerDivider} />

        <View style={styles.mealSection}>
          <View style={styles.mealHeader}>
            <Text style={styles.mealTitle}>오늘의 급식</Text>
            <View style={styles.mealMetaRow}>
              <Text style={styles.mealMeta}>{shortSchoolName} 중식</Text>
              {displayCalorie !== '-' && (
                <View style={styles.calorieChip}>
                  <Text style={styles.calorieChipText}>{displayCalorie}</Text>
                </View>
              )}
            </View>
          </View>

          {isMealLoading ? (
            <View style={styles.mealSkeletonWrap}>
              {[92, 68, 84, 72, 112, 78].map((w, idx) => (
                <SkeletonBox key={`meal-sk-${idx}`} width={w} height={18} borderRadius={6} />
              ))}
            </View>
          ) : mealLines.length > 0 ? (
            <View style={styles.mealMenuGrid}>
              {mealLines.map((line, idx) => (
                <View key={idx} style={styles.mealMenuItem}>
                  <View style={styles.mealMenuBullet} />
                  <Text style={styles.mealMenuLine}>{line}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.mealEmptyText}>
              오늘은 등록된 급식 식단이 없습니다.
            </Text>
          )}

          <View style={styles.mealFooterRow}>
            <TouchableOpacity
              style={[styles.mealVotePill, hasVotedMeal && styles.mealVotePillActive]}
              onPress={handleVoteMeal}
              activeOpacity={0.75}
            >
              <Text
                style={[styles.mealVoteHeart, hasVotedMeal && styles.mealVoteHeartActive]}
              >
                {hasVotedMeal ? '♥  대존맛' : '♡  대존맛'}
              </Text>
              <Text
                style={[styles.mealVoteCount, hasVotedMeal && styles.mealVoteCountActive]}
              >
                {mealVoteCount}표
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* 3. 내 시간표 */}
      <View style={styles.sectionBlock}>
        <View style={styles.sectionHeader}>
          <View style={styles.timetableTitleRow}>
            <Text style={styles.sectionTitle}>내 시간표</Text>
            <Text style={[styles.sectionTitle, { color: COLORS.muted }]}>-</Text>
            <Text style={[styles.sectionTitle, { color: COLORS.ink }]}>
              {isWeekend
                ? '주말'
                : isPreviewMode
                  ? `${previewDayKey}요일`
                  : todayWeekdayLabel}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.timetableEditPill}
            onPress={() => setIsTimetableModalOpen(true)}
            activeOpacity={0.75}
            accessibilityLabel="시간표 편집"
          >
            <Ionicons name="create-outline" size={16} color={COLORS.ink} />
          </TouchableOpacity>
        </View>

        {displayedBlocks.length > 0 ? (
          <View style={styles.timetableCardWrap}>
            {displayedBlocks.map((block, index) => {
              const isCurrent = activeBlock?.id === block.id;
              const isNextCurrent = displayedBlocks[index + 1]?.id === activeBlock?.id;
              const isLast = index === displayedBlocks.length - 1;
              const sched = getPeriodSchedule(block.startHour);
              return (
                <TouchableOpacity
                  key={block.id}
                  style={[
                    styles.timetableRow,
                    !isLast && !isCurrent && !isNextCurrent && styles.timetableRowBorder,
                    isCurrent && styles.timetableRowActive,
                  ]}
                  onPress={() => setIsTimetableModalOpen(true)}
                  activeOpacity={0.75}
                >
                  <View
                    style={[
                      styles.timetableColorBar,
                      { backgroundColor: isCurrent ? COLORS.accent : block.color || COLORS.accent },
                    ]}
                  />
                  <View style={styles.timetableTimeCol}>
                    <Text
                      style={[
                        styles.timetableTimeText,
                        isCurrent && { color: COLORS.accent },
                      ]}
                    >
                      {sched.label}
                    </Text>
                  </View>
                  <View style={styles.timetableSubjectCol}>
                    <View style={styles.timetableSubjectRow}>
                      <Text
                        style={[
                          styles.timetableSubject,
                          isCurrent && { color: COLORS.accent, fontWeight: '800' },
                        ]}
                        numberOfLines={1}
                      >
                        {block.subject}
                      </Text>
                      {isCurrent && (
                        <View style={styles.liveClassBadge}>
                          <Text style={styles.liveClassBadgeText}>수업 중</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.timetableDuration}>{sched.timeRange}</Text>
                  </View>
                  {!!block.room?.trim() && (
                    <View style={styles.timetableRoomPill}>
                      <Text style={styles.timetableRoomText} numberOfLines={1}>
                        {block.room.trim()}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        ) : (
          <TouchableOpacity
            style={styles.emptyTimetableCard}
            onPress={() => setIsTimetableModalOpen(true)}
            activeOpacity={0.8}
          >
            <View style={styles.emptyTimetableLeft}>
              <Text style={styles.emptyTimetableTitle}>
                {isWeekend
                  ? '주말에는 수업이 없어요'
                  : customTimetable.length === 0
                    ? '등록된 수업이 없어요'
                    : '오늘은 수업이 없어요'}
              </Text>
            </View>
            <View style={styles.emptyTimetableCta}>
              <Ionicons
                name={isWeekend || customTimetable.length > 0 ? 'calendar-outline' : 'add'}
                size={18}
                color="#ffffff"
              />
            </View>
          </TouchableOpacity>
        )}
      </View>

      {/* 4. 다가오는 일정 */}
      <View style={styles.sectionBlock}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>다가오는 일정</Text>
          <TouchableOpacity
            onPress={() => setIsCalendarModalOpen(true)}
            activeOpacity={0.7}
            accessibilityLabel="달력 보기"
          >
            <Ionicons name="calendar-outline" size={19} color={COLORS.muted} />
          </TouchableOpacity>
        </View>

        <View style={styles.scheduleGrid}>
          {visibleSchedules.map((item, idx) => {
            const isPrimary = idx === 0;
            return (
              <TouchableOpacity
                key={`${item.title}-${item.targetDate}-${idx}`}
                style={[styles.scheduleCard, isPrimary && styles.scheduleCardPrimary]}
                onPress={() => setIsCalendarModalOpen(true)}
                activeOpacity={0.75}
              >
                <View style={styles.scheduleTopRow}>
                  <Text style={[styles.scheduleDday, isPrimary && styles.scheduleDdayPrimary]}>
                    {item.dDay}
                  </Text>
                  <Text style={styles.scheduleDateText}>{item.targetDate}</Text>
                </View>
                <Text style={styles.scheduleTitle} numberOfLines={1}>
                  {item.title}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* 5. 지금, 친구들의 이야기 + 빠른 글쓰기 */}
      <View style={styles.sectionBlock}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>지금, 친구들의 이야기</Text>
          <TouchableOpacity
            style={styles.timetableEditPill}
            onPress={() => onNavigateTab('board')}
            activeOpacity={0.7}
          >
            <Text style={styles.timetableEditPillText}>전체보기 ›</Text>
          </TouchableOpacity>
        </View>

        {topHotPost ? (
          <TouchableOpacity
            style={styles.hotPostCard}
            onPress={() => onSelectPost(topHotPost)}
            activeOpacity={0.75}
          >
            <View style={styles.hotPostBadgeRow}>
              <View style={styles.hotBadge}>
                <Text style={styles.hotBadgeText}>실시간 인기</Text>
              </View>
              <Text style={styles.hotPostCategory}>{topHotPost.majorName}</Text>
            </View>
            <Text style={styles.hotPostTitle} numberOfLines={2}>
              {topHotPost.title}
            </Text>
            <Text style={styles.hotPostMeta}>
              좋아요 {topHotPost.likes}  ·  댓글 {topHotPost.commentCount}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.hotPostCard}>
            <Text style={styles.hotPostEmpty}>
              아직 등록된 인기 글이 없습니다. 첫 이야기를 남겨보세요!
            </Text>
          </View>
        )}

        <TouchableOpacity
          style={styles.quickWriteBtn}
          onPress={() => onOpenWriteModal('major')}
          activeOpacity={0.85}
        >
          <Text style={styles.quickWriteBtnText}>빠른 글쓰기</Text>
        </TouchableOpacity>
      </View>

      {/* 시간표 편집 모달 */}
      <TimetableModal
        visible={isTimetableModalOpen}
        blocks={customTimetable}
        onClose={() => setIsTimetableModalOpen(false)}
        onAddOrUpdateBlock={onAddOrUpdateTimetableBlock}
        onDeleteBlock={onDeleteTimetableBlock}
        onReplaceBlocks={onReplaceTimetableBlocks}
      />

      {/* 학사일정 달력 모달 */}
      <ScheduleCalendarModal
        visible={isCalendarModalOpen}
        currentUser={currentUser}
        currentSchool={currentSchool}
        onClose={() => setIsCalendarModalOpen(false)}
        onEventsChange={setUserCalendarEvents}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  content: {
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 24,
  },

  // 1. 인사 영역
  greetingSection: {
    gap: 8,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 2,
  },
  dateText: {
    fontSize: 14,
    fontWeight: '400',
    color: COLORS.muted,
    letterSpacing: -0.2,
  },
  schoolNameText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.muted,
    letterSpacing: -0.2,
  },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  greetingUserWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  homeAvatarImg: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  homeAvatarPlaceholder: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: COLORS.avatarGreenBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeAvatarInitial: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.success,
  },
  greetingTitle: {
    flex: 1,
    fontSize: 25,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.5,
  },
  greetingNameHighlight: {
    color: COLORS.ink,
    fontWeight: '900',
  },
  suneungBadge: {
    backgroundColor: COLORS.accentSoft,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  suneungBadgeText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.accent,
    letterSpacing: -0.3,
  },
  greetingSub: {
    fontSize: 13,
    fontWeight: '400',
    color: COLORS.muted,
    letterSpacing: -0.26,
  },

  // 2. 오늘의 학교생활 (단일 순백 카드)
  schoolLifeCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 18,
    gap: 14,
  },
  cardInnerDivider: {
    height: 1,
    backgroundColor: COLORS.border,
  },
  mealSection: {
    gap: 10,
  },
  schoolLifeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  schoolLifeStatusRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  schoolLifeTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.32,
  },
  activeSubjectHighlight: {
    color: COLORS.accent,
    fontWeight: '900',
  },
  mealHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  mealTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.28,
  },
  mealMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mealMeta: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.muted,
    letterSpacing: -0.22,
  },
  calorieChip: {
    backgroundColor: COLORS.sageCard,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  calorieChipText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.muted,
  },
  mealLoading: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  mealSkeletonWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 14,
    rowGap: 10,
    minHeight: 74,
    alignContent: 'flex-start',
    paddingVertical: 2,
  },
  mealMenuGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 16,
    rowGap: 8,
  },
  mealMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    flexShrink: 1,
  },
  mealMenuBullet: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
  },
  mealMenuLine: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.ink,
    lineHeight: 20,
    letterSpacing: -0.25,
  },
  mealEmptyText: {
    fontSize: 13,
    color: COLORS.muted,
    paddingVertical: 4,
  },
  mealFooterRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingTop: 4,
  },
  mealVotePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.accentSoft,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
  },
  mealVotePillActive: {
    backgroundColor: COLORS.accent,
  },
  mealVoteHeart: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.accent,
  },
  mealVoteHeartActive: {
    color: '#ffffff',
  },
  mealVoteCount: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink,
  },
  mealVoteCountActive: {
    color: '#ffffff',
  },

  // 공통 섹션 블록
  sectionBlock: {
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.34,
  },
  sectionAction: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.muted,
    letterSpacing: -0.24,
  },

  // 3. 내 시간표
  timetableTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  timetableDayBadge: {
    backgroundColor: COLORS.sageCard,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  timetableDayBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.muted,
  },
  timetableEditPill: {
    backgroundColor: COLORS.sageButton,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  timetableEditPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.ink,
  },
  timetableCardWrap: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    overflow: 'hidden',
  },
  timetableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  timetableRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  timetableRowActive: {
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.accent,
    borderRadius: 11,
    marginHorizontal: 6,
    marginVertical: 5,
    paddingHorizontal: 10,
  },
  timetableColorBar: {
    width: 4,
    height: 32,
    borderRadius: 2,
  },
  timetableTimeCol: {
    width: 48,
    gap: 1,
  },
  timetableTimeText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.ink,
  },
  timetableDaySub: {
    fontSize: 10,
    fontWeight: '500',
    color: COLORS.muted,
  },
  timetableSubjectCol: {
    flex: 1,
    gap: 2,
  },
  timetableSubjectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timetableSubject: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.3,
  },
  liveClassBadge: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  liveClassBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#ffffff',
  },
  timetableDuration: {
    fontSize: 11,
    color: COLORS.muted,
  },
  timetableRoomPill: {
    backgroundColor: COLORS.sageCard,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
  },
  timetableRoomText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.ink,
  },
  emptyTimetableCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 16,
    gap: 12,
  },
  emptyTimetableLeft: {
    flex: 1,
    gap: 3,
  },
  emptyTimetableTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  emptyTimetableText: {
    fontSize: 12,
    color: COLORS.muted,
  },
  emptyTimetableCta: {
    backgroundColor: COLORS.ink,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  emptyTimetableCtaText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
  },

  divider: {
    height: 1,
    backgroundColor: COLORS.border,
  },

  // 4. 다가오는 일정
  scheduleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  scheduleCard: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 15,
    gap: 6,
  },
  scheduleCardPrimary: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
  },
  scheduleTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  scheduleDday: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.32,
  },
  scheduleDdayPrimary: {
    color: COLORS.accent,
  },
  scheduleDateText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.muted,
  },
  scheduleTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.28,
  },

  // 5. 지금, 친구들의 이야기
  hotPostCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 16,
    gap: 8,
  },
  hotPostBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hotBadge: {
    backgroundColor: COLORS.accentSoft,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  hotBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.accent,
  },
  hotPostCategory: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.muted,
  },
  hotPostTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
    lineHeight: 21,
    letterSpacing: -0.3,
  },
  hotPostMeta: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.muted,
    letterSpacing: -0.22,
  },
  hotPostEmpty: {
    fontSize: 13,
    color: COLORS.muted,
  },
  quickWriteBtn: {
    backgroundColor: COLORS.ink,
    borderRadius: 9,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  quickWriteBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ffffff',
    letterSpacing: -0.26,
  },
});
