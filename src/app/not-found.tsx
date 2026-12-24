import type { Metadata } from 'next';
import Link from 'next/link';
import styles from '@/styles/Travel.module.css';

export const metadata: Metadata = {
  title: '페이지를 찾을 수 없습니다 | TripTune',
};

export default function NotFound() {
  return (
    <div className={styles.detailError}>
      <h1>404</h1>
      <p>요청하신 페이지를 찾을 수 없습니다.</p>
      <Link href='/' className={styles.chooseBtn}>
        홈으로 가기
      </Link>
    </div>
  );
}
