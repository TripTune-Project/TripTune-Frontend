import { act, fireEvent, render, screen } from '@testing-library/react';
import TravelPage from '@/app/Travel/page';
import useAuth from '@/hooks/useAuth';
import { useTravelStore } from '@/store/travelStore';
import { rememberPage } from '@/utils/rememberPage';

const mockRouter = { push: jest.fn() };
const mockParams = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  useSearchParams: () => mockParams,
}));
jest.mock('@/hooks/useAuth', () => jest.fn());
jest.mock('@/hooks/useGeolocation', () => () => ({}));
const mockQuery: { isLoading: boolean; refetch: () => void; data?: object } = {
  isLoading: false,
  refetch: async () => undefined,
};
jest.mock('@/hooks/useTravel', () => ({
  useTravelListByLocation: () => mockQuery,
  useTravelListSearch: () => mockQuery,
}));
jest.mock(
  '@/components/Common/NoResult',
  () =>
    ({ description }: { description?: string }) =>
      description ?? null
);
jest.mock('@/components/Feature/Travel/SearchPlacesMap', () => () => null);

const { setSearchTerm } = useTravelStore.getState();
const open = async (isAuthenticated: boolean) => {
  (useAuth as jest.Mock).mockReturnValue({ isAuthenticated });
  const page = render(<TravelPage />);
  await act(async () => {});
  return page;
};
const searchBox = () => screen.getByPlaceholderText(/원하는 여행지/);

it('검색어에 특수문자를 쓸 수 있다', async () => {
  await open(false);
  fireEvent.change(searchBox(), { target: { value: '100% & #1' } });
  expect(searchBox()).toHaveValue('100% & #1');
});

it('검색에 실패하면 서버가 알려 준 이유를 보여주고, 검색어를 지우면 없앤다', async () => {
  mockQuery.data = { success: false, message: '쓸 수 없는 검색어입니다.' };
  await open(false);
  fireEvent.change(searchBox(), { target: { value: '100%' } });
  fireEvent.click(screen.getByRole('button', { name: '검색' }));
  expect(screen.getByText('쓸 수 없는 검색어입니다.')).toBeInTheDocument();

  fireEvent.change(searchBox(), { target: { value: '' } });
  fireEvent.blur(searchBox());
  expect(screen.queryByText('쓸 수 없는 검색어입니다.')).toBeNull();
  mockQuery.data = undefined;
});

describe('로그인하러 가기 전에 보던 검색', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/Travel');
    setSearchTerm('경복궁');
    rememberPage();
  });

  it('로그인하고 돌아오면 되살린다', async () => {
    // 로그인 화면으로 넘어가는 동안이나 뒤로 가기로, 로그인하지 않은 채 다시 그려져도 지우지 않는다
    (await open(false)).unmount();

    setSearchTerm(''); // 로그인하면 페이지를 새로 불러와 검색어가 비어 있다
    await open(true);
    expect(searchBox()).toHaveValue('경복궁');
    expect(sessionStorage.getItem('searchAfterLogin')).toBeNull();
  });

  it('그사이 새로 검색했으면 덮어쓰지 않는다', async () => {
    setSearchTerm('한라산');
    await open(true);
    expect(searchBox()).toHaveValue('한라산');
  });
});
