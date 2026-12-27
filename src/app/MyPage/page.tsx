'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import ConfirmModal from '@/components/Common/ConfirmModal';
import { MODAL_MESSAGES } from '@/components/Common/ConfirmationModalMessage';
import styles from '@/styles/Mypage.module.css';
import Profile from '@/components/Feature/MyPage/Profile';
import Account from '@/components/Feature/MyPage/Account';
import BookMark from '@/components/Feature/MyPage/BookMark';
import LoginModal from '@/components/Common/LoginModal';
import useAuth from '@/hooks/useAuth';
import DataLoading from '@/components/Common/DataLoading';
import { logoutApi } from '@/apis/Login/logoutApi';
import { useMyPage } from '@/hooks/useMyPage';

const TAB_TITLES = {
  profile: '프로필 관리 - MyPage',
  account: '계정 관리 - MyPage',
  bookmark: '북마크 조회 - MyPage',
};

const MyPage = () => {
  const router = useRouter();
  const { fetchUserData } = useMyPage();
  const { isAuthenticated, isLoading } = useAuth();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeTab, setActiveTab] =
    useState<keyof typeof TAB_TITLES>('profile');

  const openModal = () => setIsModalOpen(true);
  const closeModal = () => setIsModalOpen(false);

  const handleLogout = async () => {
    closeModal();
    // 쿠키를 지운 뒤에 이동해야 헤더가 로그아웃된 상태로 바뀐다
    await logoutApi();
    router.push('/');
  };

  useEffect(() => {
    fetchUserData();
  }, [fetchUserData]);

  if (isLoading) {
    return <DataLoading />;
  }

  if (!isAuthenticated) {
    return <LoginModal />;
  }

  return (
    <div className={styles.mainContainer}>
      {/* key로 새로 만들어야 layout의 제목보다 앞에 들어가 브라우저 탭에 보인다 */}
      <title key={activeTab}>{TAB_TITLES[activeTab]}</title>
      <div className={styles.mypageBox}>
        <div className={styles.flexColumnDb}>
          <span
            className={`${styles.tab} ${
              activeTab === 'profile'
                ? styles.profileManagementActive
                : styles.profileManagement
            }`}
            onClick={() => setActiveTab('profile')}
          >
            프로필 관리
          </span>
          <span
            className={`${styles.tab} ${
              activeTab === 'account'
                ? styles.accountManagementActive
                : styles.accountManagement
            }`}
            onClick={() => setActiveTab('account')}
          >
            계정 관리
          </span>
          <span
            className={`${styles.tab} ${
              activeTab === 'bookmark'
                ? styles.bookmarkManagementActive
                : styles.bookmarkManagement
            }`}
            onClick={() => setActiveTab('bookmark')}
          >
            북마크
          </span>
          <span className={styles.logout} onClick={openModal}>
            <span className={styles.logoutIcon} />
            로그아웃
          </span>
          <ConfirmModal
            isOpen={isModalOpen}
            message={MODAL_MESSAGES.confirmLogout}
            onClose={closeModal}
            onConfirm={handleLogout}
          />
        </div>
        {activeTab === 'profile' && <Profile />}
        {activeTab === 'account' && <Account />}
        {activeTab === 'bookmark' && <BookMark />}
      </div>
    </div>
  );
};

export default MyPage;
