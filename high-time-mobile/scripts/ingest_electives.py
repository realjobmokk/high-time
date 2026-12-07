#!/usr/bin/env python3
"""
HighTime - 입학처 권장과목 PDF -> Gemini 멀티모달 JSON 정제 -> Supabase Upsert 스크립트
사용법:
  pip install google-genai requests
  export GEMINI_API_KEY="..."
  export SUPABASE_URL="https://xxxx.supabase.co"
  export SUPABASE_SERVICE_KEY="..."
  python3 scripts/ingest_electives.py --pdf ./snu_2028.pdf --univ 서울대 --year 2028 --source https://admission.snu.ac.kr
  (미리보기만 하려면 --dry-run 추가)
"""

import argparse
import json
import os
import sys
import urllib.request
from pathlib import Path

STANDARD_SUBJECT_LIST = [
    "대수", "미적분Ⅰ", "확률과 통계", "미적분Ⅱ", "기하", "경제 수학", "인공지능 수학",
    "물리학", "역학과 에너지", "전자기와 양자", "화학", "물질과 에너지", "화학 반응의 세계",
    "생명과학", "세포와 물질대사", "생물의 유전", "지구과학", "지구시스템과학", "행성우주과학",
    "정보", "인공지능 기초", "데이터 과학", "화법과 언어", "독서와 작문", "문학",
    "심화 영어", "제2외국어", "사회·문화", "경제", "정치와 법", "윤리와 사상",
    "세계사", "세계시민과 지리", "사회문제 탐구", "교육학", "심리학",
    "미술 창작", "디자인 일반", "미디어 콘텐츠", "스포츠 생활",
]

PROMPT_TEMPLATE = """너는 대한민국 2022 개정 교육과정(2028 대입) 전공 연계 권장과목 데이터 정제 전문가다.
첨부된 {university} 입학처 문서에서 학과별 핵심권장과목과 권장과목을 모두 추출해 JSON 배열로만 반환하라.

규칙:
1. 과목명은 반드시 아래 2022 개정 표준 과목명으로 정규화하라 (예: 미적분2 -> 미적분Ⅱ, 물리학Ⅰ -> 물리학, 물리학Ⅱ -> 역학과 에너지).
   표준 목록: {standard_list}
2. major_track은 반드시 다음 8개 중 하나를 선택하라:
   cs_ai, med_bio, eng_sci, biz_econ, hum_soc, edu, art_design, general
3. 각 항목의 JSON 형식:
   {{
     "university": "{university}",
     "college": "단과대학명",
     "department": "학과/학부명",
     "major_track": "cs_ai",
     "admission_year": {year},
     "curriculum_version": "2022_개정",
     "core_recommended": ["미적분Ⅱ", "기하"],
     "recommended": ["확률과 통계", "물리학"],
     "source_url": "{source_url}"
   }}
"""


def extract_with_gemini(pdf_path: Path, university: str, year: int, source_url: str):
    try:
        from google import genai
        from google.genai import types
    except ImportError:
        print("오류: `pip install google-genai` 설치가 필요합니다.", file=sys.stderr)
        sys.exit(1)

    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        print("오류: GEMINI_API_KEY 환경변수를 설정해 주세요.", file=sys.stderr)
        sys.exit(1)

    client = genai.Client(api_key=api_key)
    prompt = PROMPT_TEMPLATE.format(
        university=university,
        year=year,
        source_url=source_url,
        standard_list=", ".join(STANDARD_SUBJECT_LIST),
    )

    mime = "application/pdf" if pdf_path.suffix.lower() == ".pdf" else "text/plain"
    raw_bytes = pdf_path.read_bytes()

    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=[
            types.Part.from_bytes(data=raw_bytes, mime_type=mime),
            prompt,
        ],
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            temperature=0.1,
        ),
    )
    data = json.loads(response.text)
    if not isinstance(data, list):
        raise ValueError("Gemini 응답이 JSON 배열이 아닙니다.")
    return data


def upsert_to_supabase(rows: list[dict]):
    base_url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    api_key = os.environ.get("SUPABASE_SERVICE_KEY") or os.environ.get("SUPABASE_KEY", "")
    if not base_url or not api_key:
        print("오류: SUPABASE_URL 및 SUPABASE_SERVICE_KEY 환경변수를 설정해 주세요.", file=sys.stderr)
        sys.exit(1)

    endpoint = f"{base_url}/rest/v1/university_electives?on_conflict=university,department,admission_year"
    payload = json.dumps(rows, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        endpoint,
        data=payload,
        method="POST",
        headers={
            "apikey": api_key,
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        print(f"Supabase Upsert 완료 (HTTP {resp.status}, {len(rows)}개 학과 반영)")


def main():
    parser = argparse.ArgumentParser(description="입학처 PDF 권장과목 정제 및 Supabase 적재")
    parser.add_argument("--pdf", required=True, help="입학처 PDF 또는 텍스트 파일 경로")
    parser.add_argument("--univ", required=True, help="표준 대학명 (예: 서울대, 연세대)")
    parser.add_argument("--year", type=int, default=2028, help="적용 학년도 (기본: 2028)")
    parser.add_argument("--source", default="", help="입학처 출처 URL")
    parser.add_argument("--dry-run", action="store_true", help="DB 저장 없이 추출 JSON만 출력")
    args = parser.parse_args()

    pdf_path = Path(args.pdf)
    if not pdf_path.exists():
        print(f"오류: 파일을 찾을 수 없습니다: {pdf_path}", file=sys.stderr)
        sys.exit(1)

    rows = extract_with_gemini(pdf_path, args.univ, args.year, args.source)
    print(f"추출 완료: {len(rows)}개 학과")

    if args.dry_run:
        print(json.dumps(rows, ensure_ascii=False, indent=2))
        return

    upsert_to_supabase(rows)


if __name__ == "__main__":
    main()
