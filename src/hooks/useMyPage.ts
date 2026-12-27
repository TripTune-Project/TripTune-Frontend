import { create } from 'zustand';
import { getBookmarks, getMyPage } from '@/apis/MyPage/myPageApi';
import { useQuery } from '@tanstack/react-query';

type UserData = {
  nickname: string;
  profileImage: string;
  email: string;
};

type MyPageState = {
  userData: UserData | null;
  isUserDataFetched: boolean; // 성공·실패와 상관없이 조회가 한 번 끝났는지
  fetchUserData: () => Promise<void>;
};

export const useMyPage = create<MyPageState>((set) => ({
  userData: null,
  isUserDataFetched: false,

  // 회원 정보 조회
  fetchUserData: async () => {
    try {
      const response = await getMyPage();
      if (response.success) {
        set({ userData: response.data });
      } else {
        console.error('회원 정보 조회 실패:', response.message);
      }
    } catch (error) {
      console.error('회원 정보 조회 중 오류:', error);
    } finally {
      set({ isUserDataFetched: true });
    }
  },
}));

// 북마크 조회
export const useMyPageBookMarkList = (
  page: number = 1,
  sort: 'newest' | 'oldest' | 'name' = 'newest'
) => {
  return useQuery({
    queryKey: ['bookmarkList', page, sort],
    queryFn: () => getBookmarks(page, sort),
  });
};
