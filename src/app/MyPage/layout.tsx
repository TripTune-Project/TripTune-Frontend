import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: '프로필 관리 - MyPage', // 처음 열리는 탭
  description: '사용자 프로필 정보를 관리하세요.',
};

export default function MyPageLayout({ children }: { children: ReactNode }) {
  return children;
}
