// =============================================================================
// Vercel Serverless Function: 포트원(PortOne) V2 본인인증 결과 서버 검증
// - 엔드포인트: POST /api/verify-identity
// - 보안: PORTONE_API_SECRET은 Vercel 서버 환경변수에만 보관 (브라우저 미노출)
// =============================================================================

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'POST 요청만 지원합니다.' });
  }

  try {
    const apiSecret = (process.env.PORTONE_API_SECRET || '').trim();
    if (!apiSecret) {
      return res.status(500).json({
        error:
          '서버에 PORTONE_API_SECRET 환경변수가 설정되지 않았습니다. Vercel Environment Variables에 추가해 주세요.',
      });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const identityVerificationId = String(body.identityVerificationId || '').trim();
    if (!identityVerificationId) {
      return res.status(400).json({ error: 'identityVerificationId가 필요합니다.' });
    }

    const response = await fetch(
      `https://api.portone.io/identity-verifications/${encodeURIComponent(identityVerificationId)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `PortOne ${apiSecret}`,
          'Content-Type': 'application/json',
        },
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.message || '포트원 본인인증 조회에 실패했습니다.',
      });
    }

    if (data.status !== 'VERIFIED') {
      return res.status(400).json({
        error: `본인인증이 완료되지 않았습니다. (상태: ${data.status || 'UNKNOWN'})`,
      });
    }

    const customer = data.verifiedCustomer || {};
    const rawBirth = String(customer.birthDate || '').replace(/[^0-9]/g, '');
    // YYYYMMDD -> YYMMDD(6자리) 변환
    const birth6 = rawBirth.length === 8 ? rawBirth.slice(2, 8) : rawBirth.slice(0, 6);

    return res.status(200).json({
      verified: true,
      identityVerificationId,
      name: String(customer.name || '').trim(),
      birthDate: birth6,
      fullBirthDate: String(customer.birthDate || ''),
      phoneNumber: String(customer.phoneNumber || '').replace(/[^0-9]/g, ''),
      operator: String(customer.operator || ''),
      ci: customer.ci ? String(customer.ci) : undefined,
    });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : '본인인증 검증 중 서버 오류가 발생했습니다.',
    });
  }
};
