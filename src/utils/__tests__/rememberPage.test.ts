import { useTravelStore } from '@/store/travelStore';
import { rememberPage } from '@/utils/rememberPage';

it('로그인하면 돌아올 페이지와 여행지 검색을 남기고, 로그인 화면에서는 바꾸지 않는다', () => {
  const rememberAt = (path: string) => {
    window.history.replaceState(null, '', path);
    rememberPage();
    return [
      localStorage.getItem('redirectAfterLogin'),
      sessionStorage.getItem('searchAfterLogin'),
    ];
  };
  useTravelStore.getState().setSearchTerm('경복궁');

  expect(rememberAt('/Travel?keyword=a')).toEqual(['/Travel', '경복궁']);
  expect(rememberAt('/Login')).toEqual(['/Travel', '경복궁']);
  expect(rememberAt('/Find/ChangePassword')).toEqual(['/Travel', '경복궁']);
  // 다른 페이지에서 로그인하면, 하다 만 로그인이 남긴 검색을 비운다
  expect(rememberAt('/Schedule/1')).toEqual(['/Schedule/1', '']);
});
