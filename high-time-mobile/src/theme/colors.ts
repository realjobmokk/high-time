// HighTime (고교타임) 디자인 토큰 (Design Tokens)
// 앱 아이콘(화이트 + 선명한 레드)과 가장 자연스럽게 어우러지는 모노톤 뉴트럴 화이트/그레이 + 레드 포인트
export const COLORS = {
  // 배경 (Backgrounds) - 핑크·베이지·파랑 기운 없는 깨끗한 뉴트럴 화이트/그레이
  bg: '#fafafa', // 깨끗한 라이트 화이트 배경
  surface: '#ffffff', // 카드 및 내비게이션 표면
  sageSurface: '#f3f3f4', // 홈 오늘의 학교생활 / 채팅 안내 카드 배경
  sageCard: '#f5f5f6', // 학사일정 / 진로 카드 / 비활성 칩 배경
  sageButton: '#f0f0f2', // 1:1 채팅 / 필터 보조 버튼 배경
  searchBg: '#ededef', // 검색 입력창 배경

  // 텍스트 (Typography)
  ink: '#1c1c1e', // 기본 진한 차콜 텍스트
  muted: '#71717a', // 보조 설명 및 메타 텍스트
  navMuted: '#8e8e93', // 비활성 하단 탭 텍스트/아이콘

  // 포인트 컬러 (Accent - 앱 아이콘과 어울리는 선명한 레드, 핑크 배경 없음)
  accent: '#d32f2f', // 주요 강조 컬러 (선명하고 눈이 편한 레드)
  accentSoft: '#f2f2f4', // 수능 디데이 등 뱃지 배경 (핑크 대신 깔끔한 뉴트럴 그레이)
  accentNavPill: '#f2f2f4', // 활성 하단 탭 아이콘 배경 (핑크 대신 깔끔한 뉴트럴 그레이)

  // 경계선 (Borders)
  border: '#e5e5e7', // 카드 및 리스트 구분선
  navBorder: '#ebebed', // 하단 내비게이션 상단 구분선

  // 상태 및 아바타 (Status & Avatars)
  success: '#2e7d32', // 인증 완료 체크 표시
  avatarGreenBg: '#ededef', // 기본 아바타 배경 1 (뉴트럴 그레이)
  avatarWarmBg: '#f4f4f5', // 기본 아바타 배경 2 (라이트 그레이)
  avatarWarmInk: '#52525b', // 기본 아바타 텍스트 2
} as const;
