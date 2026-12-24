import { useState, useEffect, useCallback } from 'react';
import saveLocalContent from '@/utils/saveLocalContent';
import Cookies from 'js-cookie';

/**
 * useAuth 훅 - 인증 상태 관리를 위한 커스텀 훅
 *
 * 주요 기능:
 * - 사용자 인증 상태 확인 및 관리
 * - 사용자 닉네임 관리
 *
 * @returns 인증 관련 상태 및 함수들
 */
const useAuth = () => {
  // 인증 상태 (null: 로딩 중, true: 인증됨, false: 인증되지 않음)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  // 사용자 닉네임 상태
  const [nickname, setNickname] = useState<string>('');
  // 쿠키 관련 유틸리티 함수
  const { getDecryptedCookie } = saveLocalContent();

  /**
   * 인증 상태를 확인하는 함수
   * accessToken 쿠키가 있으면 로그인한 것으로 본다. 만료된 토큰은 다음 API 요청 때 api.ts가 갱신하고,
   * 갱신할 수 없으면 쿠키를 지운다
   */
  const checkAuth = useCallback(() => {
    try {
      const isLoggedIn = !!Cookies.get('accessToken');
      const storedNickname = getDecryptedCookie('nickname');
      setIsAuthenticated(isLoggedIn);
      setNickname((isLoggedIn && storedNickname) || '');
    } catch (error) {
      console.error('인증 확인 실패:', error);
      setIsAuthenticated(false);
      setNickname('');
    }
  }, [getDecryptedCookie]);

  // 컴포넌트 마운트 시 인증 상태 확인 및 주기적 확인 설정
  useEffect(() => {
    checkAuth();
    // 4분마다 인증 상태 확인 (다른 탭에서 로그인·로그아웃한 경우)
    const id = setInterval(checkAuth, 4 * 60 * 1000);
    // 페이지에 머무르는 동안 로그인이 풀리면 api.ts가 알려 준다
    window.addEventListener('loggedOut', checkAuth);
    return () => {
      clearInterval(id);
      window.removeEventListener('loggedOut', checkAuth);
    };
  }, [checkAuth]);

  return {
    isAuthenticated,
    isLoading: isAuthenticated === null,
    checkAuth,
    nickname,
  };
};

export default useAuth;
