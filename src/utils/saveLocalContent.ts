import Cookies from 'js-cookie';

/**
 * 운영에서는 triptune.co.kr / www.triptune.co.kr 어느 쪽에서든 같은 로그인 쿠키를 보도록
 * 상위 도메인으로 저장한다. (localhost 등 그 외 환경은 현재 호스트에만 저장)
 */
const getCookieDomain = () =>
  typeof window !== 'undefined' &&
  window.location.hostname.endsWith('triptune.co.kr')
    ? '.triptune.co.kr'
    : undefined;

/**
 * 쿠키 삭제: 상위 도메인 쿠키와 예전 방식(호스트 전용) 쿠키를 모두 지운다
 */
export const removeCookie = (name: string) => {
  Cookies.remove(name);
  const domain = getCookieDomain();
  if (domain) Cookies.remove(name, { domain });
};

/** 로그인 쿠키(accessToken, nickname) 삭제 */
export const removeAuthCookies = () => {
  removeCookie('accessToken');
  removeCookie('nickname');
};

/**
 * 암호화된 쿠키 관리를 위한 유틸리티 함수
 *
 * @returns 쿠키 설정 및 가져오기 관련 함수들을 포함한 객체
 */
const saveLocalContent = () => {
  /**
   * 인코딩된 쿠키를 설정하는 함수
   * secure와 sameSite 옵션을 적용하여 보안성 강화
   *
   * @param name 쿠키 이름
   * @param value 저장할 값
   */
  const setEncryptedCookie = (name: string, value: string) => {
    // 같은 이름의 호스트 전용 쿠키가 남아 있으면 새 값을 가리므로 먼저 지운다
    if (getCookieDomain()) Cookies.remove(name);
    Cookies.set(name, encodeURIComponent(value), {
      secure: true,
      sameSite: 'strict',
      // 로그인 유지 기간: 서버의 refreshToken(HttpOnly)과 같은 7일. accessToken은 1시간 뒤 만료되지만
      // 쿠키가 남아 있어야 요청이 401을 받고, 그때 api.ts가 새 토큰으로 갱신한다
      expires: 7,
      domain: getCookieDomain(),
    });
  };

  /**
   * 인코딩된 쿠키 값을 가져와 디코딩하는 함수
   *
   * @param name 가져올 쿠키 이름
   * @returns 디코딩된 쿠키 값 또는 undefined(쿠키가 없는 경우)
   */
  const getDecryptedCookie = (name: string) => {
    const value = Cookies.get(name);
    return value ? decodeURIComponent(value) : undefined;
  };

  return {
    setEncryptedCookie,
    getDecryptedCookie,
  };
};

/**
 * 간편 로그인 쿠키는 서버가 1시간짜리로 심으므로, 이메일 로그인처럼 7일로 다시 저장한다
 */
export const extendAuthCookies = () => {
  const { getDecryptedCookie, setEncryptedCookie } = saveLocalContent();
  // 예전 버전이 토큰을 갱신하며 닉네임을 'undefined'로 저장했으면 늘리지 않는다.
  // 그때의 accessToken 쿠키는 1시간 안에 사라지고, 다시 로그인하면 바로잡힌다
  if (getDecryptedCookie('nickname') === 'undefined') return;

  ['accessToken', 'nickname'].forEach((name) => {
    const value = getDecryptedCookie(name);
    if (value) setEncryptedCookie(name, value);
  });
};

export default saveLocalContent;
