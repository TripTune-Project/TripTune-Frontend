import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: '여행지 탐색 | 검색 리스트 조회',
  description:
    '여행지를 검색하고 위치를 기반으로 추천받아보세요. 원하는 키워드로 검색하거나 내 위치에서 가까운 여행지를 찾아볼 수 있습니다.',
  keywords:
    '여행, 여행지 검색, 위치 기반 추천, 내 위치, 여행지 추천, 여행 정보',
};

export default function TravelLayout({ children }: { children: ReactNode }) {
  return children;
}
