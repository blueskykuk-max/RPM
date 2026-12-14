import { NextRequest } from 'next/server';
import { errorResponse, okResponse } from '@/lib/server-auth';

const PRESETS: Array<{ keywords: string[]; address: string; latitude: number; longitude: number; sido: string; sigungu: string }> = [
  { keywords: ['강남역', '강남', '역삼', '테헤란'], address: '서울 강남구 역삼동 (강남역)', latitude: 37.4979, longitude: 127.0276, sido: '서울특별시', sigungu: '강남구' },
  { keywords: ['선릉', '삼성', '코엑스'], address: '서울 강남구 삼성동', latitude: 37.5088, longitude: 127.0631, sido: '서울특별시', sigungu: '강남구' },
  { keywords: ['서초', '교대', '양재'], address: '서울 서초구 서초동', latitude: 37.4934, longitude: 127.0141, sido: '서울특별시', sigungu: '서초구' },
  { keywords: ['홍대', '마포', '합정', '신촌'], address: '서울 마포구 홍대입구역', latitude: 37.5572, longitude: 126.9245, sido: '서울특별시', sigungu: '마포구' },
  { keywords: ['잠실', '송파'], address: '서울 송파구 잠실역', latitude: 37.5133, longitude: 127.1001, sido: '서울특별시', sigungu: '송파구' },
  { keywords: ['성수', '건대', '왕십리'], address: '서울 성동구 성수역', latitude: 37.5446, longitude: 127.0560, sido: '서울특별시', sigungu: '성동구' },
  { keywords: ['여의도', '영등포', '신도림', '구로', '가산'], address: '서울 영등포구 여의도동', latitude: 37.5216, longitude: 126.9242, sido: '서울특별시', sigungu: '영등포구' },
  { keywords: ['서울역', '시청', '명동', '종로', '을지로', '동대문'], address: '서울 중구 서울역', latitude: 37.5547, longitude: 126.9707, sido: '서울특별시', sigungu: '중구' },
  { keywords: ['판교', '분당', '성남'], address: '경기 성남시 분당구 판교역', latitude: 37.3948, longitude: 127.1112, sido: '경기도', sigungu: '성남시 분당구' },
  { keywords: ['수원', '광교', '영통'], address: '경기 수원시 팔달구 수원역', latitude: 37.2659, longitude: 127.0001, sido: '경기도', sigungu: '수원시 팔달구' },
  { keywords: ['인천', '부평', '송도'], address: '인천 연수구 송도동', latitude: 37.3861, longitude: 126.6462, sido: '인천광역시', sigungu: '연수구' },
  { keywords: ['부산', '서면', '해운대'], address: '부산 부산진구 서면역', latitude: 35.1578, longitude: 129.0598, sido: '부산광역시', sigungu: '부산진구' },
  { keywords: ['대구', '동성로'], address: '대구 중구 반월당역', latitude: 35.8647, longitude: 128.5934, sido: '대구광역시', sigungu: '중구' },
  { keywords: ['대전', '둔산'], address: '대전 서구 둔산동', latitude: 36.3510, longitude: 127.3850, sido: '대전광역시', sigungu: '서구' },
  { keywords: ['광주', '상무'], address: '광주 서구 상무역', latitude: 35.1531, longitude: 126.8490, sido: '광주광역시', sigungu: '서구' },
  { keywords: ['제주'], address: '제주 제주시 연동', latitude: 33.4890, longitude: 126.4983, sido: '제주특별자치도', sigungu: '제주시' },
];

export async function GET(req: NextRequest) {
  const query = (req.nextUrl.searchParams.get('query') ?? '').trim();
  if (!query) {
    return errorResponse('LOCATION_QUERY_EMPTY', '검색할 주소나 지하철역을 입력해 주세요.', 400);
  }

  // 1) Kakao Local Address Search (정확한 도로명·지번·행정동 주소)
  const kakaoKey = (process.env.KAKAO_CLIENT_ID || process.env.KAKAO_REST_API_KEY || '').trim();
  if (kakaoKey) {
    try {
      const addrRes = await fetch(
        `https://dapi.kakao.com/v2/local/search/address.json?size=1&query=${encodeURIComponent(query)}`,
        { headers: { Authorization: `KakaoAK ${kakaoKey}`, Accept: 'application/json' }, signal: AbortSignal.timeout(4000) },
      );
      if (addrRes.ok) {
        const data = (await addrRes.json()) as {
          documents?: Array<{
            address_name?: string;
            road_address?: { address_name?: string; region_1depth_name?: string; region_2depth_name?: string } | null;
            address?: { address_name?: string; region_1depth_name?: string; region_2depth_name?: string } | null;
            x?: string;
            y?: string;
          }>;
        };
        const first = data.documents?.[0];
        if (first?.x && first?.y) {
          const cleanAddr =
            first.road_address?.address_name || first.address?.address_name || first.address_name || query;
          return okResponse({
            address: cleanAddr,
            latitude: Number(first.y),
            longitude: Number(first.x),
            sido: first.road_address?.region_1depth_name || first.address?.region_1depth_name || '',
            sigungu: first.road_address?.region_2depth_name || first.address?.region_2depth_name || '',
            provider: 'kakao_address',
          });
        }
      }
    } catch {
      // fallback to keyword
    }
  }

  // 2) Kakao Local Keyword Search (지하철역·랜드마크)
  if (kakaoKey) {
    try {
      const res = await fetch(
        `https://dapi.kakao.com/v2/local/search/keyword.json?size=1&query=${encodeURIComponent(query)}`,
        { headers: { Authorization: `KakaoAK ${kakaoKey}`, Accept: 'application/json' }, signal: AbortSignal.timeout(4000) },
      );
      if (res.ok) {
        const data = (await res.json()) as {
          documents?: Array<{ place_name?: string; road_address_name?: string; address_name?: string; x?: string; y?: string }>;
        };
        const first = data.documents?.[0];
        if (first?.x && first?.y) {
          const fullAddr = first.road_address_name || first.address_name || first.place_name || query;
          const parts = fullAddr.split(' ');
          return okResponse({
            address: first.place_name ? `${first.place_name} (${fullAddr})` : fullAddr,
            latitude: Number(first.y),
            longitude: Number(first.x),
            sido: parts[0] ?? '',
            sigungu: parts[1] ?? '',
            provider: 'kakao_local',
          });
        }
      }
    } catch {
      // fallback
    }
  }

  // 2) Built-in Korea Presets
  const norm = query.replace(/\s+/g, '');
  const matched = PRESETS.find((p) => p.keywords.some((kw) => norm.includes(kw)));
  if (matched) {
    return okResponse({
      address: matched.address,
      latitude: matched.latitude,
      longitude: matched.longitude,
      sido: matched.sido,
      sigungu: matched.sigungu,
      provider: 'preset',
    });
  }

  // 3) OpenStreetMap Nominatim Korea
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&countrycodes=kr&limit=1&accept-language=ko&q=${encodeURIComponent(query)}`,
      { headers: { 'User-Agent': 'RPM-JobMatchingApp/1.0', Accept: 'application/json' }, signal: AbortSignal.timeout(4000) },
    );
    if (res.ok) {
      const items = (await res.json()) as Array<{ lat?: string; lon?: string }>;
      const first = items?.[0];
      if (first?.lat && first?.lon) {
        return okResponse({
          address: query,
          latitude: Number(first.lat),
          longitude: Number(first.lon),
          sido: '',
          sigungu: '',
          provider: 'nominatim',
        });
      }
    }
  } catch {
    // fallback
  }

  return errorResponse(
    'LOCATION_NOT_FOUND',
    `'${query}' 위치를 찾을 수 없습니다. (예: 서울 강남구 역삼동, 판교역, 수원역)`,
    404,
  );
}
