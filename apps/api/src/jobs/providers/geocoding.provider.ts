import { Injectable } from '@nestjs/common';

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

const KOREA_MOCK_PRESETS: Array<{
  keywords: string[];
  result: Omit<GeocodeResult, 'provider'>;
}> = [
  {
    keywords: ['강남', '역삼', '테헤란'],
    result: {
      address: '서울특별시 강남구 테헤란로 152 (역삼동)',
      latitude: 37.5007,
      longitude: 127.0365,
      sido: '서울특별시',
      sigungu: '강남구',
    },
  },
  {
    keywords: ['서초', '교대'],
    result: {
      address: '서울특별시 서초구 서초대로 301',
      latitude: 37.4937,
      longitude: 127.0138,
      sido: '서울특별시',
      sigungu: '서초구',
    },
  },
  {
    keywords: ['홍대', '마포', '동교'],
    result: {
      address: '서울특별시 마포구 양화로 160 (동교동)',
      latitude: 37.5572,
      longitude: 126.9245,
      sido: '서울특별시',
      sigungu: '마포구',
    },
  },
  {
    keywords: ['잠실', '송파'],
    result: {
      address: '서울특별시 송파구 올림픽로 300',
      latitude: 37.5133,
      longitude: 127.1001,
      sido: '서울특별시',
      sigungu: '송파구',
    },
  },
  {
    keywords: ['부산', '서면', '해운대'],
    result: {
      address: '부산광역시 부산진구 중앙대로 702 (부전동)',
      latitude: 35.1578,
      longitude: 129.0598,
      sido: '부산광역시',
      sigungu: '부산진구',
    },
  },
  {
    keywords: ['대구', '동성로'],
    result: {
      address: '대구광역시 중구 동성로2가',
      latitude: 35.8691,
      longitude: 128.5944,
      sido: '대구광역시',
      sigungu: '중구',
    },
  },
  {
    keywords: ['인천', '송도'],
    result: {
      address: '인천광역시 연수구 송도동',
      latitude: 37.3861,
      longitude: 126.6462,
      sido: '인천광역시',
      sigungu: '연수구',
    },
  },
];

@Injectable()
export class MockGeocodingProvider implements GeocodingProvider {
  async geocode(query: string): Promise<GeocodeResult> {
    const normalized = query.trim();
    const matched = KOREA_MOCK_PRESETS.find((preset) =>
      preset.keywords.some((kw) => normalized.includes(kw)),
    );

    if (matched) {
      return {
        ...matched.result,
        address: normalized.length >= 6 ? normalized : matched.result.address,
        provider: 'mock',
      };
    }

    // 기본값: 서울 시청 인근 좌표
    return {
      address: normalized || '서울특별시 중구 세종대로 110',
      latitude: 37.5665,
      longitude: 126.978,
      sido: '서울특별시',
      sigungu: '중구',
      provider: 'mock',
    };
  }
}

/**
 * 네이버 클라우드 플랫폼 Maps Geocoding REST API 어댑터
 * (.env에 GEOCODING_PROVIDER=naver, NAVER_MAP_CLIENT_ID, NAVER_MAP_CLIENT_SECRET 설정 시 활성화)
 */
@Injectable()
export class NaverGeocodingProvider implements GeocodingProvider {
  private readonly fallback = new MockGeocodingProvider();

  async geocode(query: string): Promise<GeocodeResult> {
    const clientId = process.env.NAVER_MAP_CLIENT_ID;
    const clientSecret = process.env.NAVER_MAP_CLIENT_SECRET;

    if (!clientId || !clientSecret || !query.trim()) {
      return this.fallback.geocode(query);
    }

    try {
      const url = `https://maps.apigw.ntruss.com/map-geocode/v2/geocode?query=${encodeURIComponent(query.trim())}`;
      const res = await fetch(url, {
        headers: {
          'x-ncp-apigw-api-key-id': clientId,
          'x-ncp-apigw-api-key': clientSecret,
          Accept: 'application/json',
        },
      });
      if (!res.ok) {
        return this.fallback.geocode(query);
      }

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
      if (!first || !first.x || !first.y) {
        return this.fallback.geocode(query);
      }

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
      return this.fallback.geocode(query);
    }
  }
}
