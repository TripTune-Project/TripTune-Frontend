/**
 * 로그인 쿠키는 Secure라 https에서만 읽힌다. jsdom은 다른 주소로 이동하지 못하므로
 * 갱신 실패 시 가는 /Login에서 시작한다
 * @jest-environment-options {"url": "https://localhost/Login"}
 */
import Cookies from 'js-cookie';
import { ApiError, patch } from '@/apis/api';
import { logoutApi } from '@/apis/Login/logoutApi';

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
});

describe('로그아웃', () => {
  it('서버가 응답하지 않으면 5초 뒤 요청을 끊고, 그때 쿠키를 지운다', async () => {
    jest.useFakeTimers();
    Cookies.set('accessToken', 'old');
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
      })
    );
    jest.useRealTimers();
  });
});

describe('401 응답과 토큰 갱신', () => {
  const respond = (status: number, body: object) => ({
    ok: status < 400,
    status,
    json: async () => body,
  });
  const expired = respond(401, { message: 'JWT 토큰이 만료되었습니다.' });

  beforeEach(() => Cookies.set('accessToken', 'old'));
  afterEach(() => Cookies.remove('accessToken'));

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
  });

  it('갱신 뒤 재시도한 요청이 실패해도 로그인은 유지한다', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(expired)
      .mockResolvedValueOnce(
        respond(200, { data: { accessToken: 'new', nickname: 'tester' } })
      )
      .mockResolvedValueOnce(respond(409, { message: '버전 충돌' }));

    await expect(patch('/api/schedules/1', {})).rejects.toMatchObject({
      status: 409,
      message: '버전 충돌',
    });
    expect(Cookies.get('accessToken')).toBe('new');
  });
});
