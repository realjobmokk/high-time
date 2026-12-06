// HighTime (고교타임) 디자인 토큰 (Design Tokens — Apple HIG System Grouped + HighTime Red)
export const COLORS = {
  // 배경 (Backgrounds) - Apple iOS System Grouped 라이트 그레이와 순백 카드의 선명한 대비
  bg: '#f2f2f7', // iOS System Grouped Background
  surface: '#ffffff', // 순백 카드 및 바텀시트 표면
  sageSurface: '#eaeaf0', // 보조 강조 카드 배경
  sageCard: '#f2f2f7', // 비활성 칩 / 보조 입력 필드 배경
  sageButton: '#ebebef', // 보조 버튼 배경
  searchBg: '#e5e5ea', // iOS 스타일 검색 필드 배경

  // 텍스트 (Typography - WCAG AA 4.5:1 이상 대비)
  ink: '#1c1c1e', // iOS Label Primary
  muted: '#6e6e73', // iOS Secondary Label (대비 5.0:1 이상)
  navMuted: '#8e8e93', // 비활성 하단 탭 아이콘/라벨

  // 포인트 컬러 (HighTime Signature Red)
  accent: '#d32f2f', // 주요 강조 컬러 (선명한 HighTime 레드)
  accentSoft: '#fef2f2', // 은은한 레드 틴트 배지/선택 배경
  accentNavPill: '#fef2f2', // 활성 보조 배경

  // 경계선 (Borders - Apple Hairline Separator)
  border: '#e5e5ea', // 얇은 iOS 구분선
  navBorder: '#e5e5ea', // 하단 탭 바 상단 구분선

  // 상태 및 아바타 (Status & Avatars)
  success: '#2e7d32', // 인증/완료 그린
  avatarGreenBg: '#f2f2f7', // 기본 아바타 배경
  avatarWarmBg: '#f4f4f5',
  avatarWarmInk: '#52525b',
} as const;
