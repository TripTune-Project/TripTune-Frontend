import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: '비밀번호 찾기',
  description: '비밀번호 찾기 페이지입니다.',
};

export default function FindLayout({ children }: { children: ReactNode }) {
  return children;
}
