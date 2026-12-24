import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: '일정 상세 페이지 - 지도와 함께 만드는 나만의 일정',
  description:
    '지도를 활용하여 여행지와 일정을 관리하고 저장할 수 있는 페이지입니다. 원하는 위치를 추가하고 일정을 계획해 보세요.',
};

export default function ScheduleDetailLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
