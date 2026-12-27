/**
 * 로그인 쿠키는 Secure라 https에서만 읽힌다. jsdom은 다른 주소로 이동하지 못하므로
 * 갱신 실패 시 가는 /Login에서 시작한다
 * @jest-environment-options {"url": "https://localhost/Login"}
 */
import { act, renderHook } from '@testing-library/react';
import Cookies from 'js-cookie';
import { ApiError, get, patch } from '@/apis/api';
import { logoutApi } from '@/apis/Login/logoutApi';
import { fetchTravelListSearch } from '@/apis/Travel/travelApi';
import useAuth from '@/hooks/useAuth';
import { rememberPage } from '@/utils/rememberPage';

jest.mock('@/utils/rememberPage', () => ({ rememberPage: jest.fn() }));

afterEach(() => {
  jest.useRealTimers();
});

describe('fetchData 오류 응답', () => {
  it('409 응답은 상태 코드가 담긴 ApiError로 던진다 (일정 저장 version 충돌)', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({
        success: false,
        errorCode: 409,
        message: '데이터가 변경되었습니다. 최신 정보를 확인해주세요.',
      }),
    });

    const error = (await patch('/api/schedules/1', {}).catch(
      (e) => e
    )) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(409);
    expect(error.message).toBe(
      '데이터가 변경되었습니다. 최신 정보를 확인해주세요.'
    );
  });

  it('서버가 이유를 알려 주지 않으면 기본 안내를 담는다 (빈 알림창 방지)', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ status: 500, error: 'Internal Server Error' }),
    });

    await expect(get('/api/schedules')).rejects.toThrow(
      '요청을 처리하지 못했습니다. 잠시 후 다시 시도해주세요.'
    );
  });

  it('서버에 연결하지 못하면 브라우저의 영어 문구 대신 안내를 담는다', async () => {
    global.fetch = jest
      .fn()
      .mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(get('/api/schedules')).rejects.toThrow(
      '서버와 연결할 수 없습니다. 잠시 후 다시 시도해주세요.'
    );
  });

  it('여행지 검색은 서버가 거절한 이유를 결과에 담는다', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ message: '쓸 수 없는 검색어입니다.' }),
    });

    await expect(
      fetchTravelListSearch(
        { keyword: '100%', latitude: 37, longitude: 127 },
        1
      )
    ).resolves.toMatchObject({
      success: false,
      message: '쓸 수 없는 검색어입니다.',
    });
  });
});

describe('로그아웃', () => {
  it('서버가 응답하지 않으면 5초 뒤 요청을 끊고, 그때 쿠키를 지운다', async () => {
    jest.useFakeTimers();
    Cookies.set('accessToken', 'old');
    Cookies.set('nickname', '행복한탐험가');
    global.fetch = jest.fn(
      (_url: string, { signal }: any) =>
        new Promise((_, reject) => {
          signal.onabort = () => reject(new Error('요청이 끊겼습니다.'));
        })
    ) as any;

    const logout = logoutApi();
    await jest.advanceTimersByTimeAsync(4999);
    expect(Cookies.get('accessToken')).toBe('old');

    await jest.advanceTimersByTimeAsync(1);
    await logout;
    expect(Cookies.get('accessToken')).toBeUndefined();
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/members\/logout$/),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer old' }),
        body: '{}', // 누구인지는 토큰으로 알 수 있으므로 닉네임은 보내지 않는다
      })
    );
  });
});

describe('401 응답과 토큰 갱신', () => {
  const respond = (status: number, body: object) => ({
    ok: status < 400,
    status,
    json: async () => body,
  });
  const expired = respond(401, { message: 'JWT 토큰이 만료되었습니다.' });

  // 요청마다 보낸 토큰과 주소
  const requests = () =>
    (global.fetch as jest.Mock).mock.calls.map(([url, { headers }]) => [
      url.replace(/^.*(?=\/api\/)/, ''),
      headers.Authorization,
    ]);

  beforeEach(() => {
    Cookies.set('accessToken', 'old');
    Cookies.set('nickname', 'tester');
  });
  afterEach(() => {
    Cookies.remove('accessToken');
    Cookies.remove('nickname');
  });

  it('갱신 요청이 401이면 다시 갱신하지 않고 로그아웃한다', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(expired) // 원래 요청
      .mockResolvedValueOnce(expired) // 갱신 요청
      .mockRejectedValue(new Error('더 이상 요청하면 안 된다'));

    await expect(patch('/api/schedules/1', {})).rejects.toThrow(
      'JWT 토큰이 만료되었습니다.'
    );
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(Cookies.get('accessToken')).toBeUndefined();
    // 다시 로그인하면 보던 페이지로 돌아온다
    expect(rememberPage).toHaveBeenCalledTimes(1);
  });

  it('갱신을 기다리는 사이에 로그아웃했으면 다시 로그인시키지 않는다', async () => {
    let answerRefresh: (response: object) => void = () => {};
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(expired)
      .mockReturnValueOnce(new Promise((resolve) => (answerRefresh = resolve)));

    const request = patch('/api/schedules/1', {});
    await new Promise((resolve) => setTimeout(resolve)); // 갱신 요청이 나갔다
    Cookies.remove('accessToken');
    answerRefresh(respond(200, { data: { accessToken: 'new' } }));
    await expect(request).rejects.toThrow('로그인이 필요한 서비스입니다.');
    expect(Cookies.get('accessToken')).toBeUndefined();
  });

  it('갱신 뒤 재시도한 요청이 실패해도 로그인은 유지한다', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(expired)
      .mockResolvedValueOnce(
        // 서버는 토큰만 돌려준다
        respond(200, { data: { accessToken: 'new' } })
      )
      .mockResolvedValueOnce(respond(409, { message: '버전 충돌' }));
    const setCookie = jest.spyOn(Cookies, 'set');

    await expect(patch('/api/schedules/1', {})).rejects.toMatchObject({
      status: 409,
      message: '버전 충돌',
    });
    expect(Cookies.get('accessToken')).toBe('new');
    expect(Cookies.get('nickname')).toBe('tester');
    // 토큰(1시간)보다 오래 남아야 만료된 뒤에도 401을 받고 갱신한다
    expect(setCookie).toHaveBeenCalledWith(
      'accessToken',
      'new',
      expect.objectContaining({ expires: 7 })
    );
    setCookie.mockRestore();
  });

  it.each([
    ['연결 실패', () => Promise.reject(new Error('연결 실패'))],
    ['서버 오류', async () => respond(500, { message: '서버 오류' })],
  ])('%s로 갱신하지 못했으면 로그인은 유지한다', async (reason, refresh) => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(expired)
      .mockImplementationOnce(refresh);

    await expect(patch('/api/schedules/1', {})).rejects.toThrow(reason);
    expect(Cookies.get('accessToken')).toBe('old');
  });

  it('로그인 없이 볼 수 있는 여행지는 갱신에 실패하면 토큰 없이 다시 요청하고, 로그인이 풀린 것을 화면에 알린다', async () => {
    const { result: auth } = renderHook(() => useAuth());
    expect(auth.current.isAuthenticated).toBe(true);
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(expired)
      .mockResolvedValueOnce(expired)
      .mockResolvedValueOnce(respond(200, { success: true }));

    await act(() =>
      expect(get('/api/travels/1', { requiresAuth: true })).resolves.toEqual({
        success: true,
      })
    );
    expect(requests()).toEqual([
      ['/api/travels/1', 'Bearer old'],
      ['/api/members/refresh', 'Bearer old'],
      ['/api/travels/1', undefined],
    ]);
    expect(Cookies.get('accessToken')).toBeUndefined();
    // 머무는 페이지에서 북마크 등을 누르면 로그인 창이 뜬다
    expect(auth.current.isAuthenticated).toBe(false);
  });

  it('토큰이 만료된 뒤 로그아웃하면 갱신한 토큰으로 서버에 알린다', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(expired)
      .mockResolvedValueOnce(respond(200, { data: { accessToken: 'new' } }))
      .mockResolvedValueOnce(respond(200, { success: true }));

    await logoutApi();
    expect(requests()).toEqual([
      ['/api/members/logout', 'Bearer old'],
      ['/api/members/refresh', 'Bearer old'],
      ['/api/members/logout', 'Bearer new'],
    ]);
    expect(Cookies.get('accessToken')).toBeUndefined();
    expect(Cookies.get('nickname')).toBeUndefined();
  });

  it('갱신할 수 없는 상태에서 로그아웃해도 쿠키를 지운다', async () => {
    global.fetch = jest.fn().mockResolvedValue(expired);

    await logoutApi();
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(Cookies.get('accessToken')).toBeUndefined();
  });

  it('로그아웃 중 갱신 요청에 응답이 없어도 5초 뒤 로그아웃을 마친다', async () => {
    jest.useFakeTimers();
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(expired)
      .mockImplementationOnce(
        (_url: string, { signal }: RequestInit) =>
          new Promise((_, reject) =>
            signal?.addEventListener('abort', () => reject(new Error('끊김')))
          )
      );

    logoutApi();
    await jest.advanceTimersByTimeAsync(5000);
    expect(Cookies.get('accessToken')).toBeUndefined();
  });
});
