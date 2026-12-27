/**
 * 로그인 쿠키는 Secure라 https에서만 읽힌다
 * @jest-environment-options {"url": "https://localhost/Schedule/1"}
 */
import { act, render, screen } from '@testing-library/react';
import Cookies from 'js-cookie';
import ScheduleDetailPage from '@/app/Schedule/[scheduleId]/page';
import { ApiError } from '@/apis/api';
import { fetchScheduleDetail } from '@/apis/Schedule/scheduleApi';
import { fetchScheduleAttendees } from '@/apis/Schedule/attendeeApi';
import { useTravelStore } from '@/store/scheduleStore';
import { Schedule } from '@/types/scheduleType';

const mockRouter = { push: jest.fn(), replace: jest.fn() };
jest.mock('next/navigation', () => ({
  useParams: () => ({ scheduleId: '1' }),
  useRouter: () => mockRouter,
}));
jest.mock('next/image', () => ({ __esModule: true, default: () => null }));
jest.mock('@/apis/Schedule/scheduleApi', () => ({
  fetchScheduleDetail: jest.fn(),
}));
jest.mock('@/apis/Schedule/locationRouteApi', () => ({
  fetchTravelRoute: async () => ({
    success: true,
    data: { routeVersion: 1, totalPages: 1, content: [] },
  }),
}));
jest.mock('@/apis/Schedule/attendeeApi', () => ({
  fetchScheduleAttendees: jest.fn(),
}));
jest.mock('@/components/Feature/Schedule/ScheduleMake', () => () => null);
jest.mock('@/components/Feature/Schedule/SchedulePlacesMap', () => () => null);

// 끊겼던 실시간 연결이 돌아온 것처럼 부른다
let mockReconnect: () => Promise<void>;
jest.mock(
  '@/components/Feature/Schedule/Chatting',
  () =>
    ({ onReconnect }: { onReconnect: () => Promise<void> }) => {
      mockReconnect = onReconnect;
      return null;
    }
);

describe('일정 상세', () => {
  const store = () => useTravelStore.getState();
  const respond = (scheduleVersion: number, scheduleName: string) =>
    (fetchScheduleDetail as jest.Mock).mockResolvedValue({
      success: true,
      data: { scheduleVersion, scheduleName },
    });
  const open = () =>
    act(async () => {
      render(<ScheduleDetailPage />);
    });

  beforeEach(() => {
    jest.clearAllMocks();
    Cookies.set('accessToken', 'token');
    Cookies.set('nickname', 'me');
    respond(3, '서버 이름');
    (fetchScheduleAttendees as jest.Mock).mockResolvedValue({ data: [] });
  });
  afterEach(() => jest.useRealTimers());

  it('로그아웃 상태면 로그인 창만 보여 주고 일정을 요청하지 않는다', async () => {
    Cookies.remove('accessToken');
    await open();
    expect(screen.getByText('로그인 필요')).toBeInTheDocument();
    expect(fetchScheduleDetail).not.toHaveBeenCalled();
  });

  it('볼 수 없는 일정이면 알리고 3초 뒤 목록으로 간다 (링크를 새 탭에서 열면 뒤로 갈 곳이 없다)', async () => {
    jest.useFakeTimers();
    (fetchScheduleDetail as jest.Mock).mockRejectedValue(
      new ApiError('접근 권한이 없거나 존재하지 않는 일정입니다.', 403)
    );
    await open();
    expect(
      screen.getByText('접근 권한이 없거나 존재하지 않는 일정입니다.')
    ).toBeInTheDocument();

    act(() => jest.advanceTimersByTime(3000));
    expect(mockRouter.replace).toHaveBeenCalledWith('/Schedule');
  });

  it('다른 탭에서 로그아웃했다가 다시 로그인하면 편집 권한을 다시 확인한다', async () => {
    jest.useFakeTimers();
    (fetchScheduleAttendees as jest.Mock).mockResolvedValue({
      data: [{ nickname: 'me', role: 'GUEST', permission: 'READ' }],
    });
    await open();
    expect(store().canEdit).toBe(false);

    const untilNextCheck = () =>
      act(() => jest.advanceTimersByTimeAsync(4 * 60 * 1000));
    Cookies.remove('accessToken');
    await untilNextCheck();
    expect(screen.getByText('로그인 필요')).toBeInTheDocument();
    Cookies.set('accessToken', 'token');
    await untilNextCheck();
    expect(screen.queryByText('로그인 필요')).not.toBeInTheDocument();
    expect(store().canEdit).toBe(false);
  });

  it('다시 연결되면 끊긴 사이에 바뀐 것만 반영하고, 저장하지 않은 수정은 지킨다', async () => {
    await open();
    act(() =>
      store().updateScheduleDetail({ scheduleName: '수정 중' } as Schedule)
    );
    await act(() => mockReconnect());
    expect(store().scheduleDetail.scheduleName).toBe('수정 중');
    expect(store().routeVersion).toBe(1);
    expect(store().attendeesUpdatedAt).toBeGreaterThan(0);

    respond(4, '다른 참석자가 저장한 이름');
    await act(() => mockReconnect());
    expect(store().scheduleDetail.scheduleName).toBe(
      '다른 참석자가 저장한 이름'
    );
  });

  it('끊긴 사이에 내보내졌으면 서버가 알려 준 이유를 보여 주고 3초 뒤 목록으로 간다', async () => {
    jest.useFakeTimers();
    await open();
    (fetchScheduleDetail as jest.Mock).mockRejectedValue(
      new ApiError('접근 권한이 없습니다', 403)
    );
    await act(() => mockReconnect());
    expect(screen.getByText('접근 권한이 없습니다')).toBeInTheDocument();
    expect(mockRouter.push).not.toHaveBeenCalled();

    act(() => jest.advanceTimersByTime(3000));
    expect(mockRouter.push).toHaveBeenCalledWith('/Schedule');
  });
});
