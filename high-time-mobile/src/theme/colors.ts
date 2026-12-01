// HighTime (고교타임) Figma v2.0 에디토리얼 디자인 토큰 (Design Tokens)
// 앱 아이콘(흰색 + 비비드 크림슨 레드)과 어울리도록 화이트·뉴트럴 + 크림슨 포인트로 구성
export const COLORS = {
  // 배경 (Backgrounds) - 아이콘의 흰색과 맞는 깨끗한 뉴트럴 화이트
  bg: '#faf9f9', // 거의 순백에 가까운 뉴트럴 화이트 배경
  surface: '#ffffff', // 카드 및 내비게이션 표면
  sageSurface: '#f4f2f2', // 홈 오늘의 학교생활 / 채팅 안내 카드 배경
  sageCard: '#f5f3f3', // 학사일정 / 진로 카드 / 비활성 칩 배경
  sageButton: '#f3f1f1', // 1:1 채팅 / 필터 보조 버튼 배경
  searchBg: '#f0eeee', // 검색 입력창 배경

  // 텍스트 (Typography)
  ink: '#211e1f', // 기본 진한 차콜 텍스트
  muted: '#78726f', // 보조 설명 및 메타 텍스트
  navMuted: '#7f7977', // 비활성 하단 탭 텍스트/아이콘

  // 포인트 컬러 (Accent - 앱 아이콘의 비비드 크림슨 레드)
  accent: '#d8223a', // 주요 강조 컬러
  accentSoft: '#fdebee', // 수능 디데이 뱃지 배경
  accentNavPill: '#fdecef', // 활성 하단 탭 아이콘 배경

  // 경계선 (Borders)
  border: '#ebe8e8', // 카드 및 리스트 구분선
  navBorder: '#efecec', // 하단 내비게이션 상단 구분선

  // 상태 및 아바타 (Status & Avatars)
  success: '#c0243a', // 인증 완료 텍스트 및 아바타 텍스트
  avatarGreenBg: '#fdebee', // 기본 아바타 배경 1
  avatarWarmBg: '#f5f1f0', // 기본 아바타 배경 2
  avatarWarmInk: '#6f5a58', // 기본 아바타 텍스트 2
} as const;
