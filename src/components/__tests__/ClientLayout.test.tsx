/**
 * 로그인 쿠키는 Secure라 https에서만 읽힌다
 * @jest-environment-options {"url": "https://localhost/Schedule/1"}
 */
import { render } from '@testing-library/react';
import Cookies from 'js-cookie';
import ClientLayout from '@/components/ClientLayout';

// 일정 상세는 헤더·푸터 없이 내용만 그린다
jest.mock('next/navigation', () => ({ usePathname: () => '/Schedule/1' }));

describe('페이지를 새로 불러왔을 때의 로그인 쿠키', () => {
  afterEach(() => jest.restoreAllMocks());

  it('간편 로그인 쿠키(1시간)를 7일로 다시 저장한다', () => {
    Cookies.set('accessToken', 'social');
    Cookies.set('nickname', 'tester');
    const setCookie = jest.spyOn(Cookies, 'set');

    render(<ClientLayout>{null}</ClientLayout>);
    expect(setCookie.mock.calls).toEqual([
      ['accessToken', 'social', expect.objectContaining({ expires: 7 })],
      ['nickname', 'tester', expect.objectContaining({ expires: 7 })],
    ]);
  });

  it("예전 버전이 닉네임을 'undefined'로 저장했으면 늘리지 않는다", () => {
    Cookies.set('accessToken', 'token');
    Cookies.set('nickname', 'undefined');
    const setCookie = jest.spyOn(Cookies, 'set');

    render(<ClientLayout>{null}</ClientLayout>);
    expect(setCookie).not.toHaveBeenCalled();
  });
});

it('간편 로그인으로 메인에 돌아오면, 남겨 둔 페이지와 검색을 지운다', () => {
  const openAt = (path: string) => {
    window.history.replaceState(null, '', path);
    render(<ClientLayout>{null}</ClientLayout>);
    return [
      localStorage.getItem('redirectAfterLogin'),
      sessionStorage.getItem('searchAfterLogin'),
    ];
  };
  localStorage.setItem('redirectAfterLogin', '/Travel');
  sessionStorage.setItem('searchAfterLogin', '경복궁');

  Cookies.remove('accessToken');
  expect(openAt('/')).toEqual(['/Travel', '경복궁']); // 아직 로그인하지 않았다
  Cookies.set('accessToken', 'social');
  expect(openAt('/Travel/1')).toEqual(['/Travel', '경복궁']);
  expect(openAt('/')).toEqual([null, null]);
});
