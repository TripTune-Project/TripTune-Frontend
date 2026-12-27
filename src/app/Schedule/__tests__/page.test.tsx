import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import SchedulePage from '@/app/Schedule/page';
import { fetchScheduleListSearch } from '@/apis/Schedule/scheduleApi';
import { ApiError } from '@/apis/api';

jest.mock('next/navigation', () => ({ useRouter: () => ({}) }));
jest.mock('next/image', () => ({ __esModule: true, default: () => null }));
jest.mock('@/hooks/useAuth', () => () => ({ isAuthenticated: true }));
jest.mock('@/apis/Schedule/scheduleApi', () => ({
  fetchScheduleList: async () => ({ data: { content: [], totalPages: 1 } }),
  fetchScheduleListSearch: jest.fn(),
}));

// 목록 바닥이 늘 화면에 보이는 상태
global.IntersectionObserver = class {
  constructor(private notify: (entries: object[]) => void) {}
  observe() {
    this.notify([{ isIntersecting: true }]);
  }
  unobserve() {}
  disconnect() {}
} as unknown as typeof IntersectionObserver;

const request = fetchScheduleListSearch as jest.Mock;
const search = () => fireEvent.click(screen.getByTitle('일정 검색'));
const openAndSearch = async () => {
  request.mockReset();
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <SchedulePage />
    </QueryClientProvider>
  );
  fireEvent.change(await screen.findByPlaceholderText('일정을 검색하세요.'), {
    target: { value: '100%' },
  });
};

it('검색에 실패하면 이유를 보여주고, 다시 누르면 조회한다', async () => {
  await openAndSearch();
  request.mockRejectedValue(new ApiError('쓸 수 없는 검색어입니다.', 400));
  search();
  expect(await screen.findByText('쓸 수 없는 검색어입니다.')).toBeVisible();
  expect(request).toHaveBeenCalledTimes(1);

  search();
  expect(request).toHaveBeenCalledTimes(2);
});

it('검색 결과의 다음 쪽에 실패하면 되풀이해 요청하지 않고 다시 시도 버튼을 보여준다', async () => {
  await openAndSearch();
  const page = (currentPage: number) => ({
    data: {
      content: [{ scheduleId: currentPage, scheduleName: `${currentPage}쪽` }],
      currentPage,
      totalPages: 2,
    },
  });
  request
    .mockResolvedValueOnce(page(1))
    .mockRejectedValueOnce(new ApiError('요청이 너무 많습니다.', 429))
    .mockResolvedValue(page(2));
  search();

  const retry = await screen.findByRole('button', { name: /다시 시도/ });
  expect(screen.getByText('1쪽')).toBeVisible();
  expect(request).toHaveBeenCalledTimes(2);

  fireEvent.click(retry);
  await waitFor(() => expect(screen.getByText('2쪽')).toBeVisible());
  expect(request).toHaveBeenCalledTimes(3);
});
