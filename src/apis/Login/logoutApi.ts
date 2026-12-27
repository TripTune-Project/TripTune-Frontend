import { patch } from '@/apis/api';
import saveLocalContent, { removeAuthCookies } from '@/utils/saveLocalContent';
import Cookies from 'js-cookie';

export const logoutApi = async () => {
  const { getDecryptedCookie } = saveLocalContent();
  const accessToken = Cookies.get('accessToken');
  const nickname = getDecryptedCookie('nickname');

  const url = '/api/members/logout';
  if (accessToken) {
    // 서버가 응답하지 않으면 5초 뒤 요청을 끊고 로그아웃을 마친다
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 5000);

    try {
      await patch(
        url,
        { nickname },
        {
          requiresAuth: true,
          signal: controller.signal,
        }
      );
    } catch (error) {
      console.error('로그아웃 요청 실패:', error);
    }

    // 쿠키를 지우면 화면이 바로 로그아웃된다. 요청이 끝나기 전에 지우면
    // 늦게 온 응답이 그사이 새로 로그인한 쿠키까지 지운다
    removeAuthCookies();
  }
};
