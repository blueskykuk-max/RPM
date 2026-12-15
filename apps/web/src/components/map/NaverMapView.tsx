'use client';

import { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';

declare global {
  interface Window {
    naver?: {
      maps: {
        LatLng: new (lat: number, lng: number) => unknown;
        Map: new (
          el: HTMLElement,
          opts: { center: unknown; zoom: number; zoomControl?: boolean; mapDataControl?: boolean },
        ) => {
          setCenter: (latlng: unknown) => void;
          setZoom: (zoom: number) => void;
        };
        Marker: new (opts: {
          position: unknown;
          map: unknown;
          clickable?: boolean;
          icon?: { content: string; anchor?: unknown };
          zIndex?: number;
        }) => { setMap: (map: unknown) => void };
        Circle: new (opts: {
          map: unknown;
          center: unknown;
          radius: number;
          strokeColor: string;
          strokeOpacity: number;
          strokeWeight: number;
          fillColor: string;
          fillOpacity: number;
        }) => { setMap: (map: unknown) => void };
        Point: new (x: number, y: number) => unknown;
        Event: {
          addListener: (target: unknown, eventName: string, handler: () => void) => void;
        };
      };
    };
    navermap_authFailure?: () => void;
  }
}

export interface MapJobMarker {
  id: string;
  wageAmount: number;
  location: { latitude: number; longitude: number };
}

export interface MapClusterMarker {
  clusterId: string;
  latitude: number;
  longitude: number;
  count: number;
  jobIds: string[];
  sampleCategory: string;
}

interface NaverMapViewProps {
  center: { latitude: number; longitude: number; label: string };
  radiusKm: number;
  jobs: MapJobMarker[];
  clusters: MapClusterMarker[];
  selectedJobId: string | null;
  onSelectJob: (jobId: string, clusterJobIds?: string[]) => void;
  loading?: boolean;
  heightClassName?: string;
}

const NAVER_MAP_KEY = process.env.NEXT_PUBLIC_NAVER_MAP_CLIENT_ID ?? '';

function radiusToZoom(radiusKm: number): number {
  if (radiusKm <= 5) return 13;
  if (radiusKm <= 10) return 12;
  if (radiusKm <= 20) return 11;
  if (radiusKm <= 30) return 10;
  if (radiusKm <= 50) return 9;
  if (radiusKm <= 100) return 8;
  return 7;
}

export function NaverMapView({
  center,
  radiusKm,
  jobs,
  clusters,
  selectedJobId,
  onSelectJob,
  loading,
  heightClassName = 'h-[calc(100vh-235px)] min-h-[460px] max-h-[680px]',
}: NaverMapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<InstanceType<NonNullable<Window['naver']>['maps']['Map']> | null>(null);
  const overlaysRef = useRef<Array<{ setMap: (m: unknown) => void }>>([]);

  const [sdkReady, setSdkReady] = useState(false);
  const [authError, setAuthError] = useState(false);

  useEffect(() => {
    if (!NAVER_MAP_KEY) return;

    window.navermap_authFailure = () => {
      setAuthError(true);
    };

    if (window.naver?.maps) {
      setSdkReady(true);
      return;
    }

    const existing = document.getElementById('naver-maps-sdk') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => setSdkReady(true));
      return;
    }

    const script = document.createElement('script');
    script.id = 'naver-maps-sdk';
    script.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(NAVER_MAP_KEY)}`;
    script.async = true;
    script.onload = () => setSdkReady(true);
    script.onerror = () => setAuthError(true);
    document.head.appendChild(script);
  }, []);

  useEffect(() => {
    if (!sdkReady || authError || !containerRef.current || !window.naver?.maps) return;

    const { maps } = window.naver;
    const centerLatLng = new maps.LatLng(center.latitude, center.longitude);
    const zoom = radiusToZoom(radiusKm);

    if (!mapRef.current) {
      mapRef.current = new maps.Map(containerRef.current, {
        center: centerLatLng,
        zoom,
        zoomControl: true,
        mapDataControl: false,
      });
    } else {
      mapRef.current.setCenter(centerLatLng);
      mapRef.current.setZoom(zoom);
    }

    // 기존 오버레이 제거
    for (const ov of overlaysRef.current) {
      ov.setMap(null);
    }
    overlaysRef.current = [];

    // 1. 활동 반경 원 표시
    const circle = new maps.Circle({
      map: mapRef.current,
      center: centerLatLng,
      radius: radiusKm * 1000,
      strokeColor: '#2563eb',
      strokeOpacity: 0.75,
      strokeWeight: 2,
      fillColor: '#3b82f6',
      fillOpacity: 0.12,
    });
    overlaysRef.current.push(circle);

    // 2. 사용자 현재 위치(검색 기준점) 마커
    const centerMarker = new maps.Marker({
      position: centerLatLng,
      map: mapRef.current,
      zIndex: 200,
      icon: {
        content: `<div style="width:16px;height:16px;border-radius:9999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 0 0 5px rgba(37,99,235,0.28);"></div>`,
        anchor: new maps.Point(8, 8),
      },
    });
    overlaysRef.current.push(centerMarker);

    // 3. 구인 공고 마커 / 클러스터 마커
    for (const cluster of clusters) {
      const firstJob = jobs.find((j) => j.id === cluster.jobIds[0]);
      if (!firstJob) continue;
      const isSelected = Boolean(selectedJobId && cluster.jobIds.includes(selectedJobId));

      const labelText =
        cluster.count > 1
          ? `${cluster.sampleCategory} +${cluster.count}`
          : `${(firstJob.wageAmount / 10000).toFixed(1)}만`;

      const marker = new maps.Marker({
        position: new maps.LatLng(cluster.latitude, cluster.longitude),
        map: mapRef.current,
        clickable: true,
        zIndex: isSelected ? 150 : 100,
        icon: {
          content: `<div style="padding:5px 10px;border-radius:9999px;font-size:11px;font-weight:800;white-space:nowrap;cursor:pointer;box-shadow:0 3px 10px rgba(15,23,42,0.22);border:2px solid ${
            isSelected ? '#1d4ed8' : '#cbd5e1'
          };background:${isSelected ? '#2563eb' : '#ffffff'};color:${
            isSelected ? '#ffffff' : '#0f172a'
          };">${labelText}</div>`,
          anchor: new maps.Point(24, 14),
        },
      });

      maps.Event.addListener(marker, 'click', () => {
        onSelectJob(firstJob.id, cluster.jobIds);
      });

      overlaysRef.current.push(marker);
    }
  }, [sdkReady, authError, center.latitude, center.longitude, radiusKm, jobs, clusters, selectedJobId, onSelectJob]);

  // 네이버 지도 키가 설정되어 있고 인증 오류가 없을 때 실제 네이버 지도 렌더링
  if (NAVER_MAP_KEY && !authError) {
    return (
      <div className={`relative ${heightClassName} rounded-2xl border border-slate-200 overflow-hidden bg-slate-100`}>
        <div ref={containerRef} className="w-full h-full" />
        {(loading || !sdkReady) && (
          <div className="absolute inset-0 bg-white/60 flex items-center justify-center text-xs text-slate-600 pointer-events-none">
            {!sdkReady ? '네이버 지도를 불러오는 중...' : '주변 일자리 검색 중...'}
          </div>
        )}
      </div>
    );
  }

  // Fallback 뷰 (NEXT_PUBLIC_NAVER_MAP_CLIENT_ID 미설정 또는 인증 실패 시)
  const projectPoint = (lat: number, lng: number) => {
    const kmPerLat = 111;
    const kmPerLng = 88.8;
    const dxKm = (lng - center.longitude) * kmPerLng;
    const dyKm = (lat - center.latitude) * kmPerLat;
    const xPct = Math.max(8, Math.min(92, 50 + (dxKm / (radiusKm * 1.15)) * 42));
    const yPct = Math.max(8, Math.min(92, 50 - (dyKm / (radiusKm * 1.15)) * 42));
    return { xPct, yPct };
  };

  return (
    <div className="space-y-2">
      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 leading-relaxed">
        <strong>네이버 지도 API 키 설정 안내:</strong>{' '}
        {authError
          ? '네이버 지도 인증에 실패했습니다. NCP 콘솔에서 Web 서비스 URL(http://localhost) 및 Dynamic Map 활성화를 확인해 주세요.'
          : 'apps/web/.env.local 에 NEXT_PUBLIC_NAVER_MAP_CLIENT_ID 값을 추가하고 재기동하면 실제 네이버 지도가 표시됩니다. (현재는 미리보기 지도로 표시 중)'}
      </div>

      <div className={`relative ${heightClassName} rounded-2xl border border-slate-200 bg-gradient-to-br from-sky-50 via-blue-50/40 to-emerald-50/40 overflow-hidden`}>
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-56 h-56 rounded-full border-2 border-dashed border-blue-400/60 bg-blue-200/10 pointer-events-none" />
        <div
          title="검색 기준 위치"
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-blue-600 ring-4 ring-blue-200"
        />

        {clusters.map((cluster) => {
          const { xPct, yPct } = projectPoint(cluster.latitude, cluster.longitude);
          const firstJob = jobs.find((j) => j.id === cluster.jobIds[0]);
          const isSelected = Boolean(selectedJobId && cluster.jobIds.includes(selectedJobId));

          return (
            <button
              key={cluster.clusterId}
              type="button"
              onClick={() => firstJob && onSelectJob(firstJob.id)}
              style={{ left: `${xPct}%`, top: `${yPct}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 px-2 py-1 rounded-full text-[10px] font-bold shadow-md border transition-transform ${
                isSelected
                  ? 'bg-blue-600 text-white border-blue-700 scale-110 z-10'
                  : 'bg-white text-slate-800 border-slate-300 hover:scale-105'
              }`}
            >
              {cluster.count > 1 ? (
                <span>
                  {cluster.sampleCategory} +{cluster.count}
                </span>
              ) : firstJob ? (
                <span className="flex items-center gap-0.5">
                  <MapPin className="w-3 h-3" />
                  {(firstJob.wageAmount / 10000).toFixed(1)}만
                </span>
              ) : null}
            </button>
          );
        })}

        {loading && (
          <div className="absolute inset-0 bg-white/50 flex items-center justify-center text-xs text-slate-600">
            검색 중...
          </div>
        )}
      </div>
    </div>
  );
}
