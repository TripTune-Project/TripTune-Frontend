import Cookies from 'js-cookie';
import { useTravelStore } from '@/store/travelStore';

/**
 * 로그인하면 지금 보던 페이지(와 여행지 검색)로 돌아오도록 남긴다.
 * 로그인 화면으로 보낼 때마다 불러야, 전에 하다 만 로그인의 페이지로 가지 않는다
 */
export const rememberPage = () => {
  const { pathname } = window.location;
  // 로그인·회원가입·비밀번호 찾기 화면으로는 돌아올 필요가 없다
  if (/^\/(Login|Join|Find)/.test(pathname)) return;

  localStorage.setItem('redirectAfterLogin', pathname);
  // 로그인하면 페이지를 새로 불러와 검색어가 사라진다. 여행지 탐색이 되살린다.
  // 다른 페이지에서 로그인하면, 전에 남긴 검색이 나오지 않게 비운다
  sessionStorage.setItem(
    'searchAfterLogin',
    pathname.startsWith('/Travel') ? useTravelStore.getState().searchTerm : ''
  );
};

/**
 * 간편 로그인은 서버가 늘 메인으로 보낸다. 로그인된 채 메인을 새로 불러왔으면,
 * 남겨 둔 페이지와 검색이 다음 로그인 때 쓰이지 않게 지운다
 */
export const forgetPage = () => {
  if (window.location.pathname !== '/' || !Cookies.get('accessToken')) return;
  localStorage.removeItem('redirectAfterLogin');
  sessionStorage.removeItem('searchAfterLogin');
};
