import { post } from '../api';
import saveLocalContent from '@/utils/saveLocalContent';
import Cookies from 'js-cookie';

// refreshToken은 HttpOnly 쿠키라 화면에서 읽을 수 없고, 브라우저가 요청에 실어 보낸다
export const refreshApi = async (signal?: AbortSignal): Promise<void> => {
  try {
    const response = await post<{
      data: {
        accessToken: string;
        nickname?: string;
      };
    }>(
      '/api/members/refresh',
      {},
      {
        credentials: 'include',
        requiresAuth: true,
        signal,
      }
    );

    const { accessToken, nickname } = response.data;

    // 기다리는 사이에 로그아웃했으면 저장하지 않는다 (저장하면 다시 로그인된 상태가 된다)
    if (!Cookies.get('accessToken')) {
      throw new Error('로그인이 필요한 서비스입니다.');
    }

    const { setEncryptedCookie } = saveLocalContent();
    setEncryptedCookie('accessToken', accessToken);
    // 서버가 토큰만 돌려주면 저장해 둔 닉네임을 그대로 쓴다
    if (nickname) setEncryptedCookie('nickname', nickname);
  } catch (error: unknown) {
    console.error('리프레시 중 오류 발생:', error);
    throw error;
  }
};
