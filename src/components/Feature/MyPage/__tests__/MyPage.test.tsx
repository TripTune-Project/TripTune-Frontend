import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Account from '@/components/Feature/MyPage/Account';
import BookMark from '@/components/Feature/MyPage/BookMark';
import Profile from '@/components/Feature/MyPage/Profile';
import { getBookmarks } from '@/apis/MyPage/myPageApi';
import { useMyPage } from '@/hooks/useMyPage';
import { useMyPageBookMarkStore } from '@/store/myPageBookMarkStore';

jest.mock('next/navigation', () => ({ useRouter: () => ({}) }));
jest.mock('next/image', () => ({ __esModule: true, default: () => null }));
jest.mock('@/apis/MyPage/myPageApi', () => ({ getBookmarks: jest.fn() }));
jest.mock('@/apis/Verify/emailVerifyApi', () => ({
  requestEmailVerification: async () => undefined,
  verifyEmail: async () => undefined,
}));

const click = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getAllByRole('button', { name })[0]);
  });
const type = (placeholder: RegExp, value: string) =>
  act(async () => {
    fireEvent.input(screen.getByPlaceholderText(placeholder), {
      target: { value },
    });
  });

beforeEach(() => {
  useMyPage.setState({
    userData: {
      nickname: '행복한탐험가',
      email: 'me@example.com',
      profileImage: '/me.png',
    },
    isUserDataFetched: true,
  });
});

it('인증한 뒤 이메일을 바꾸면 새 주소로 다시 인증할 수 있다', async () => {
  render(<Account />);
  await click('변경');
  await type(/^이메일$/, 'new1@example.com');
  await type(/인증 코드/, '123456');
  await click('인증 확인');
  expect(screen.getByRole('button', { name: '인증 요청' })).toBeDisabled();

  await type(/^이메일$/, 'new2@example.com');
  expect(screen.getByRole('button', { name: '인증 요청' })).toBeEnabled();
  expect(screen.getByRole('button', { name: '인증 확인' })).toBeEnabled();
});

it('닉네임 변경을 취소하면 오류 문구도 사라진다', async () => {
  render(<Profile />);
  await act(async () => {
    fireEvent.click(screen.getAllByRole('button', { name: '변경' })[1]);
  });
  await type(/닉네임/, 'ab');
  expect(screen.getByText(/닉네임은 4~15자/)).toBeInTheDocument();

  await click('취소');
  await act(async () => {
    fireEvent.click(screen.getAllByRole('button', { name: '변경' })[1]);
  });
  expect(screen.getByPlaceholderText(/닉네임/)).toHaveValue('행복한탐험가');
  expect(screen.queryByText(/닉네임은 4~15자/)).toBeNull();
});

describe('북마크 2쪽을 보고 있을 때', () => {
  const bookmarks = (placeName: string | null, totalPages: number) => ({
    data: {
      content: placeName ? [{ placeId: 1, placeName, address: '서울' }] : [],
      totalPages,
      totalElements: totalPages,
    },
  });
  const client = new QueryClient();
  const open = () => {
    useMyPageBookMarkStore.setState({ currentPage: 2 });
    render(
      <QueryClientProvider client={client}>
        <BookMark />
      </QueryClientProvider>
    );
  };

  it('북마크가 줄어 2쪽이 없어지면 마지막 쪽을 보여준다', async () => {
    (getBookmarks as jest.Mock).mockImplementation(async (page: number) =>
      page === 1 ? bookmarks('경복궁', 1) : bookmarks(null, 1)
    );
    open();
    expect(await screen.findByText('경복궁')).toBeInTheDocument();
  });

  it('다시 생긴 2쪽을 열면 예전 쪽수가 캐시에 남아 있어도 머문다', async () => {
    client.setQueryData(['bookmarkList', 2, 'newest'], bookmarks(null, 1));
    (getBookmarks as jest.Mock).mockImplementation(async (page: number) =>
      bookmarks(page === 1 ? '경복궁' : '한라산', 2)
    );
    open();
    expect(await screen.findByText('한라산')).toBeInTheDocument();
  });
});
