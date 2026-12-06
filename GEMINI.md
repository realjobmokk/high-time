# HighTime 프로젝트 작업 규칙

## UI / UX 디자인 자동 규칙
- 화면 설계, 레이아웃 개편, 컴포넌트 스타일링, 모달/바텀시트 제작 등 **모든 UI/UX 디자인 작업** 시 사용자가 별도로 요청하지 않아도 반드시 `apple-design` 스킬(`/Users/seojeong-yun/.gemini/config/skills/apple-design-skill/SKILL.md`)을 먼저 읽고 Apple Human Interface Guidelines(HIG) 원칙을 적용할 것.
- 디자인 기본 원칙:
  1. **직관성 우선**: 처음 사용하는 사람도 설명 없이 한눈에 이해하고 바로 조작할 수 있게 설계한다.
  2. **최소 텍스트 · 충분한 여백**: 불필요한 설명 문장, 면책 문구, 빽빽한 박스/테두리를 배제하고 여백과 타이포그래피 위계로 정리한다.
  3. **브랜드 컬러 일관성**: 검은색 위주로 단조롭게 채우지 말고 HighTime 시그니처 레드(`COLORS.accent`, `#d32f2f`)와 순백 카드(`COLORS.surface`), 라이트 그레이 배경(`COLORS.bg`)을 조화롭게 활용한다.
  4. **안정적인 인터랙션**: 부가 선택/편집 UI는 바텀시트(Bottom Sheet)로 분리하고, 탭 전환이나 항목 개수 변화로 창 크기가 흔들리지 않도록 고정 높이를 유지한다.
