import { Injectable, NotFoundException } from '@nestjs/common';

export interface GeocodeResult {
  address: string;
  latitude: number;
  longitude: number;
  sido: string;
  sigungu: string;
  provider: string;
}

export interface GeocodingProvider {
  geocode(query: string): Promise<GeocodeResult>;
}

export const GEOCODING_PROVIDER = Symbol('GEOCODING_PROVIDER');

const KOREA_LOCATION_PRESETS: Array<{
  keywords: string[];
  result: Omit<GeocodeResult, 'provider'>;
}> = [
  // 서울 주요 역·권역
  { keywords: ['강남역', '강남', '테헤란'], result: { address: '서울 강남구 강남역', latitude: 37.4979, longitude: 127.0276, sido: '서울특별시', sigungu: '강남구' } },
  { keywords: ['역삼역', '역삼'], result: { address: '서울 강남구 역삼역', latitude: 37.5007, longitude: 127.0365, sido: '서울특별시', sigungu: '강남구' } },
  { keywords: ['선릉역', '선릉'], result: { address: '서울 강남구 선릉역', latitude: 37.5045, longitude: 127.0490, sido: '서울특별시', sigungu: '강남구' } },
  { keywords: ['삼성역', '삼성동', '코엑스'], result: { address: '서울 강남구 삼성역', latitude: 37.5088, longitude: 127.0631, sido: '서울특별시', sigungu: '강남구' } },
  { keywords: ['신논현', '논현'], result: { address: '서울 강남구 신논현역', latitude: 37.5046, longitude: 127.0254, sido: '서울특별시', sigungu: '강남구' } },
  { keywords: ['압구정', '신사역', '가로수길'], result: { address: '서울 강남구 압구정역', latitude: 37.5270, longitude: 127.0285, sido: '서울특별시', sigungu: '강남구' } },
  { keywords: ['서초', '교대역', '교대'], result: { address: '서울 서초구 교대역', latitude: 37.4934, longitude: 127.0141, sido: '서울특별시', sigungu: '서초구' } },
  { keywords: ['고속터미널', '반포'], result: { address: '서울 서초구 고속터미널역', latitude: 37.5049, longitude: 127.0049, sido: '서울특별시', sigungu: '서초구' } },
  { keywords: ['양재역', '양재'], result: { address: '서울 서초구 양재역', latitude: 37.4841, longitude: 127.0341, sido: '서울특별시', sigungu: '서초구' } },
  { keywords: ['사당역', '사당'], result: { address: '서울 동작구 사당역', latitude: 37.4765, longitude: 126.9816, sido: '서울특별시', sigungu: '동작구' } },
  { keywords: ['신림역', '신림', '관악'], result: { address: '서울 관악구 신림역', latitude: 37.4842, longitude: 126.9297, sido: '서울특별시', sigungu: '관악구' } },
  { keywords: ['서울대입구'], result: { address: '서울 관악구 서울대입구역', latitude: 37.4812, longitude: 126.9527, sido: '서울특별시', sigungu: '관악구' } },
  { keywords: ['홍대입구', '홍대', '마포', '동교'], result: { address: '서울 마포구 홍대입구역', latitude: 37.5572, longitude: 126.9245, sido: '서울특별시', sigungu: '마포구' } },
  { keywords: ['합정역', '합정', '망원'], result: { address: '서울 마포구 합정역', latitude: 37.5495, longitude: 126.9138, sido: '서울특별시', sigungu: '마포구' } },
  { keywords: ['신촌역', '신촌', '이대'], result: { address: '서울 서대문구 신촌역', latitude: 37.5551, longitude: 126.9369, sido: '서울특별시', sigungu: '서대문구' } },
  { keywords: ['공덕역', '공덕'], result: { address: '서울 마포구 공덕역', latitude: 37.5432, longitude: 126.9516, sido: '서울특별시', sigungu: '마포구' } },
  { keywords: ['상암', '디지털미디어시티', 'DMC'], result: { address: '서울 마포구 디지털미디어시티역', latitude: 37.5766, longitude: 126.9009, sido: '서울특별시', sigungu: '마포구' } },
  { keywords: ['잠실역', '잠실', '송파'], result: { address: '서울 송파구 잠실역', latitude: 37.5133, longitude: 127.1001, sido: '서울특별시', sigungu: '송파구' } },
  { keywords: ['천호역', '천호', '강동'], result: { address: '서울 강동구 천호역', latitude: 37.5387, longitude: 127.1238, sido: '서울특별시', sigungu: '강동구' } },
  { keywords: ['성수역', '성수동', '성수', '뚝섬'], result: { address: '서울 성동구 성수역', latitude: 37.5446, longitude: 127.0560, sido: '서울특별시', sigungu: '성동구' } },
  { keywords: ['건대입구', '건대', '광진'], result: { address: '서울 광진구 건대입구역', latitude: 37.5404, longitude: 127.0692, sido: '서울특별시', sigungu: '광진구' } },
  { keywords: ['왕십리역', '왕십리'], result: { address: '서울 성동구 왕십리역', latitude: 37.5612, longitude: 127.0371, sido: '서울특별시', sigungu: '성동구' } },
  { keywords: ['서울역'], result: { address: '서울 용산구 서울역', latitude: 37.5547, longitude: 126.9707, sido: '서울특별시', sigungu: '용산구' } },
  { keywords: ['시청역', '서울시청', '광화문'], result: { address: '서울 중구 시청역', latitude: 37.5657, longitude: 126.9769, sido: '서울특별시', sigungu: '중구' } },
  { keywords: ['명동역', '명동', '을지로'], result: { address: '서울 중구 명동역', latitude: 37.5609, longitude: 126.9863, sido: '서울특별시', sigungu: '중구' } },
  { keywords: ['종로', '종각역', '종각'], result: { address: '서울 종로구 종각역', latitude: 37.5702, longitude: 126.9831, sido: '서울특별시', sigungu: '종로구' } },
  { keywords: ['동대문', '혜화', '대학로'], result: { address: '서울 중구 동대문역사문화공원역', latitude: 37.5651, longitude: 127.0079, sido: '서울특별시', sigungu: '중구' } },
  { keywords: ['용산역', '용산', '신용산'], result: { address: '서울 용산구 용산역', latitude: 37.5299, longitude: 126.9648, sido: '서울특별시', sigungu: '용산구' } },
  { keywords: ['이태원역', '이태원'], result: { address: '서울 용산구 이태원역', latitude: 37.5345, longitude: 126.9946, sido: '서울특별시', sigungu: '용산구' } },
  { keywords: ['여의도역', '여의도', '여의나루'], result: { address: '서울 영등포구 여의도역', latitude: 37.5216, longitude: 126.9242, sido: '서울특별시', sigungu: '영등포구' } },
  { keywords: ['영등포역', '영등포', '당산'], result: { address: '서울 영등포구 영등포역', latitude: 37.5155, longitude: 126.9076, sido: '서울특별시', sigungu: '영등포구' } },
  { keywords: ['신도림역', '신도림'], result: { address: '서울 구로구 신도림역', latitude: 37.5088, longitude: 126.8912, sido: '서울특별시', sigungu: '구로구' } },
  { keywords: ['구로디지털단지', '구디', '구로'], result: { address: '서울 구로구 구로디지털단지역', latitude: 37.4852, longitude: 126.9014, sido: '서울특별시', sigungu: '구로구' } },
  { keywords: ['가산디지털단지', '가디', '금천'], result: { address: '서울 금천구 가산디지털단지역', latitude: 37.4815, longitude: 126.8826, sido: '서울특별시', sigungu: '금천구' } },
  { keywords: ['목동', '오목교', '양천'], result: { address: '서울 양천구 오목교역', latitude: 37.5245, longitude: 126.8752, sido: '서울특별시', sigungu: '양천구' } },
  { keywords: ['마곡', '발산', '강서', '김포공항'], result: { address: '서울 강서구 마곡나루역', latitude: 37.5673, longitude: 126.8295, sido: '서울특별시', sigungu: '강서구' } },
  { keywords: ['노원역', '노원', '창동'], result: { address: '서울 노원구 노원역', latitude: 37.6551, longitude: 127.0613, sido: '서울특별시', sigungu: '노원구' } },
  { keywords: ['수유역', '수유', '미아'], result: { address: '서울 강북구 수유역', latitude: 37.6380, longitude: 127.0257, sido: '서울특별시', sigungu: '강북구' } },
  { keywords: ['청량리역', '청량리', '회기'], result: { address: '서울 동대문구 청량리역', latitude: 37.5802, longitude: 127.0468, sido: '서울특별시', sigungu: '동대문구' } },
  { keywords: ['은평', '연신내', '불광'], result: { address: '서울 은평구 연신내역', latitude: 37.6190, longitude: 126.9210, sido: '서울특별시', sigungu: '은평구' } },

  // 경기·인천 주요 역·지역
  { keywords: ['판교역', '판교'], result: { address: '경기 성남시 분당구 판교역', latitude: 37.3948, longitude: 127.1112, sido: '경기도', sigungu: '성남시 분당구' } },
  { keywords: ['분당', '서현역', '서현', '야탑', '정자역', '성남'], result: { address: '경기 성남시 분당구 서현역', latitude: 37.3851, longitude: 127.1235, sido: '경기도', sigungu: '성남시 분당구' } },
  { keywords: ['수원역', '수원'], result: { address: '경기 수원시 팔달구 수원역', latitude: 37.2659, longitude: 127.0001, sido: '경기도', sigungu: '수원시 팔달구' } },
  { keywords: ['광교', '영통', '인계동'], result: { address: '경기 수원시 영통구 광교중앙역', latitude: 37.2886, longitude: 127.0515, sido: '경기도', sigungu: '수원시 영통구' } },
  { keywords: ['용인', '죽전', '기흥', '수지'], result: { address: '경기 용인시 기흥구 기흥역', latitude: 37.2756, longitude: 127.1159, sido: '경기도', sigungu: '용인시 기흥구' } },
  { keywords: ['안양역', '안양', '범계', '평촌'], result: { address: '경기 안양시 동안구 범계역', latitude: 37.3897, longitude: 126.9508, sido: '경기도', sigungu: '안양시 동안구' } },
  { keywords: ['부천역', '부천', '부천시청', '송내'], result: { address: '경기 부천시 원미구 부천역', latitude: 37.4840, longitude: 126.7827, sido: '경기도', sigungu: '부천시' } },
  { keywords: ['일산', '고양', '대화', '정발산', '화정'], result: { address: '경기 고양시 일산동구 정발산역', latitude: 37.6595, longitude: 126.7734, sido: '경기도', sigungu: '고양시 일산동구' } },
  { keywords: ['의정부역', '의정부'], result: { address: '경기 의정부시 의정부역', latitude: 37.7386, longitude: 127.0459, sido: '경기도', sigungu: '의정부시' } },
  { keywords: ['구리역', '구리', '남양주', '다산'], result: { address: '경기 구리시 구리역', latitude: 37.6034, longitude: 127.1438, sido: '경기도', sigungu: '구리시' } },
  { keywords: ['하남', '미사'], result: { address: '경기 하남시 미사역', latitude: 37.5632, longitude: 127.1930, sido: '경기도', sigungu: '하남시' } },
  { keywords: ['안산', '중앙역', '시흥'], result: { address: '경기 안산시 단원구 중앙역', latitude: 37.3159, longitude: 126.8386, sido: '경기도', sigungu: '안산시 단원구' } },
  { keywords: ['평택역', '평택', '동탄', '화성'], result: { address: '경기 화성시 동탄역', latitude: 37.2003, longitude: 127.0957, sido: '경기도', sigungu: '화성시' } },
  { keywords: ['부평역', '부평'], result: { address: '인천 부평구 부평역', latitude: 37.4895, longitude: 126.7244, sido: '인천광역시', sigungu: '부평구' } },
  { keywords: ['송도', '인천대입구'], result: { address: '인천 연수구 송도동', latitude: 37.3861, longitude: 126.6462, sido: '인천광역시', sigungu: '연수구' } },
  { keywords: ['인천', '구월동', '주안'], result: { address: '인천 남동구 인천시청역', latitude: 37.4573, longitude: 126.7022, sido: '인천광역시', sigungu: '남동구' } },

  // 지방 광역시·주요 도시
  { keywords: ['부산역'], result: { address: '부산 동구 부산역', latitude: 35.1152, longitude: 129.0422, sido: '부산광역시', sigungu: '동구' } },
  { keywords: ['서면역', '서면', '부산'], result: { address: '부산 부산진구 서면역', latitude: 35.1578, longitude: 129.0598, sido: '부산광역시', sigungu: '부산진구' } },
  { keywords: ['해운대역', '해운대', '센텀'], result: { address: '부산 해운대구 해운대역', latitude: 35.1631, longitude: 129.1586, sido: '부산광역시', sigungu: '해운대구' } },
  { keywords: ['대구', '동성로', '반월당', '동대구'], result: { address: '대구 중구 반월당역', latitude: 35.8647, longitude: 128.5934, sido: '대구광역시', sigungu: '중구' } },
  { keywords: ['대전', '둔산', '대전역', '유성'], result: { address: '대전 서구 둔산동', latitude: 36.3510, longitude: 127.3850, sido: '대전광역시', sigungu: '서구' } },
  { keywords: ['광주', '상무', '충장로'], result: { address: '광주 서구 상무역', latitude: 35.1531, longitude: 126.8490, sido: '광주광역시', sigungu: '서구' } },
  { keywords: ['울산', '삼산동'], result: { address: '울산 남구 삼산동', latitude: 35.5396, longitude: 129.3389, sido: '울산광역시', sigungu: '남구' } },
  { keywords: ['천안', '아산'], result: { address: '충남 천안시 서북구 천안아산역', latitude: 36.7945, longitude: 127.1045, sido: '충청남도', sigungu: '천안시' } },
  { keywords: ['청주'], result: { address: '충북 청주시 흥덕구 청주', latitude: 36.6424, longitude: 127.4890, sido: '충청북도', sigungu: '청주시' } },
  { keywords: ['전주'], result: { address: '전북 전주시 완산구 전주', latitude: 35.8242, longitude: 127.1480, sido: '전북특별자치도', sigungu: '전주시' } },
  { keywords: ['창원', '마산'], result: { address: '경남 창원시 성산구 창원', latitude: 35.2279, longitude: 128.6811, sido: '경상남도', sigungu: '창원시' } },
  { keywords: ['제주', '제주시', '서귀포'], result: { address: '제주 제주시 연동', latitude: 33.4890, longitude: 126.4983, sido: '제주특별자치도', sigungu: '제주시' } },
];

export function matchKoreaPreset(query: string): GeocodeResult | null {
  const normalized = query.trim().replace(/\s+/g, '');
  if (!normalized) return null;

  const matched = KOREA_LOCATION_PRESETS.find((preset) =>
    preset.keywords.some((kw) => normalized.includes(kw.replace(/\s+/g, ''))),
  );

  if (!matched) return null;
  return {
    ...matched.result,
    provider: 'preset',
  };
}

@Injectable()
export class MockGeocodingProvider implements GeocodingProvider {
  async geocode(query: string): Promise<GeocodeResult> {
    const preset = matchKoreaPreset(query);
    if (preset) {
      return { ...preset, provider: 'mock' };
    }

    return {
      address: query.trim() || '서울특별시 중구 세종대로 110',
      latitude: 37.5665,
      longitude: 126.978,
      sido: '서울특별시',
      sigungu: '중구',
      provider: 'mock',
    };
  }
}

/**
 * 실서비스 다중 지오코딩 어댑터:
 * 1) 카카오 로컬 키워드 검색 (지하철역·지역명·건물명 최강)
 * 2) 네이버 클라우드 플랫폼 Geocoding API (도로명·지번 주소)
 * 3) 전국 주요 지하철역·권역 내장 프리셋 (65+ 권역)
 * 4) OpenStreetMap Nominatim 한국 지명 검색
 */
@Injectable()
export class NaverGeocodingProvider implements GeocodingProvider {
  async geocode(query: string): Promise<GeocodeResult> {
    const trimmed = query.trim();
    if (!trimmed) {
      throw new NotFoundException({
        code: 'LOCATION_QUERY_EMPTY',
        message: '검색할 지역명이나 지하철역을 입력해 주세요.',
      });
    }

    // 1) Kakao Local Address Search (정확한 도로명·지번·행정동 주소)
    const kakaoAddrResult = await this.searchKakaoAddress(trimmed);
    if (kakaoAddrResult) return kakaoAddrResult;

    // 2) Kakao Local Keyword Search (지하철역, 지역명, 랜드마크)
    const kakaoResult = await this.searchKakaoKeyword(trimmed);
    if (kakaoResult) return kakaoResult;

    // 2) Naver Cloud Platform Geocoding API (정확한 도로명/지번 주소)
    const naverResult = await this.searchNaverGeocode(trimmed);
    if (naverResult) return naverResult;

    // 3) 전국 주요 지하철역·권역 프리셋 매칭
    const presetResult = matchKoreaPreset(trimmed);
    if (presetResult) return presetResult;

    // 4) OpenStreetMap Nominatim 한국 지명 검색
    const nominatimResult = await this.searchNominatimKorea(trimmed);
    if (nominatimResult) return nominatimResult;

    throw new NotFoundException({
      code: 'LOCATION_NOT_FOUND',
      message: `'${trimmed}' 위치를 찾을 수 없습니다. (예: 강남역, 판교역, 수원역, 부산 서면)`,
    });
  }

  private async searchKakaoAddress(query: string): Promise<GeocodeResult | null> {
    const kakaoKey = (process.env.KAKAO_CLIENT_ID || process.env.KAKAO_REST_API_KEY || '').trim();
    if (!kakaoKey) return null;

    try {
      const url = `https://dapi.kakao.com/v2/local/search/address.json?size=1&query=${encodeURIComponent(query)}`;
      const res = await fetch(url, {
        headers: {
          Authorization: `KakaoAK ${kakaoKey}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) return null;

      const data = (await res.json()) as {
        documents?: Array<{
          address_name?: string;
          road_address?: { address_name?: string; region_1depth_name?: string; region_2depth_name?: string } | null;
          address?: { address_name?: string; region_1depth_name?: string; region_2depth_name?: string } | null;
          x?: string;
          y?: string;
        }>;
      };
      const first = data.documents?.[0];
      if (!first?.x || !first?.y) return null;

      const road = first.road_address;
      const jibun = first.address;
      const cleanAddr = road?.address_name || jibun?.address_name || first.address_name || query;
      return {
        address: cleanAddr,
        latitude: Number(first.y),
        longitude: Number(first.x),
        sido: road?.region_1depth_name || jibun?.region_1depth_name || '',
        sigungu: road?.region_2depth_name || jibun?.region_2depth_name || '',
        provider: 'kakao_address',
      };
    } catch {
      return null;
    }
  }

  private async searchKakaoKeyword(query: string): Promise<GeocodeResult | null> {
    const kakaoKey = (process.env.KAKAO_CLIENT_ID || process.env.KAKAO_REST_API_KEY || '').trim();
    if (!kakaoKey) return null;

    try {
      const url = `https://dapi.kakao.com/v2/local/search/keyword.json?size=1&query=${encodeURIComponent(query)}`;
      const res = await fetch(url, {
        headers: {
          Authorization: `KakaoAK ${kakaoKey}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) return null;

      const data = (await res.json()) as {
        documents?: Array<{
          place_name?: string;
          road_address_name?: string;
          address_name?: string;
          x?: string;
          y?: string;
        }>;
      };
      const first = data.documents?.[0];
      if (!first?.x || !first?.y) return null;

      const fullAddr = first.road_address_name || first.address_name || first.place_name || query;
      const parts = fullAddr.split(' ');
      return {
        address: first.place_name ? `${first.place_name} (${fullAddr})` : fullAddr,
        latitude: Number(first.y),
        longitude: Number(first.x),
        sido: parts[0] ?? '',
        sigungu: parts[1] ?? '',
        provider: 'kakao_local',
      };
    } catch {
      return null;
    }
  }

  private async searchNaverGeocode(query: string): Promise<GeocodeResult | null> {
    const clientId = (process.env.NAVER_MAP_CLIENT_ID || '').trim();
    const clientSecret = (process.env.NAVER_MAP_CLIENT_SECRET || '').trim();
    if (!clientId || !clientSecret) return null;

    try {
      const url = `https://maps.apigw.ntruss.com/map-geocode/v2/geocode?query=${encodeURIComponent(query)}`;
      const res = await fetch(url, {
        headers: {
          'x-ncp-apigw-api-key-id': clientId,
          'x-ncp-apigw-api-key': clientSecret,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) return null;

      const data = (await res.json()) as {
        addresses?: Array<{
          roadAddress?: string;
          jibunAddress?: string;
          x?: string;
          y?: string;
          addressElements?: Array<{ types: string[]; longName: string }>;
        }>;
      };
      const first = data.addresses?.[0];
      if (!first?.x || !first?.y) return null;

      const sido =
        first.addressElements?.find((el) => el.types.includes('SIDO'))?.longName ?? '';
      const sigungu =
        first.addressElements?.find((el) => el.types.includes('SIGUGUN'))?.longName ?? '';

      return {
        address: first.roadAddress || first.jibunAddress || query,
        latitude: Number(first.y),
        longitude: Number(first.x),
        sido,
        sigungu,
        provider: 'naver',
      };
    } catch {
      return null;
    }
  }

  private async searchNominatimKorea(query: string): Promise<GeocodeResult | null> {
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=kr&limit=1&accept-language=ko&q=${encodeURIComponent(query)}`;
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'RPM-JobMatchingApp/1.0',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) return null;

      const items = (await res.json()) as Array<{
        lat?: string;
        lon?: string;
        display_name?: string;
      }>;
      const first = items?.[0];
      if (!first?.lat || !first?.lon) return null;

      return {
        address: query,
        latitude: Number(first.lat),
        longitude: Number(first.lon),
        sido: '',
        sigungu: '',
        provider: 'nominatim',
      };
    } catch {
      return null;
    }
  }
}
