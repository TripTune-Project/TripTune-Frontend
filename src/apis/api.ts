
import { refreshApi } from './Login/refreshApi';
import Cookies from 'js-cookie';
import { removeAuthCookies } from '@/utils/saveLocalContent';
import { rememberPage } from '@/utils/rememberPage';

// API 요청 옵션 인터페이스
interface FetchOptions {
  headers?: Record<string, string>;
  requiresAuth?: boolean;
  isFormData?: boolean;
  credentials?: string;
  signal?: AbortSignal;
}

// HTTP 오류 응답: 메시지와 함께 상태 코드를 전달 (예: 409 버전 충돌 판별)
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    // 서버가 이유를 알려 주지 않은 오류(500 등)도 빈 알림창이 되지 않게 한다
    super(message || '요청을 처리하지 못했습니다. 잠시 후 다시 시도해주세요.');
    this.name = 'ApiError';
  }
}

const UNREACHABLE_MESSAGE =
  '서버와 연결할 수 없습니다. 잠시 후 다시 시도해주세요.';

// 오류 타입 분류
enum ErrorType {
  NEED_LOGIN, // 로그인 필요
  NEED_BACK, // 뒤로가기 필요
  SHOW_MESSAGE, // 메시지 표시
  REFRESH_TOKEN, // 토큰 갱신
}

// 오류 코드별 처리 방식 결정
const getErrorType = (message: string, statusCode?: number): ErrorType => {
  // 1. 로그인 필요 에러
  if (
    message === '유효하지 않은 JWT 토큰입니다.' ||
    message === '지원되지 않는 JWT 토큰입니다.' ||
    message === 'JWT 클레임이 존재하지 않습니다.' ||
    message === '로그아웃 된 사용자입니다. 로그인 후 이용해주세요.'
  ) {
    return ErrorType.NEED_LOGIN;
  }

  // 2. 토큰 갱신 필요 에러
  if (message === 'JWT 토큰이 만료되었습니다.' || statusCode === 401) {
    return ErrorType.REFRESH_TOKEN;
  }

  // 3. 토큰 불일치로 인한 로그인 필요 에러
  if (message === '토큰 갱신이 불가능합니다. 다시 로그인 후 이용해주세요.') {
    return ErrorType.NEED_LOGIN;
  }

  // 4. 뒤로가기 필요 에러
  if (
    message === '데이터가 존재하지 않습니다.' ||
    message === '접근 권한이 없습니다.' ||
    message === '페이지를 찾을 수 없습니다.' ||
    message === '여행지 정보를 찾을 수 없습니다.' ||
    message === '작성자 정보를 찾을 수 없습니다.' ||
    message === '인증되지 않은 사용자입니다. 로그인 후 다시 시도하세요.' ||
    message === '해당 일정에 접근 권한이 없는 사용자 입니다.' ||
    message === '북마크 정보를 찾을 수 없습니다.' ||
    message === '프로필 이미지 데이터를 찾을 수 없습니다.'
  ) {
    return ErrorType.NEED_BACK;
  }

  // 5. 기타 모든 에러는 메시지 표시
  return ErrorType.SHOW_MESSAGE;
};

// 오류 처리 함수
const handleError = async (
  response: Response,
  responseData: any
): Promise<undefined | never> => {
  const errorType = getErrorType(responseData.message, response.status);

  switch (errorType) {
    case ErrorType.NEED_LOGIN:
      // 로그인 필요한 경우: 쿠키 삭제 후 로그인 페이지로 이동
      removeAuthCookies();
      window.location.href = '/Login';
      break;

    case ErrorType.NEED_BACK:
      // 뒤로가기 필요한 경우: 뒤로가기
      window.history.back();
      break;

    case ErrorType.REFRESH_TOKEN:
      // 토큰 갱신 필요한 경우: refreshApi 함수를 사용해 토큰 갱신
      try {
        // 쿠키 관련 유틸리티 함수
        const accessToken = Cookies.get('accessToken');
        const refreshToken = Cookies.get('refreshToken');

        if (!accessToken && !refreshToken) {
          removeAuthCookies();
          window.location.href = '/Login';
          break;
        }

        // refreshApi 함수를 사용해 토큰 갱신
        await refreshApi();

        // 토큰 갱신 성공했으므로 원래 요청을 다시 시도
        // 이 시점에서는 throw하지 않고 재시도를 위해 return 처리
        return undefined;
      } catch (error: any) {
        // 토큰 갱신 실패 시에만 사용자에게 알림
        removeAuthCookies();
        window.location.href = '/Login';
      }
      break;

    case ErrorType.SHOW_MESSAGE:
    default:
      break;
  }

  throw new ApiError(responseData.message, response.status);
};

// API 요청 기본 함수
const fetchData = async <T>(
  method: string,
  endpoint: string,
  body?: any,
  options?: FetchOptions,
  isRetry: boolean = false
): Promise<T> => {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || '';
  const url = `${baseUrl}${endpoint}`;

  // 헤더 설정
  const headers: Record<string, string> = {
    ...(options?.headers || {}),
  };

  // Content-Type 설정 (FormData가 아닌 경우에만)
  if (!options?.isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  // 인증 토큰 설정
  if (options?.requiresAuth) {
    const token = Cookies.get('accessToken');
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    } else {
      // 인증이 필요한데 토큰이 없는 경우 로그 출력
      console.warn('인증이 필요한 요청이지만 액세스 토큰이 없습니다:', endpoint);
    }
  }

  // 요청 옵션 설정
  const requestOptions: RequestInit = {
    method,
    headers,
    credentials: 'include',
    signal: options?.signal,
  };

  // GET 요청이 아니고 body가 있는 경우
  if (method !== 'GET' && body) {
    requestOptions.body = options?.isFormData ? body : JSON.stringify(body);
  }

  try {
    const response = await fetch(url, requestOptions).catch((error) => {
      // 연결에 실패하면 브라우저가 'Failed to fetch' 같은 영어 문구(TypeError)를 던진다.
      // 요청을 끊은 경우(AbortError)는 그대로 던진다
      throw error instanceof TypeError ? new Error(UNREACHABLE_MESSAGE) : error;
    });

    // 응답을 JSON으로 파싱
    // 서버 미연결/점검, 프록시 오류 등으로 HTML(`<!DOCTYPE ...`)이 내려오면
    // JSON 파싱이 실패하므로, 사용자에게 안내 메시지를 보여준다.
    let data: any;
    try {
      data = await response.json();
    } catch {
      throw new Error(UNREACHABLE_MESSAGE);
    }

    // 응답 성공 여부 확인
    if (!response.ok) {
      // 토큰 갱신 요청이 실패하면 바로 던진다 (다시 갱신하면 끝없이 반복된다)
      if (endpoint === '/api/members/refresh') {
        throw new ApiError(data.message, response.status);
      }

      // 401 에러인 경우, 토큰 갱신 후 재시도
      if (response.status === 401 && !isRetry) {
        const token = Cookies.get('accessToken');
        // 토큰이 없는 경우 에러를 throw하여 컴포넌트에서 처리하도록 함
        if (!token) {
          throw new Error('로그인이 필요한 서비스입니다.');
        }

        try {
          await refreshApi(options?.signal);
        } catch (error) {
          // 서버에 연결하지 못했거나 서버 오류일 뿐이면 로그인은 유지한다
          if (!(error instanceof ApiError) || error.status >= 500) throw error;

          removeAuthCookies();
          if (endpoint === '/api/members/logout') {
            return undefined as unknown as T;
          }
          // 로그인 없이 볼 수 있는 여행지 조회는 토큰 없이 다시 요청하고, 나머지는 로그인 페이지로 이동
          if (!endpoint.startsWith('/api/travels')) {
            rememberPage();
            // replace: 다른 계정으로 로그인한 뒤 뒤로 가기를 눌러도 이전 사용자의 화면이 나오지 않게 한다
            window.location.replace('/Login');
            throw new ApiError(data.message, response.status);
          }
          // 페이지에 머무르므로, 로그인이 풀린 것을 화면(useAuth)에 알린다
          window.dispatchEvent(new Event('loggedOut'));
        }
        // 원래 요청 재시도 (여기서 난 오류로는 로그아웃시키지 않는다)
        return await fetchData<T>(method, endpoint, body, options, true);
      }

      try {
        // handleError가 undefined를 반환하면 토큰 갱신 후 재시도를 의미
        const result = await handleError(response, data);

        // 토큰 갱신 후 재시도 (토큰 갱신이 성공했고 아직 재시도하지 않은 경우)
        if (result === undefined && !isRetry) {
          // 토큰이 갱신되었으므로 동일한 요청을 재시도
          return await fetchData<T>(method, endpoint, body, options, true);
        }
      } catch (error) {
        throw error;
      }

      throw new ApiError(data.message, response.status);
    }

    return data as T;
  } catch (error) {
    // 콘솔 로깅 제거하여 중복 알림 방지
    throw error;
  }
};

// HTTP 메서드별 함수
export const get = <T>(endpoint: string, options?: FetchOptions) =>
  fetchData<T>('GET', endpoint, undefined, options);

export const post = <T>(
  endpoint: string,
  body: object,
  options?: FetchOptions
) => fetchData<T>('POST', endpoint, body, options);

export const patch = <T>(
  endpoint: string,
  body: object,
  options?: FetchOptions
) => fetchData<T>('PATCH', endpoint, body, options);

export const remove = <T>(
  endpoint: string,
  body?: object,
  options?: FetchOptions
) => fetchData<T>('DELETE', endpoint, body, options);
