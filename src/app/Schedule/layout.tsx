import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: '최근 일정 - 나만의 여행 계획 보기',
  description: '여행 일정 관리 페이지에서 최근 계획을 확인하고 수정해보세요.',
};

export default function ScheduleLayout({ children }: { children: ReactNode }) {
  return children;
}
