import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ScheduleTravelSearch from '@/components/Feature/Schedule/ScheduleTravelSearch';
import {
  fetchTravelList,
  searchTravelDestinations,
} from '@/apis/Schedule/locationRouteApi';
import { ApiError } from '@/apis/api';

jest.mock('next/navigation', () => ({
  useParams: () => ({ scheduleId: '1' }),
}));
jest.mock('next/image', () => ({ __esModule: true, default: () => null }));
jest.mock('@/apis/Schedule/locationRouteApi', () => ({
  fetchTravelList: jest.fn(),
  fetchTravelRoute: async () => ({ success: false }),
  searchTravelDestinations: jest.fn(),
}));

it('검색을 눌렀을 때만 1쪽부터 조회하고, 거절되면 이유를 보여주며 검색창을 남긴다', async () => {
  (fetchTravelList as jest.Mock).mockResolvedValue({
    data: { content: [], totalPages: 3 },
  });
  (searchTravelDestinations as jest.Mock).mockRejectedValue(
    new ApiError('쓸 수 없는 검색어입니다.', 400)
  );
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <ScheduleTravelSearch />
    </QueryClientProvider>
  );
  fireEvent.click(await screen.findByRole('button', { name: '3' }));
  await waitFor(() => expect(fetchTravelList).toHaveBeenLastCalledWith(1, 3));

  await screen.findByPlaceholderText(/원하는 여행지/);
  const type = (value: string) =>
    fireEvent.change(screen.getByPlaceholderText(/원하는 여행지/), {
      target: { value },
    });
  const search = () =>
    fireEvent.click(screen.getByRole('button', { name: '검색' }));
  type('100% & #1');
  search();

  expect(await screen.findByText('쓸 수 없는 검색어입니다.')).toBeVisible();
  expect(screen.getByPlaceholderText(/원하는 여행지/)).toHaveValue('100% & #1');
  // 목록 3쪽에서 검색해도 1쪽부터 요청한다
  expect(searchTravelDestinations).toHaveBeenCalledTimes(1);
  expect(searchTravelDestinations).toHaveBeenCalledWith(1, 1, '100% & #1');

  // 검색어를 고치는 동안에는 요청하지 않고, 같은 검색어라도 다시 누르면 조회한다
  type('100');
  type('100% & #1');
  expect(searchTravelDestinations).toHaveBeenCalledTimes(1);
  search();
  expect(searchTravelDestinations).toHaveBeenCalledTimes(2);

  // 검색어를 지우면 기본 목록 1쪽으로 돌아가고, 새로 받지 못해도 검색창은 남는다
  (fetchTravelList as jest.Mock).mockRejectedValue(new ApiError('오류', 500));
  type('');
  await waitFor(() => expect(fetchTravelList).toHaveBeenLastCalledWith(1, 1));
  await act(async () => {});
  expect(screen.getByPlaceholderText(/원하는 여행지/)).toBeVisible();
  expect(screen.queryByText('쓸 수 없는 검색어입니다.')).toBeNull();
});
