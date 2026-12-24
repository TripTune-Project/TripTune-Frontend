'use client';

import styles from '@/styles/Travel.module.css';

export default function ErrorPage() {
  return (
    <div className={styles.detailError} role='alert'>
      <p>페이지를 표시하는 중 오류가 발생했습니다.</p>
      {/* reset()은 받아 둔 데이터로 다시 그려 같은 오류가 나므로 새로고침한다 */}
      <button
        className={styles.chooseBtn}
        onClick={() => window.location.reload()}
      >
        다시 시도
      </button>
    </div>
  );
}
