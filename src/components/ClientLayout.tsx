'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import Image from 'next/image';
import Header from '@/app/header';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import styles from '@/styles/Layout.module.css';
import { extendAuthCookies } from '@/utils/saveLocalContent';
import { forgetPage } from '@/utils/rememberPage';
import FooterLogoImage from '../../public/assets/images/로고/triptuneLogoWhite.png';

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  const pathname = usePathname();

  // 간편 로그인 뒤에도 메인 페이지를 새로 불러오므로 이때 한 번이면 된다
  useEffect(() => {
    extendAuthCookies();
    forgetPage();
  }, []);

  const isSchedulePage = pathname?.includes('/Schedule/');
  const isAuthPage =
    pathname === '/Login' ||
    pathname === '/Join' ||
    pathname === '/Find' ||
    pathname?.startsWith('/Find/') ||
    pathname === '/MyPage';
  // 여행지 탐색은 일정 페이지처럼 푸터 없이 지도가 화면을 채운다 (7/12 회의)
  const hideFooter = isAuthPage || pathname === '/Travel';

  return (
    <QueryClientProvider client={queryClient}>
      {isSchedulePage ? (
        <>{children}</>
      ) : hideFooter ? (
        <div className={styles.main}>
          <header className={styles.header}>
            <Header />
          </header>
          <main className={styles.section}>
            <div className={styles.content}>{children}</div>
          </main>
        </div>
      ) : (
        <div className={styles.main}>
          <header className={styles.header}>
            <Header />
          </header>
          <main className={styles.section}>
            <div className={styles.content}>{children}</div>
          </main>
          <footer className={styles.footer}>
            <Image
              className={styles.logoImg}
              src={FooterLogoImage}
              alt='FooterLogoImage'
              loading='lazy'
            />
            <p className={styles.email}>
              <b>Email</b>:{' '}
              <a href='mailto:triptunehost@gmail.com'>triptunehost@gmail.com</a>
            </p>
            <p className={styles.github}>
              <b>Github</b>:{' '}
              <a
                href='https://github.com/TripTune-Project'
                target='_blank'
                rel='noopener noreferrer'
              >
                https://github.com/TripTune-Project
              </a>
            </p>
            <p className={styles.copyright}>
              Copyright © 2024 TripTune. All rights reserved.
            </p>
          </footer>
        </div>
      )}
    </QueryClientProvider>
  );
}
